// Theme switcher UI (21-12-26). Two parts, one store (shell/theme.ts):
//   <ThemeSegmented/>   the 4-way button group in Settings (role=group + aria-pressed, NOT radiogroup:
//                       gate-study-more counts [role=radiogroup] across the mounted-but-hidden screens)
//   <ThemeQuickToggle/> the small header button that cycles Dark -> Light -> Low glare -> Auto
import { THEME_PREFS, nextPref, resolveTheme, setThemePref, useThemePref } from './theme';
import type { ThemePref } from './theme';

export function ThemeSegmented() {
  const pref = useThemePref();
  return (
    <div id="theme-seg" className="theme-seg" role="group" aria-label="Colour theme">
      {THEME_PREFS.map((option) => (
        <button
          key={option.id}
          type="button"
          data-theme-option={option.id}
          aria-pressed={pref === option.id ? 'true' : 'false'}
          onClick={() => setThemePref(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

const LABEL: Record<ThemePref, string> = { dark: 'Dark', light: 'Light', lowglare: 'Low glare', auto: 'Auto' };

function Icon({ pref }: { pref: ThemePref }) {
  const common = { className: 'w-6 h-6', fill: 'none', stroke: 'currentColor', viewBox: '0 0 24 24', 'aria-hidden': true } as const;
  const stroke = { strokeLinecap: 'round', strokeLinejoin: 'round', strokeWidth: 2 } as const;
  if (pref === 'dark') return <svg {...common}><path {...stroke} d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></svg>;
  if (pref === 'light') {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="4" {...stroke} />
        <path {...stroke} d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    );
  }
  if (pref === 'lowglare') {
    return (
      <svg {...common}>
        <path {...stroke} d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z" />
        <path {...stroke} d="M8 12h8" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="9" {...stroke} />
      <path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" />
    </svg>
  );
}

export function ThemeQuickToggle({ className }: { className: string }) {
  const pref = useThemePref();
  const next = nextPref(pref);
  const shown = pref === 'auto' ? `Auto (${LABEL[resolveTheme('auto')]})` : LABEL[pref];
  return (
    <button
      id="theme-toggle"
      type="button"
      className={className}
      data-theme-pref={pref}
      onClick={() => setThemePref(next)}
      aria-label={`Theme: ${shown}. Switch to ${LABEL[next]}`}
      title={`Theme: ${shown}. Click for ${LABEL[next]}`}
    >
      <Icon pref={pref} />
    </button>
  );
}
