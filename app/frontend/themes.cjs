/**
 * THEME TOKENS (21-12-26, user order: "make the study app to have light mode, or some shit, that can
 * help me with glare from the screen").
 *
 * ONE source for every colour the app paints. tailwind.config.js maps each Tailwind colour it uses
 * (gray, red, green, ... brand, white) to a CSS variable `rgb(var(--c-<name>-<shade>) / <alpha-value>)`,
 * and the plugin at the bottom of this file emits the variable values per theme:
 *
 *   :root                      = DARK  (the look before this change; values are Tailwind's own defaults,
 *                                       so the default theme is byte-for-byte the same colours)
 *   [data-theme="light"]       = LIGHT (clean light, high contrast)
 *   [data-theme="lowglare"]    = LOW-GLARE (matte warm paper, no pure white, no pure black, softer accents)
 *
 * Every existing class (bg-gray-800, text-white, border-gray-700, text-green-400 ...) therefore
 * switches with the theme and no component had to be restyled. Opacity modifiers (bg-gray-900/60)
 * still work through <alpha-value>.
 *
 * ⚠ In the light themes the GRAY SCALE IS INVERTED ON PURPOSE: the app is written dark-first
 *   (gray-900 = page, gray-800 = card, white = heading ink, gray-400 = secondary text). A light theme
 *   keeps those ROLES and swaps the values: gray-900 is the page paper, white is the ink.
 * ⛔ Only the shades the app actually uses are overridden; any other shade inherits the dark value.
 *    If you start using a new shade, add it to every theme below and run gates/theme-contrast.mjs.
 * ⛔ Text-on-accent: `text-white` on a brand/red button must stay white; app.css re-pins it.
 */
const colors = require('tailwindcss/colors');

const SCALES = ['gray', 'red', 'green', 'amber', 'emerald', 'sky', 'blue', 'violet', 'teal', 'rose', 'purple', 'indigo'];

const BRAND = { 50: '#fef2f2', 100: '#fee2e2', 400: '#f87171', 500: '#ef4444', 600: '#ef5b5b', 900: '#222222', 950: '#111111' };

// name -> shade -> hex   (shade 'DEFAULT' for single-value tokens)
const DARK = { white: { DEFAULT: '#ffffff' }, brand: BRAND };
for (const s of SCALES) DARK[s] = Object.fromEntries(Object.entries(colors[s]).map(([k, v]) => [k, v]));

const LIGHT = {
  white: { DEFAULT: '#0f172a' }, // the INK (headings, active text)
  gray: {
    50: '#0b0f19', 100: '#111827', 200: '#1f2937', 300: '#374151', 400: '#475264', 500: '#5a6474',
    600: '#c2c8d2', 700: '#dfe3e9', 800: '#ffffff', 900: '#f1f3f6',
  },
  brand: { 400: '#b42323', 500: '#d03a3a', 600: '#c0392b', 900: '#8e2a22' },
  red: { 300: '#b42318', 400: '#b91c1c', 500: '#dc2626', 600: '#b91c1c', 700: '#b91c1c' },
  green: { 300: '#166534', 400: '#15803d', 500: '#3fa862', 700: '#8fd3a3', 900: '#d7f0dd' },
  amber: { 300: '#92400e', 400: '#b45309', 500: '#d97706' },
  emerald: { 400: '#047857', 500: '#059669' },
  sky: { 400: '#0369a1', 500: '#0284c7' },
  blue: { 300: '#1d4ed8', 500: '#1d4ed8' },
  violet: { 500: '#6d28d9' }, teal: { 500: '#0f766e' }, rose: { 500: '#be123c' },
  purple: { 500: '#7e22ce' }, indigo: { 500: '#4338ca' },
};

const LOWGLARE = {
  white: { DEFAULT: '#2a2823' }, // dark warm grey ink, never pure black
  gray: {
    50: '#1c1b17', 100: '#24221d', 200: '#2e2b24', 300: '#3a362d', 400: '#4a4539', 500: '#5a5446',
    600: '#c1b9a6', 700: '#d9d2c1', 800: '#ece7da', 900: '#e4ded0',
  },
  brand: { 400: '#8e3832', 500: '#a8483f', 600: '#9b3f37', 900: '#7d302b' },
  red: { 300: '#8e3832', 400: '#8e3832', 500: '#a8483f', 600: '#8e3832', 700: '#8f3a34' },
  green: { 300: '#3e6b45', 400: '#43714b', 500: '#5c8f63', 700: '#9bbf9f', 900: '#cfdcc8' },
  amber: { 300: '#7d5514', 400: '#86601b', 500: '#a67b2e' },
  emerald: { 400: '#36665a', 500: '#4a806d' },
  sky: { 400: '#3f6580', 500: '#4f7a96' },
  blue: { 300: '#46628f', 500: '#46628f' },
  violet: { 500: '#6a4f94' }, teal: { 500: '#3b6e6a' }, rose: { 500: '#94485c' },
  purple: { 500: '#744b8a' }, indigo: { 500: '#4f5a94' },
};

