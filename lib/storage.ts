const THEME_KEY = 'family-tree-theme';

// Family data lives in Supabase (see lib/useTreeSync.ts). Only the light/dark
// preference is kept on the device, because it is per-device by nature.

export function loadTheme(): 'light' | 'dark' | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(THEME_KEY);
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

export function saveTheme(theme: 'light' | 'dark'): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* ignore */
  }
}
