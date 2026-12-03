import type { TextContent, TextItem } from 'pdfjs-dist/types/src/display/api';

export const EXTRACTION_VERSION = 'taleaura-text-1';
export const EXTRACTION_SCHEMA_VERSION = 1;

export type SourceIdentity = {
  documentId: string; extractionVersion: string; generationId: string; pdfPageIndex: number;
};
export type NormalizationSpan = {
  normalizedStart: number; normalizedEnd: number; rawStart: number; rawEnd: number; linear: boolean;
};
export type ItemSpan = {
  itemId: string; itemStart: number; itemEnd: number; rawStart: number; rawEnd: number;
};
export type TextBlock = SourceIdentity & {
  id: string; rawStart: number; rawEnd: number; normalizedStart: number; normalizedEnd: number;
  normalizedText: string; normalizationMap: NormalizationSpan[]; itemSpans: ItemSpan[];
};
export type ExtractedPage = SourceIdentity & {
  schemaVersion: number; pdfjsVersion: string; printedPageLabel: string | null;
  viewBox: number[]; rotation: number; viewportTransform: number[];
  rawItems: { id: string; sourceIndex: number; original: TextContent['items'][number] }[];
  styles: TextContent['styles']; rawText: string; normalizedText: string; blocks: TextBlock[];
  separators: { rawStart: number; rawEnd: number; kind: 'space' | 'line' | 'paragraph' }[];
  previousPdfPageIndex: number | null; nextPdfPageIndex: number | null;
  warnings: ('empty' | 'non-horizontal')[];
};
export type ExtractionManifest = {
  documentId: string; bookInstanceId: string; generationId: string;
  extractionVersion: string; schemaVersion: number; pdfjsVersion: string; pageCount: number;
  status: 'processing' | 'paused' | 'complete' | 'failed';
  completedPages: number[]; failedPages: number[]; updatedAt: number;
};

export const codePointLength = (text: string) => Array.from(text).length;
export const sliceRaw = (page: ExtractedPage, block: TextBlock) => Array.from(page.rawText).slice(block.rawStart, block.rawEnd).join('');

// Every offset is a Unicode code-point offset. Only Arabic presentation forms are
// compatibility-decomposed; punctuation, digits, diacritics and ZWNJ stay intact.
export function normalizePersian(raw: string, rawBase = 0) {
  const chars = Array.from(raw);
  const parts: string[] = [];
  const map: NormalizationSpan[] = [];
  let length = 0;
  function append(text: string, start: number, end: number) {
    const count = codePointLength(text);
    if (!count) return;
    const span: NormalizationSpan = { normalizedStart: length, normalizedEnd: length + count, rawStart: rawBase + start, rawEnd: rawBase + end, linear: count === end - start };
    const previous = map.at(-1);
    if (previous?.linear && span.linear && previous.rawEnd === span.rawStart) {
      previous.rawEnd = span.rawEnd; previous.normalizedEnd = span.normalizedEnd;
    } else map.push(span);
    parts.push(text); length += count;
  }
  for (let i = 0; i < chars.length;) {
    const start = i;
    if (/\s/u.test(chars[i])) {
      while (i < chars.length && /\s/u.test(chars[i])) i++;
      if (start === 0 || i === chars.length) continue;
      const whitespace = chars.slice(start, i).join('').replace(/\r\n?/g, '\n');
      const lines = (whitespace.match(/\n/g) ?? []).length;
      append(lines > 1 ? '\n\n' : lines === 1 ? '\n' : ' ', start, i);
    } else {
      const char = chars[i++];
      const decomposed = /[\uFB50-\uFDFF\uFE70-\uFEFF]/u.test(char) ? char.normalize('NFKC') : char;
      append(decomposed.replace(/ي/g, 'ی').replace(/ك/g, 'ک'), start, i);
    }
  }
  return { text: parts.join(''), map };
}

// Conservative range conversion: an expanded ligature/collapsed whitespace run
// maps to its full original span. Normalized indexes are never raw indexes.
export function rawRangeForNormalized(block: Pick<TextBlock, 'normalizedText' | 'normalizationMap'>, start: number, end: number) {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > codePointLength(block.normalizedText)) return null;
  const spans = block.normalizationMap.filter(span => span.normalizedStart < end && span.normalizedEnd > start);
  if (!spans.length) return null;
  const first = spans[0], last = spans.at(-1)!;
  return {
    rawStart: first.linear ? first.rawStart + Math.max(0, start - first.normalizedStart) : first.rawStart,
    rawEnd: last.linear ? last.rawStart + Math.min(end, last.normalizedEnd) - last.normalizedStart : last.rawEnd,
  };
}

type PositionedItem = { id: string; sourceIndex: number; item: TextItem; x: number; y: number; height: number; width: number };
type Line = { y: number; height: number; items: PositionedItem[] };
type PageInput = {
  documentId: string; generationId: string; pdfPageIndex: number; pageCount: number;
  pdfjsVersion: string; printedPageLabel: string | null; content: TextContent;
  viewBox: number[]; rotation: number; viewportTransform: number[];
};