// Non-Tailwind tokens (used by app.css / the shadow DOM override / inline styles).
const EXTRA = {
  dark: {
    paper: '#ffffff', body: '#cbd5e1', 'on-accent': '#ffffff',
    'ok-border': '#10b981', 'ok-fill': '16 185 129', 'bad-border': '#ef4444', 'bad-fill': '239 68 68',
    'pick-border': '#6366f1', 'pick-fill': '99 102 241',
    'tok-ctl': '#c586c0', 'tok-kw': '#569cd6', 'tok-fn': '#dcdcaa', 'tok-cls': '#4ec9b0', 'tok-var': '#9cdcfe',
    'tok-str': '#ce9178', 'tok-num': '#b5cea8', 'tok-cmt': '#6a9955', 'tok-marker': '#f0b429',
    'tok-add': '#3be8b0', 'tok-remove': '#ff5555',
    'code-bg': '255 255 255 / 0.1', 'zebra': '255 255 255 / 0.02', 'edge': '255 255 255 / 0.05',
  },
  light: {
    paper: '#ffffff', body: '#1f2937', 'on-accent': '#ffffff',
    'ok-border': '#047857', 'ok-fill': '4 120 87', 'bad-border': '#b91c1c', 'bad-fill': '185 28 28',
    'pick-border': '#4338ca', 'pick-fill': '67 56 202',
    'tok-ctl': '#8e3a99', 'tok-kw': '#0b57a4', 'tok-fn': '#7a5a00', 'tok-cls': '#0b6b5a', 'tok-var': '#0b5a8a',
    'tok-str': '#a1371a', 'tok-num': '#2f6b2f', 'tok-cmt': '#4f6b4a', 'tok-marker': '#8a5200',
    'tok-add': '#0f6b3e', 'tok-remove': '#b91c1c',
    'code-bg': '15 23 42 / 0.08', 'zebra': '15 23 42 / 0.03', 'edge': '15 23 42 / 0.08',
  },
  lowglare: {
    paper: '#f1ecdf', body: '#3a362d', 'on-accent': '#ffffff',
    'ok-border': '#3f7a62', 'ok-fill': '63 122 98', 'bad-border': '#9a3f39', 'bad-fill': '154 63 57',
    'pick-border': '#4f5a94', 'pick-fill': '79 90 148',
    'tok-ctl': '#7d4a85', 'tok-kw': '#2f5e8f', 'tok-fn': '#6e5311', 'tok-cls': '#2f6358', 'tok-var': '#2f5a78',
    'tok-str': '#8f4a2e', 'tok-num': '#4a6b3a', 'tok-cmt': '#4c6046', 'tok-marker': '#7d5514',
    'tok-add': '#2f6b4e', 'tok-remove': '#9a3f39',
    'code-bg': '42 40 35 / 0.08', 'zebra': '42 40 35 / 0.03', 'edge': '42 40 35 / 0.10',
  },
};
// `paper` also carries the diagram/figure card (book images are drawn for white paper).

const hexToTriple = (hex) => {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)).join(' ');
};
const isHex = (v) => typeof v === 'string' && v[0] === '#';

const cssVarsFor = (palette, extra) => {
  const out = {};
  for (const [name, shades] of Object.entries(palette)) {
    for (const [shade, hex] of Object.entries(shades)) {
      out[shade === 'DEFAULT' ? `--c-${name}` : `--c-${name}-${shade}`] = hexToTriple(hex);
    }
  }
  for (const [k, v] of Object.entries(extra)) out[`--x-${k}`] = isHex(v) ? hexToTriple(v) : v;
  return out;
};

/** Tailwind `colors` extension: every scale reads its variable. */
const tailwindColors = () => {
  const ref = (name, shade) => `rgb(var(--c-${name}${shade === 'DEFAULT' ? '' : `-${shade}`}) / <alpha-value>)`;
  const out = { white: ref('white', 'DEFAULT'), paper: 'rgb(var(--x-paper) / <alpha-value>)' };
  for (const [name, shades] of Object.entries(DARK)) {
    if (name === 'white') continue;
    out[name] = Object.fromEntries(Object.keys(shades).map((s) => [s, ref(name, s)]));
  }
  return out;
};

const themePlugin = ({ addBase }) => {
  addBase({
    ':root': cssVarsFor(DARK, EXTRA.dark),
    'html[data-theme="light"]': cssVarsFor(LIGHT, EXTRA.light),
    'html[data-theme="lowglare"]': cssVarsFor(LOWGLARE, EXTRA.lowglare),
  });
};

module.exports = { DARK, LIGHT, LOWGLARE, EXTRA, tailwindColors, themePlugin, hexToTriple };
