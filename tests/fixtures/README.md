# Original Persian reader fixture

`persian-reader.pdf` contains the six newly authored Persian story blocks from the [spoiler-policy specification](../../docs/spoiler-policy.md), one block per physical page. It contains no personal or third-party novel. It may be used, modified and redistributed as project test material.

The PDF was authored using ReportLab with Persian shaping and an embedded Vazirmatn font from the pinned Fontsource package. The font's [SIL Open Font License notice](../../apps/web/public/licenses/Vazirmatn-OFL.txt) is retained. The first two physical pages intentionally have no printed number; the remaining pages show Persian labels ۱–۴. Physical indexes remain 0–5. It is a text-bearing PDF, not a screenshot of a novel; its shaped presentation-form text is not an extraction-quality golden dataset.

Verified six pages with text; independently rendered all six using PDF.js/native canvas and visually reviewed for shaping, readable lines, margins and page labels. These are fixture checks, not an app browser test. Its import/navigation/persistence/removal smoke journey was interrupted when Computer Use could not verify the browser URL; the user has since prohibited Computer Use. That journey remains **NOT TESTED**. Phase 2 now checks native extraction/source spans through the focused CLI utility; no OCR or scanned-document work is planned.

For a manual smoke check, select this file with **Add PDF**, open it, move to page 3, zoom and fit, switch interface language, return/reload/reopen and check the same page, inspect a narrow viewport, then remove this disposable library entry. The source file should remain unchanged. No test framework or generation dependency is needed to use the supplied PDF.

Phase 2 CLI result: `npm run check:extraction` passes on this unchanged PDF: 6 pages, 16 blocks, 45 mapped items. It checks known Persian text on its source pages, original items/transforms, deterministic IDs, raw spans and length-changing normalization. No extracted story output is committed. The utility uses existing Vite/PDF.js dependencies and is not a browser-storage or responsiveness test.
