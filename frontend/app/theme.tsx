'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Moon, Sun } from 'lucide-react';
import styles from './theme.module.css';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'captionroom-theme';

interface ThemeContextValue {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  setPreference: (next: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  preference: 'system',
  resolved: 'light',
  setPreference: () => {},
});

function readStoredPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  } catch {
    // Ignore storage access errors in restricted frames.
  }
  return 'system';
}

function resolveSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const [resolved, setResolved] = useState<ResolvedTheme>('light');

  useEffect(() => {
    const stored = readStoredPreference();
    setPreferenceState(stored);
    const apply = (pref: ThemePreference) => {
      const next: ResolvedTheme = pref === 'system' ? resolveSystemTheme() : pref;
      setResolved(next);
      document.documentElement.dataset.theme = next;
      document.documentElement.dataset.themePref = pref;
    };
    apply(stored);

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onMediaChange = () => {
      const current = readStoredPreference();
      if (current === 'system') apply('system');
    };
    mq.addEventListener('change', onMediaChange);
    return () => mq.removeEventListener('change', onMediaChange);
  }, []);

  const setPreference = (next: ThemePreference) => {
    setPreferenceState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage quota / privacy mode errors.
    }
    const effective: ResolvedTheme = next === 'system' ? resolveSystemTheme() : next;
    setResolved(effective);
    document.documentElement.dataset.theme = effective;
    document.documentElement.dataset.themePref = next;
  };

  return (
    <ThemeContext.Provider value={{ preference, resolved, setPreference }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeToggle() {
  const { resolved, setPreference } = useTheme();
  const next = resolved === 'dark' ? 'light' : 'dark';
  const Icon = next === 'light' ? Sun : Moon;
  const label = 'Switch to ' + next + ' theme';
  return <span className={`cr-theme-toggle ${styles.toggle}`}>
    <button type="button" className={styles.trigger} aria-label={label} title={label} onClick={() => setPreference(next)}>
      <Icon size={16} aria-hidden="true" />
    </button>
  </span>;
}
