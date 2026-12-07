/**
 * Theme selection (S2, S15).
 *
 * The app starts light for everyone: the system preference is deliberately NOT
 * followed, because a dark OS used to flip the app for a visitor who never chose
 * a theme. The root `.dark` class is the single source of truth, and `index.html`
 * repeats the storage read inline because it must decide before the first paint,
 * before any module exists. `theme.spec.ts` keeps both readers on the same key.
 */

export type Theme = 'light' | 'dark';

/** Clinic-neutral key (S5): the theme is a visitor choice, not Villadent data. */
export const THEME_STORAGE_KEY = 'agendapro-theme';

/** Pre-SaaS key (S5): read once by the migration below, then deleted. */
const LEGACY_THEME_STORAGE_KEY = 'villadent-theme';

/** Browser chrome colour, matching the `--background` token of each theme. */
export const THEME_COLOR: Readonly<Record<Theme, string>> = {
  light: '#ffffff',
  dark: '#0f171c',
};

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Safari in private mode throws on access instead of returning null.
    return null;
  }
}

/** The stored choice; anything that is not `'dark'` means light. */
export function readTheme(store: Storage | null = storage()): Theme {
  migrateThemeKey(store);
  try {
    return store?.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

/** The visitor's own choice, or `null` when they never picked one. */
export function storedTheme(store: Storage | null = storage()): Theme | null {
  migrateThemeKey(store);
  try {
    const value = store?.getItem(THEME_STORAGE_KEY);
    return value === 'dark' || value === 'light' ? value : null;
  } catch {
    return null;
  }
}

/**
 * One-shot S5 migration, mirrored by the inline script of `index.html`: the pre-SaaS
 * choice moves to the neutral key and the old key is deleted, so nothing reads the old
 * name again. A choice already stored under the new key wins, and no other data is touched.
 */
function migrateThemeKey(store: Storage | null): void {
  try {
    const legacy = store?.getItem(LEGACY_THEME_STORAGE_KEY);
    if (legacy == null) return;
    if (store?.getItem(THEME_STORAGE_KEY) == null) store?.setItem(THEME_STORAGE_KEY, legacy);
    store?.removeItem(LEGACY_THEME_STORAGE_KEY);
  } catch {
    // Storage blocked (private mode): nothing to migrate and nothing to lose.
  }
}

/** The theme the document is actually painted with. */
export function currentTheme(root?: HTMLElement): Theme {
  const element = root ?? (typeof document === 'undefined' ? null : document.documentElement);
  return element?.classList.contains('dark') ? 'dark' : 'light';
}

/** Paints a theme and syncs the browser chrome; stores nothing. */
export function applyTheme(theme: Theme): Theme {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }
  const meta = typeof document === 'undefined' ? null : document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', THEME_COLOR[theme]);
  return theme;
}

/** Paints a theme and remembers the choice. A blocked storage must not break the toggle. */
export function setTheme(theme: Theme, store: Storage | null = storage()): Theme {
  applyTheme(theme);
  try {
    store?.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* the theme still applies for this session */
  }
  return theme;
}

export function toggleTheme(): Theme {
  return setTheme(currentTheme() === 'dark' ? 'light' : 'dark');
}
