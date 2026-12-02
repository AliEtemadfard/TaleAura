import { readFile } from 'node:fs/promises';
import { transformWithEsbuild } from 'vite';

// Reuse existing Vite tooling for the shared pure service, without a second build.
export async function loadCompanion() {
  const uri = code => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
  const source = new URL('../apps/web/src/', import.meta.url);
  const extraction = await transformWithEsbuild(await readFile(new URL('extraction.ts', source), 'utf8'), 'extraction.ts', { loader: 'ts', target: 'es2022' });
  const companion = await transformWithEsbuild(await readFile(new URL('companion.ts', source), 'utf8'), 'companion.ts', { loader: 'ts', target: 'es2022' });
  return import(uri(companion.code.replace(/from ["']\.\/extraction["']/g, `from "${uri(extraction.code)}"`)));
}
