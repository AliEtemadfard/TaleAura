// Original synthetic book text; no live inference or private logs.
import assert from 'node:assert/strict';

export async function checkOverlap({ c, snapshot, request, answerFor, withServer, headers }) {
  const second = { ...request.passages[0], id: 'synthetic-second-window', text: 'لیلا نقاش است.' };
  second.rawEnd = second.rawStart + Array.from(second.text).length;
  const input = { ...request, passages: [...request.passages, second] };
  const candidate = answerFor(input); candidate.sentences[0].sourceIds = ['S1', 'S2'];
  await withServer({ provider: 'nvidia', key: 'synthetic-key' }, { provider: async () => candidate }, async base => {
    const response = await fetch(base + '/api/companion/ask', { method: 'POST', headers, body: JSON.stringify(input) });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.answer.sentences[0].quote, answerFor(request).sentences[0].quote);
    assert.equal(result.answer.sentences[0].sourceIds.length, 2);
  });
  // An inaccurate attachment is repaired from actual evidence, not rejected.
  const misplaced = answerFor(input); misplaced.sentences[0].sourceIds = [second.id];
  assert.equal(c.validateAnswer(misplaced, input.passages).sentences[0].sourceIds[0], request.passages[0].id);
  const paraphrase = { kind: 'answer', sentences: [{ text: 'لیلا نزدیک پنجره نشست.', sourceIds: [], quote: '', interpretation: false }] };
  const accepted = c.validateAnswer(paraphrase, input.passages);
  assert.equal(accepted.sentences[0].overlap, 'words'); assert.equal(accepted.sentences[0].quote, '');
  assert.deepEqual(c.validateAnswer(accepted, input.passages), accepted); // persistence/read-time idempotence
  const generic = { kind: 'answer', sentences: [{ text: 'این است که در آن بود.', sourceIds: [], quote: '', interpretation: false }] };
  assert.throws(() => c.validateAnswer(generic, input.passages), e => e.reason === 'overlap');
  // A different-language answer can use a real excerpt without literal prose overlap.
  const english = { ...second, text: 'Laleh is a script writer.', rawStart: 0, rawEnd: 25 };
  const translated = { kind: 'answer', sentences: [{ text: 'لاله فیلمنامه‌نویس است.', sourceIds: [], quote: 'a script writer', interpretation: false }] };
  assert.equal(c.validateAnswer(translated, [english]).kind, 'answer');
  const named = { ...english, text: 'Kharazov is a garden keeper.' };
  named.rawEnd = Array.from(named.text).length;
  const namedAnswer = { kind: 'answer', sentences: [{ text: 'خارازوف نگهبان باغ است.', sourceIds: [], quote: '', interpretation: false }] };
  assert.equal(c.validateAnswer(namedAnswer, [named]).sentences[0].overlap, 'name');
  // Overall relevance is intentionally permissive; unsupported shared sentences
  // are not promoted into durable per-book memory.
  const combined = c.validateAnswer({ kind: 'answer', sentences: [paraphrase.sentences[0], { ...generic.sentences[0], text: 'کهکشان آندرومدا سفینه فضانوردان' }] }, input.passages);
  assert.equal(combined.sentences[1].overlap, 'shared');
  const remembered = c.rememberTurn({ ...snapshot.conversation, turns: [], memory: [] }, {
    id: 'overlap-memory', request: input.identity, question: input.question, answer: combined, passages: input.passages,
  });
  assert.equal(remembered.memory.length, 1);

  // A rewound view clips sources, history and memory without modifying K/F.
  const rewound = structuredClone(snapshot);
  const laterText = 'راز_بعد_از_صفحه_فعلی در باغ آشکار شد.';
  const later = { ...rewound.pages[0], pdfPageIndex: 1, rawText: laterText,
    blocks: [{ ...rewound.pages[0].blocks[0], id: 'later-page', rawStart: 0, rawEnd: Array.from(laterText).length, normalizedText: laterText }] };
  rewound.pages = [rewound.pages[0], later];
  rewound.book.reading.K = { pdf_page_index: 2, offset: 0 }; rewound.book.reading.V.pdf_page_index = 1;
  const before = c.buildRequest(rewound, 'باغ', 'question');
  const turn = { id: 'later-view-turn', request: before.identity, question: 'باغ', answer: { kind: 'unsupported', sentences: [] }, passages: before.passages };
  rewound.conversation.turns = [turn]; rewound.book.reading.V.pdf_page_index = 0;
  const k = structuredClone(rewound.book.reading.K), f = structuredClone(rewound.book.reading.F);
  const after = c.buildRequest(rewound, 'باغ', 'question');
  assert.equal(after.passages.every(p => p.pdfPageIndex === 0), true);
  assert.equal(after.identity.contextBoundary.pdf_page_index, 1);
  assert.equal(after.history.length, 0); assert.equal(c.turnAllowed(turn, after.identity), false);
  assert.equal(JSON.stringify(c.modelMessages(after)).includes('راز_بعد_از_صفحه_فعلی'), false);
  assert.deepEqual(rewound.book.reading.K, k); assert.deepEqual(rewound.book.reading.F, f);
  assert.throws(() => c.validateRequest({ ...after, passages: before.passages }), /chatInvalidRequest/);
  assert.throws(() => c.buildRequest(rewound, 'باغ', 'passage', { generationId: rewound.generationId, pdfPageIndex: 1, rawStart: 0, rawEnd: 5 }), /chatSelectionOutside/);
  // A move backwards while an answer is in flight invalidates its delivery.
  await assert.rejects(c.askCompanion(before, async () => ({ kind: 'unsupported', sentences: [] }), new AbortController().signal, async () => after.identity), /chatStale/);
  // Browser verification can examine the complete local prefix without sending
  // it to the provider; an outside-prefix or other-generation window is refused.
  const alternate = { ...second, id: 'another-local-window' };
  const localAnswer = { kind: 'answer', sentences: [{ text: second.text, sourceIds: [], quote: second.text, interpretation: false }] };
  const checked = await c.askCompanion(request, async () => localAnswer, new AbortController().signal, undefined, { overlapPassages: [alternate] });
  assert.equal(checked.sentences[0].sourceIds[0], alternate.id);
  await assert.rejects(c.askCompanion(request, async () => localAnswer, new AbortController().signal, undefined, { overlapPassages: [{ ...alternate, pdfPageIndex: 1 }] }), /chatStale/);
  console.log('PASS: whole-answer overlap, multilingual source excerpts, paraphrases without quotes, misplaced/multiple citations, generic/unrelated rejection, conservative memory, viewed-page ceiling before retrieval/history and at delivery, local-prefix verification and no K/F navigation writes.');
}
