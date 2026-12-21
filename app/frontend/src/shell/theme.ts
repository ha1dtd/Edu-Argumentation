// THEME (21-12-26, user: "make the study app to have light mode, or some shit, that can help me with
// glare from the screen"). Three looks + Auto, chosen per DEVICE (localStorage, never the database).
//
//   dark      the original look (default, unchanged)
//   light     clean light
//   lowglare  matte warm paper, dark-grey ink, softer accents (made for glare)
//   auto      follow the OS `prefers-color-scheme` (light -> light, otherwise dark)
//
// The colours themselves are CSS variables (themes.cjs -> :root / html[data-theme=…]); this file only
// decides WHICH theme and writes `data-theme` on <html>. ⚠ index.html carries an inline copy of
// `resolve` + the storage key, run in <head> BEFORE first paint so there is no flash — keep the two equal.
import { useSyncExternalStore } from 'react';

export type ThemePref = 'dark' | 'light' | 'lowglare' | 'auto';
export type ThemeName = 'dark' | 'light' | 'lowglare';

export const THEME_KEY = 'edu-theme';
export const THEME_PREFS: { id: ThemePref; label: string; hint: string }[] = [
  { id: 'dark', label: 'Dark', hint: 'The original dark look.' },
  { id: 'light', label: 'Light', hint: 'Clean light, high contrast.' },
  { id: 'lowglare', label: 'Low glare', hint: 'Warm matte paper, softer colours, easier on the eyes in a bright room.' },
  { id: 'auto', label: 'Auto', hint: 'Follows your device setting (light or dark).' },
];

const isPref = (value: unknown): value is ThemePref => value === 'dark' || value === 'light' || value === 'lowglare' || value === 'auto';

export function readPref(): ThemePref {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    if (isPref(stored)) return stored;
  } catch {
    /* storage blocked: fall through to the default */
  }
  return 'dark';
}

export function resolveTheme(pref: ThemePref): ThemeName {
  if (pref !== 'auto') return pref;
  try {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

const listeners = new Set<() => void>();
let current: ThemePref = typeof window === 'undefined' ? 'dark' : readPref();

function apply() {
  document.documentElement.setAttribute('data-theme', resolveTheme(current));
}

export function setThemePref(pref: ThemePref) {
  current = pref;
  try {
    window.localStorage.setItem(THEME_KEY, pref);
  } catch {
    /* private mode / blocked: the choice lasts until reload */
  }
  apply();
  listeners.forEach((fn) => fn());
}

/** The next preference in the header's quick-toggle cycle. */
export const nextPref = (pref: ThemePref): ThemePref => THEME_PREFS[(THEME_PREFS.findIndex((p) => p.id === pref) + 1) % THEME_PREFS.length].id;

if (typeof window !== 'undefined') {
  apply();
  // Auto follows the OS while the page is open; other choices ignore it.
  try {
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
      if (current === 'auto') apply();
    });
  } catch {
    /* no matchMedia */
  }
  // Another tab of the same browser changed it.
  window.addEventListener('storage', (event) => {
    if (event.key !== THEME_KEY) return;
    current = readPref();
    apply();
    listeners.forEach((fn) => fn());
  });
}

export function useThemePref(): ThemePref {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => current,
    () => 'dark' as ThemePref,
  );
}
