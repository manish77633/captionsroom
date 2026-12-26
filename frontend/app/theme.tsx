'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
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

const themes = [
  { id: 'light', label: 'Light', Icon: Sun },
  { id: 'dark', label: 'Dark', Icon: Moon },
  { id: 'system', label: 'System', Icon: Monitor },
] as const;

export function ThemeToggle() {
  const { preference, setPreference } = useTheme();
  const CurrentIcon = themes.find(theme => theme.id === preference)?.Icon ?? Monitor;
  return <Dialog.Root>
    <span className={`cr-theme-toggle ${styles.toggle}`}>
      <Dialog.Trigger type="button" className={styles.trigger} aria-label="Change theme" title="Change theme">
        <CurrentIcon size={16} aria-hidden="true" />
      </Dialog.Trigger>
    </span>
    <Dialog.Portal>
      <Dialog.Overlay className={styles.overlay} />
      <Dialog.Content className={styles.menu} aria-describedby={undefined}>
        <Dialog.Title>Color theme</Dialog.Title>
        {themes.map(({ id, label, Icon }) => <Dialog.Close key={id} type="button"
          aria-pressed={preference === id} onClick={() => setPreference(id)}>
          <Icon size={15} aria-hidden="true" /> <span>{label}</span>
          {preference === id && <Check size={15} aria-hidden="true" />}
        </Dialog.Close>)}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
