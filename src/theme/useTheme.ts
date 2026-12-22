import { useCallback, useEffect, useState } from 'react';

export type ThemeName = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'hamied-portfolio:theme';

const DARK_QUERY = '(prefers-color-scheme: dark)';

function readStoredTheme(): ThemeName | null {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function writeStoredTheme(theme: ThemeName): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Storage can be unavailable (private mode, disabled cookies). The theme
    // still switches for the rest of the session.
  }
}

function systemTheme(): ThemeName {
  try {
    return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function applyTheme(theme: ThemeName): void {
  document.documentElement.dataset.theme = theme;
}

function documentTheme(): ThemeName | null {
  const value = document.documentElement.dataset.theme;
  return value === 'light' || value === 'dark' ? value : null;
}

export interface ThemeController {
  theme: ThemeName;
  /** true when the visitor has made an explicit choice (stored in localStorage). */
  hasStoredPreference: boolean;
  toggleTheme(): void;
  setTheme(next: ThemeName): void;
}

/**
 * Theme state, persistence and `prefers-color-scheme` handling.
 *
 * Resolution order: a stored choice, then the theme the inline bootstrap script
 * already applied to <html>, then the OS preference, then light.
 */
export function useTheme(): ThemeController {
  const [theme, setThemeState] = useState<ThemeName>(() => {
    return readStoredTheme() ?? documentTheme() ?? systemTheme();
  });
  const [hasStoredPreference, setHasStoredPreference] = useState<boolean>(
    () => readStoredTheme() !== null,
  );

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  // Follow the OS while the visitor has not made an explicit choice.
  useEffect(() => {
    if (hasStoredPreference) {
      return;
    }
    let media: MediaQueryList;
    try {
      media = window.matchMedia(DARK_QUERY);
    } catch {
      return;
    }
    const onChange = (event: MediaQueryListEvent): void => {
      setThemeState(event.matches ? 'dark' : 'light');
    };
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    }
    media.addListener(onChange);
    return () => media.removeListener(onChange);
  }, [hasStoredPreference]);

  // Keep two open tabs in sync.
  useEffect(() => {
    const onStorage = (event: StorageEvent): void => {
      if (event.key !== THEME_STORAGE_KEY) {
        return;
      }
      const next = event.newValue === 'dark' ? 'dark' : event.newValue === 'light' ? 'light' : null;
      if (next !== null) {
        setThemeState(next);
        setHasStoredPreference(true);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setTheme = useCallback((next: ThemeName): void => {
    setThemeState(next);
    writeStoredTheme(next);
    setHasStoredPreference(true);
  }, []);

  // The next theme is derived from the rendered state, so the localStorage write
  // stays outside the state updater: updaters must be pure and may run twice.
  const toggleTheme = useCallback((): void => {
    const next: ThemeName = theme === 'dark' ? 'light' : 'dark';
    setThemeState(next);
    writeStoredTheme(next);
    setHasStoredPreference(true);
  }, [theme]);

  return { theme, hasStoredPreference, toggleTheme, setTheme };
}
