// The site's fonts in the package (tools/lib/extension-build.mjs copies them), the letters each file has as
// server/web/style.css tells them.
const CYRILLIC = 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116';
const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';

export const FONTS = [
  { family: 'Golos Text', weight: '400 900', unicodeRange: CYRILLIC, file: 'fonts/golos-text-cyrillic-wght-normal.woff2' },
  { family: 'Golos Text', weight: '400 900', unicodeRange: LATIN, file: 'fonts/golos-text-latin-wght-normal.woff2' },
  { family: 'Unbounded', weight: '200 900', unicodeRange: CYRILLIC, file: 'fonts/unbounded-cyrillic-wght-normal.woff2' },
  { family: 'Unbounded', weight: '200 900', unicodeRange: LATIN, file: 'fonts/unbounded-latin-wght-normal.woff2' },
];

/** Gives a document (`view`: its window) the fonts, each from what `source(font)` has: an address or the bytes. */
export function addFonts(view, source) {
  for (const font of FONTS) {
    const { family, weight, unicodeRange } = font;
    view.document.fonts.add(new view.FontFace(family, source(font), { weight, unicodeRange, display: 'swap' }));
  }
}