export function buildExtractedPage(input: PageInput): ExtractedPage {
  const identity: SourceIdentity = { documentId: input.documentId, extractionVersion: EXTRACTION_VERSION, generationId: input.generationId, pdfPageIndex: input.pdfPageIndex };
  const prefix = `${identity.documentId}:${identity.extractionVersion}:${identity.generationId}:p${identity.pdfPageIndex}`;
  const rawItems = input.content.items.map((original, sourceIndex) => ({ id: `${prefix}:i${sourceIndex}`, sourceIndex, original: structuredClone(original) }));
  const [a, b, c, d, e, f] = input.viewportTransform;
  const positioned: PositionedItem[] = rawItems.flatMap(({ id, sourceIndex, original }) => {
    if (!('str' in original) || !original.str.length) return [];
    const [ta, tb, , , x, y] = original.transform;
    return [{ id, sourceIndex, item: original, x: a * x + c * y + e, y: b * x + d * y + f,
      height: Math.max(1, Math.hypot(ta, tb)), width: Math.abs(original.width) }];
  });
  const nonHorizontal = positioned.some(({ item }) => Math.abs(b * item.transform[0] + d * item.transform[1]) > Math.abs(a * item.transform[0] + c * item.transform[1]) * 0.3);
  const lines: Line[] = [];
  // Ordinary horizontal novels: top-to-bottom baselines, then geometric RTL/LTR
  // fragment order on each line. Keep each PDF.js string exactly as returned.
  for (const item of positioned.sort((x, y) => x.y - y.y || x.sourceIndex - y.sourceIndex)) {
    const last = lines.at(-1);
    if (last && Math.abs(last.y - item.y) <= Math.max(2, Math.min(last.height, item.height) * 0.35)) {
      last.items.push(item); last.height = Math.max(last.height, item.height);
    } else lines.push({ y: item.y, height: item.height, items: [item] });
  }
  const gaps = lines.slice(1).map((line, index) => line.y - lines[index].y).filter(gap => gap > 0).sort((x, y) => x - y);
  const typicalGap = gaps[Math.floor(gaps.length / 2)] ?? 20;
  const rawParts: string[] = [];
  const blocks: TextBlock[] = [];
  const separators: ExtractedPage['separators'] = [];
  let rawOffset = 0, normalizedOffset = 0;
  let blockStart = 0, blockItems: ItemSpan[] = [], blockParts: string[] = [];
  const separator = (value: string, kind: 'space' | 'line' | 'paragraph', inBlock = true) => {
    separators.push({ rawStart: rawOffset, rawEnd: rawOffset + codePointLength(value), kind });
    rawParts.push(value); if (inBlock) blockParts.push(value); rawOffset += codePointLength(value);
  };
  function finishBlock() {
    if (!blockItems.length) return;
    const normalized = normalizePersian(blockParts.join(''), blockStart);
    if (blocks.length) normalizedOffset += 2;
    blocks.push({ ...identity, id: `${prefix}:b${blocks.length}`, rawStart: blockStart, rawEnd: rawOffset,
      normalizedStart: normalizedOffset, normalizedEnd: normalizedOffset + codePointLength(normalized.text),
      normalizedText: normalized.text, normalizationMap: normalized.map, itemSpans: blockItems });
    normalizedOffset += codePointLength(normalized.text);
    blockItems = []; blockParts = [];
  }
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex], previous = lines[lineIndex - 1];
    if (previous) {
      const paragraph = line.y - previous.y > typicalGap * 1.5 || Math.abs(line.height - previous.height) > Math.min(line.height, previous.height) * 0.5 || rawOffset - blockStart > 1600;
      if (paragraph) { finishBlock(); separator('\n\n', 'paragraph', false); blockStart = rawOffset; }
      else separator('\n', 'line');
    }
    const rtl = line.items.some(({ item }) => item.dir === 'rtl' || /[\u0600-\u06FF]/u.test(item.str));
    line.items.sort((x, y) => (rtl ? y.x - x.x : x.x - y.x) || x.sourceIndex - y.sourceIndex);
    for (let i = 0; i < line.items.length; i++) {
      const current = line.items[i], prev = line.items[i - 1];
      if (prev && !/\s$/u.test(prev.item.str) && !/^\s/u.test(current.item.str)) {
        const gap = rtl ? prev.x - (current.x + current.width) : current.x - (prev.x + prev.width);
        if (gap > Math.min(prev.height, current.height) * 0.15) separator(' ', 'space');
      }
      const length = codePointLength(current.item.str);
      blockItems.push({ itemId: current.id, itemStart: 0, itemEnd: length, rawStart: rawOffset, rawEnd: rawOffset + length });
      rawParts.push(current.item.str); blockParts.push(current.item.str); rawOffset += length;
    }
  }
  finishBlock();
  const rawText = rawParts.join('');
  return { ...identity, schemaVersion: EXTRACTION_SCHEMA_VERSION, pdfjsVersion: input.pdfjsVersion,
    printedPageLabel: input.printedPageLabel, viewBox: input.viewBox, rotation: input.rotation, viewportTransform: input.viewportTransform,
    rawItems, styles: structuredClone(input.content.styles), rawText, normalizedText: blocks.map(block => block.normalizedText).join('\n\n'), blocks, separators,
    previousPdfPageIndex: input.pdfPageIndex > 0 ? input.pdfPageIndex - 1 : null,
    nextPdfPageIndex: input.pdfPageIndex + 1 < input.pageCount ? input.pdfPageIndex + 1 : null,
    warnings: [...(!rawText.trim() ? ['empty' as const] : []), ...(nonHorizontal ? ['non-horizontal' as const] : [])] };
}
