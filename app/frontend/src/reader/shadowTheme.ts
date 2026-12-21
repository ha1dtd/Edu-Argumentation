// 21-12-26 THEME — the dark colours that aws-quiz-app/js/rich-text-viewer.js (sha-pinned, never edited)
// hard-codes inside its shadow root, re-expressed as theme variables. Appended after the element's own
// <style> (same specificity, later wins). CSS custom properties inherit into the shadow tree.
// Each rule below mirrors one of the pinned file's rules; Dark's values are the pinned hexes.
export const SHADOW_THEME_CSS = `
code { background: rgb(var(--x-code-bg)); }
pre { background: rgb(var(--c-gray-900)); border-color: rgb(var(--c-gray-700)); }
pre code { background: transparent; }
h1, h2, h3, h4 { color: rgb(var(--c-white)); }
a { color: rgb(var(--c-brand-600)); }
blockquote { border-left-color: rgb(var(--c-brand-600)); color: rgb(var(--c-gray-400)); }
img { border-color: rgb(var(--c-gray-700)); background: rgb(var(--c-gray-900)); }
figcaption { color: rgb(var(--c-gray-400)); }
th, td { border-color: rgb(var(--c-gray-700)); }
th { background: rgb(var(--c-gray-800)); color: rgb(var(--c-white)); }
tr:nth-child(even) td { background: rgb(var(--x-zebra)); }
hr { border-top-color: rgb(var(--c-gray-700)); }
`;
