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

export async function loadCover() {
  const source = await readFile(new URL('../apps/web/src/cover.ts', import.meta.url), 'utf8');
  const result = await transformWithEsbuild(source, 'cover.ts', { loader: 'ts', target: 'es2022' });
  return import(`data:text/javascript;base64,${Buffer.from(result.code).toString('base64')}`);
}

export async function loadScene() {
  const source = await readFile(new URL('../apps/web/src/scene.ts', import.meta.url), 'utf8');
  const result = await transformWithEsbuild(source, 'scene.ts', { loader: 'ts', target: 'es2022' });
  return import(`data:text/javascript;base64,${Buffer.from(result.code).toString('base64')}`);
}

export async function loadI18n() {
  const source = await readFile(new URL('../apps/web/src/i18n.ts', import.meta.url), 'utf8');
  const result = await transformWithEsbuild(source, 'i18n.ts', { loader: 'ts', target: 'es2022' });
  return import(`data:text/javascript;base64,${Buffer.from(result.code).toString('base64')}`);
}
