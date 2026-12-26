import localFont from "next/font/local";

// Anek, one family for every script. Each file covers one script and says so with a unicode range,
// so the browser fetches it only when a letter of that script is on the page. The loader wants plain
// values here, which is why nothing is shared between the calls.

const latin = localFont({ src: "../../public/fonts/anek-latin.woff2", weight: "400 600", variable: "--latin", display: "swap", preload: true, declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-200B, U+200E-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215" }] });
const devanagari = localFont({ src: "../../public/fonts/anek-devanagari.woff2", weight: "400 600", variable: "--devanagari", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0900-097F, U+200C-200D, U+20B9, U+25CC" }] });
const bangla = localFont({ src: "../../public/fonts/anek-bangla.woff2", weight: "400 600", variable: "--bangla", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0980-09FE" }] });
const tamil = localFont({ src: "../../public/fonts/anek-tamil.woff2", weight: "400 600", variable: "--tamil", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0B82-0BFA" }] });
const telugu = localFont({ src: "../../public/fonts/anek-telugu.woff2", weight: "400 600", variable: "--telugu", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0C00-0C7F" }] });
const gujarati = localFont({ src: "../../public/fonts/anek-gujarati.woff2", weight: "400 600", variable: "--gujarati", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0A80-0AFF" }] });
const kannada = localFont({ src: "../../public/fonts/anek-kannada.woff2", weight: "400 600", variable: "--kannada", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0C80-0CF3" }] });
const malayalam = localFont({ src: "../../public/fonts/anek-malayalam.woff2", weight: "400 600", variable: "--malayalam", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0D00-0D7F" }] });
const gurmukhi = localFont({ src: "../../public/fonts/anek-gurmukhi.woff2", weight: "400 600", variable: "--gurmukhi", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0A01-0A76" }] });
const odia = localFont({ src: "../../public/fonts/anek-odia.woff2", weight: "400 600", variable: "--odia", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0B01-0B77" }] });

// The row of languages shows every script at once. These hold only the letters of the names, about 2 KB each,
// so choosing a language doesn't cost a megabyte of letters nobody reads.
const nameDevanagari = localFont({ src: "../../public/fonts/names/devanagari.woff2", variable: "--n-devanagari", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0900-097F" }] });
const nameBangla = localFont({ src: "../../public/fonts/names/bangla.woff2", variable: "--n-bangla", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0980-09FE" }] });
const nameTamil = localFont({ src: "../../public/fonts/names/tamil.woff2", variable: "--n-tamil", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0B82-0BFA" }] });
const nameTelugu = localFont({ src: "../../public/fonts/names/telugu.woff2", variable: "--n-telugu", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0C00-0C7F" }] });
const nameGujarati = localFont({ src: "../../public/fonts/names/gujarati.woff2", variable: "--n-gujarati", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0A80-0AFF" }] });
const nameKannada = localFont({ src: "../../public/fonts/names/kannada.woff2", variable: "--n-kannada", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0C80-0CF3" }] });
const nameMalayalam = localFont({ src: "../../public/fonts/names/malayalam.woff2", variable: "--n-malayalam", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0D00-0D7F" }] });
const nameGurmukhi = localFont({ src: "../../public/fonts/names/gurmukhi.woff2", variable: "--n-gurmukhi", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0A01-0A76" }] });
const nameOdia = localFont({ src: "../../public/fonts/names/odia.woff2", variable: "--n-odia", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0B01-0B77" }] });

export const fonts = [
  latin, devanagari, bangla, tamil, telugu, gujarati, kannada, malayalam, gurmukhi, odia,
  nameDevanagari, nameBangla, nameTamil, nameTelugu, nameGujarati, nameKannada, nameMalayalam, nameGurmukhi, nameOdia,
].map((f) => f.variable).join(" ");
