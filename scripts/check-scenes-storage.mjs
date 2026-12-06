import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transformWithEsbuild } from 'vite';

// Small, explicitly synthetic transaction double. Exercises the real storage
// guard code; it does NOT establish browser IndexedDB persistence or migration.
class DatabaseDouble {
  stores = new Map(['books', 'extractions', 'conversations', 'scenes'].map(n => [n, new Map()]));
  tail = Promise.resolve();
  transaction(names, mode) {
    let release;
    const predecessor = this.tail;
    this.tail = new Promise(resolve => { release = resolve; });
    const tx = { mode, error: null, pending: 0, aborted: false, staged: null,
      objectStore: name => ({ get: key => enqueue(() => structuredClone(tx.staged.get(name).get(key))),
        put: value => enqueue(() => { tx.staged.get(name).set(value.documentId ?? value.id, structuredClone(value)); }),
        delete: key => enqueue(() => tx.staged.get(name).delete(key)),
      }),
      abort: () => { tx.aborted = true; tx.error = new Error('aborted'); },
    };
    const initialized = predecessor.then(() => { tx.staged = new Map(names.map(n => [n, structuredClone(this.stores.get(n))])); });
    const enqueue = operation => {
      tx.pending++; const req = {};
      initialized.then(() => queueMicrotask(() => {
        try { if (!tx.aborted) { req.result = operation(); req.onsuccess?.(); } }
        catch (error) { tx.error = error; tx.aborted = true; }
        tx.pending--;
        if (!tx.pending) setImmediate(() => {
          if (tx.pending || tx.finished) return; tx.finished = true;
          if (!tx.aborted && mode === 'readwrite') for (const [n, store] of tx.staged) this.stores.set(n, store);
          if (tx.aborted) tx.onabort?.(); else tx.oncomplete?.(); release();
        });
      })); return req;
    };
    return tx;
  }
}
async function loadStorage() {
  const uri = code => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
  const base = new URL('../apps/web/src/', import.meta.url), modules = {};
  for (const name of ['extraction', 'companion', 'cover', 'scene', 'storage']) {
    let { code } = await transformWithEsbuild(await readFile(new URL(name + '.ts', base), 'utf8'), name + '.ts', { loader: 'ts', target: 'es2022' });
    code = code.replace(/from ["']\.\/([a-z]+)["']/g, (_, key) => `from '${modules[key]}'`); modules[name] = uri(code);
  }
  return import(modules.storage);
}
export async function checkSceneStorage(scene, snapshot, request, generated) {
  const db = new DatabaseDouble(), oldWindow = globalThis.window, oldIDB = globalThis.indexedDB;
  globalThis.window = { dispatchEvent() {}, addEventListener() {}, removeEventListener() {} };
  globalThis.indexedDB = { open: () => { const r = {}; queueMicrotask(() => { r.result = db; r.onsuccess(); }); return r; } };
  db.stores.get('books').set(snapshot.book.id, structuredClone(snapshot.book));
  db.stores.get('extractions').set(snapshot.book.id, { bookInstanceId: snapshot.book.instanceId, generationId: snapshot.generationId });
  db.stores.get('conversations').set(snapshot.book.id, structuredClone(snapshot.conversation));
  const st = await loadStorage(), image = new Blob(['synthetic decoded image placeholder'], { type: 'image/png' });
  const book = snapshot.book;
  try {
    const claimed = await Promise.all([st.claimScene(book, request), st.claimScene(book, { ...request, jobId: 'competing-job' })]);
    assert.deepEqual(claimed, [true, false], 'one atomic lease across tabs');
    assert.equal(await st.saveSceneResult(book, request, generated, image), true);
    let state = await st.getSceneState(book); assert.equal(state.library.assets.length, 1); assert.equal(state.library.entities.length, 1);
    assert.equal(state.library.entities[0].description, generated.plan.entities[0].description);
    const rewind = await st.getSceneState(book, 0); assert.equal(rewind.library.assets.length, 0); assert.equal(rewind.library.entities.length, 0);
    assert.equal(db.stores.get('scenes').get(book.id).assets.length, 1, 'navigation hides without deleting');
    assert.equal(await st.saveSceneResult(book, request, generated, image), false, 'duplicate response rejected');
    const earlier = scene.buildSceneRequest(snapshot, rewind.library, 0, 'earlier-job');
    assert.equal(await st.claimScene(book, earlier), true);
    assert.equal(db.stores.get('scenes').get(book.id).entities.length, 0, 'explicit earlier request drops future identity collisions');
    assert.equal(db.stores.get('scenes').get(book.id).assets.length, 0);
    await st.releaseScene(book, earlier.jobId);
    // Same page view change, clear epoch, regeneration, deletion and correction
    // each independently prevent an otherwise valid late result from saving.
    for (const change of ['view', 'clear', 'generation', 'delete', 'boundary', 'visual-clear']) {
      db.stores.get('books').set(book.id, structuredClone(book));
      db.stores.get('conversations').set(book.id, structuredClone(snapshot.conversation));
      db.stores.get('extractions').set(book.id, { bookInstanceId: book.instanceId, generationId: snapshot.generationId });
      db.stores.get('scenes').delete(book.id);
      assert.equal(await st.claimScene(book, request), true);
      if (change === 'view') db.stores.get('books').get(book.id).reading.V.pdf_page_index = 0;
      if (change === 'clear') await st.clearConversation(book);
      if (change === 'generation') db.stores.get('extractions').get(book.id).generationId = 'new-generation';
      if (change === 'delete') db.stores.get('books').delete(book.id);
      if (change === 'boundary') await st.setBoundary(book, 1, true);
      if (change === 'visual-clear') await st.clearScenes(book);
      assert.equal(await st.saveSceneResult(book, request, generated, image), false, 'stale save: ' + change);
    }
    db.stores.get('books').set(book.id, structuredClone(book));
    db.stores.get('scenes').delete(book.id);
    assert.equal(await st.claimScene(book, request), true);
    assert.equal(await st.saveSceneResult(book, request, generated, image), true);
    await st.setBoundary(book, 1, true);
    state = await st.getSceneState(book); assert.equal(state.library.entities.length, 0); assert.equal(state.library.assets.length, 0, 'correction purges later bytes');
    assert.equal(scene.eligibleScenes(state.library, request.identity).assets.length, 0);
  } finally { globalThis.window = oldWindow; globalThis.indexedDB = oldIDB; }
}
