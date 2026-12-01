import { cpSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
for (const name of ['cmaps', 'standard_fonts', 'wasm']) {
  const destination = new URL(`apps/web/public/pdfjs/${name}/`, root);
  mkdirSync(destination, { recursive: true });
  cpSync(fileURLToPath(new URL(`node_modules/pdfjs-dist/${name}/`, root)), fileURLToPath(destination), { recursive: true });
}
mkdirSync(new URL('apps/web/public/licenses/', root), { recursive: true });
cpSync(new URL('node_modules/@fontsource/vazirmatn/LICENSE', root), new URL('apps/web/public/licenses/Vazirmatn-OFL.txt', root));
cpSync(new URL('node_modules/pdfjs-dist/LICENSE', root), new URL('apps/web/public/licenses/PDFjs-LICENSE.txt', root));
