// Focused CLI fixture check, not a browser/storage test or a test framework.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { transformWithEsbuild } from 'vite';
import { getDocument, version as pdfjsVersion } from 'pdfjs-dist/legacy/build/pdf.mjs';

const root = new URL('../', import.meta.url);
const source = await readFile(new URL('apps/web/src/extraction.ts', root), 'utf8');
// Transpile the same pure mapping module used in the app; no duplicate algorithm.
const compiled = (await transformWithEsbuild(source, 'extraction.ts', { loader: 'ts', target: 'es2022', format: 'esm' })).code;
const { buildExtractedPage, normalizePersian, rawRangeForNormalized, sliceRaw, codePointLength, EXTRACTION_VERSION } =
  await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
const bytes = await readFile(new URL('tests/fixtures/persian-reader.pdf', root));
const documentId = createHash('sha256').update(bytes).digest('hex');
const task = getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, verbosity: 0,
  standardFontDataUrl: new URL('node_modules/pdfjs-dist/standard_fonts/', root).pathname.replace(/^\/(.:\/)/, '$1') });
try {
  const pdf = await task.promise;
  assert.equal(pdf.numPages, 6);
  const labels = await pdf.getPageLabels();
  const expected = ['پاکت', 'آرمان', 'کشو', 'نامه', 'برادر', 'قطار'];
  let blockCount = 0, itemCount = 0;
  const pages = [];
  for (let index = 0; index < pdf.numPages; index++) {
    const pdfPage = await pdf.getPage(index + 1);
    const content = await pdfPage.getTextContent({ disableNormalization: true, includeMarkedContent: true });
    const input = { documentId, generationId: 'authorized-fixture-check', pdfPageIndex: index, pageCount: pdf.numPages, pdfjsVersion,
      printedPageLabel: labels?.[index] ?? null, content, viewBox: [...pdfPage.view], rotation: pdfPage.rotate, viewportTransform: [...pdfPage.getViewport({ scale: 1 }).transform] };
    const page = buildExtractedPage(input);
    pages.push(page);
    assert.equal(page.pdfPageIndex, index);
    assert.equal(page.printedPageLabel, labels?.[index] ?? null);
    assert.equal(page.previousPdfPageIndex, index ? index - 1 : null);
    assert.equal(page.nextPdfPageIndex, index + 1 < pdf.numPages ? index + 1 : null);
    assert(page.normalizedText.includes(expected[index]), `Known fixture text missing on PDF index ${index}`);
    assert.deepEqual(page.rawItems.map(item => item.original), content.items);
    assert.deepEqual(buildExtractedPage(input).blocks.map(block => block.id), page.blocks.map(block => block.id));
    for (const block of page.blocks) {
      blockCount++;
      assert.equal(block.documentId, documentId);
      assert.equal(block.extractionVersion, EXTRACTION_VERSION);
      assert.equal(block.generationId, input.generationId);
      assert.equal(block.pdfPageIndex, index);
      assert.equal(normalizePersian(sliceRaw(page, block)).text, block.normalizedText);
      assert.equal(Array.from(page.normalizedText).slice(block.normalizedStart, block.normalizedEnd).join(''), block.normalizedText);
      for (const span of block.itemSpans) {
        itemCount++;
        const item = page.rawItems.find(item => item.id === span.itemId)?.original;
        assert(item && 'str' in item);
        assert.equal(Array.from(page.rawText).slice(span.rawStart, span.rawEnd).join(''), Array.from(item.str).slice(span.itemStart, span.itemEnd).join(''));
        assert.equal(item.transform.length, 6);
      }
      if (block.normalizedText.length) {
        const range = rawRangeForNormalized(block, 0, codePointLength(block.normalizedText));
        assert(range && range.rawStart >= block.rawStart && range.rawEnd <= block.rawEnd);
      }
    }
    pdfPage.cleanup();
  }
  assert(!pages[0].normalizedText.includes('برادر'));
  // Length-changing presentation form + whitespace, Unicode astral character,
  // punctuation, paragraph boundary and meaningful Persian half-space.
  const raw = '🙂 كيان  مي‌رود\r\n\r\nپايان، ﻻ';
  const normalized = normalizePersian(raw, 23);
  assert.equal(normalized.text, '🙂 کیان می‌رود\n\nپایان، لا');
  const mapped = { normalizedText: normalized.text, normalizationMap: normalized.map };
  assert.deepEqual(rawRangeForNormalized(mapped, 0, 1), { rawStart: 23, rawEnd: 24 });
  const end = codePointLength(normalized.text), rawEnd = 23 + codePointLength(raw);
  assert.deepEqual(rawRangeForNormalized(mapped, end - 2, end), { rawStart: rawEnd - 1, rawEnd });
  assert.equal(rawRangeForNormalized(mapped, -1, 2), null);
  console.log(`PASS: one authorized Persian PDF, ${pages.length} pages, ${blockCount} blocks, ${itemCount} mapped items; known text/page identity, deterministic IDs, raw spans/coordinates and length-changing normalization checked.`);
  console.log('NOT TESTED: browser rendering/interaction, IndexedDB migration/persistence/deletion races and responsiveness.');
} finally { await task.destroy(); }
