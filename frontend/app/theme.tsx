'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';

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

export function ThemeSelect() {
  const { preference, setPreference } = useTheme();
  const Icon = preference === 'light' ? Sun : preference === 'dark' ? Moon : Monitor;
  return <>
    <Icon size={16} aria-hidden="true" />
    <select aria-label="Change theme" value={preference}
      onChange={event => setPreference(event.currentTarget.value as ThemePreference)}>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
      <option value="system">System</option>
    </select>
  </>;
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { preference, setPreference } = useTheme();
  const options: Array<{ id: ThemePreference; label: string; icon: ReactNode }> = [
    { id: 'light', label: 'Light', icon: <Sun size={13} aria-hidden="true" /> },
    { id: 'dark', label: 'Dark', icon: <Moon size={13} aria-hidden="true" /> },
    { id: 'system', label: 'System', icon: <Monitor size={13} aria-hidden="true" /> },
  ];

  return (
    <div
      className="cr-theme-toggle"
      role="group"
      aria-label="Color theme"
      data-compact={compact || undefined}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 2,
        padding: 2,
        borderRadius: 999,
        border: '1px solid var(--cr-theme-border, #dce5e1)',
        background: 'var(--cr-theme-well, rgba(15, 23, 42, 0.05))',
      }}
    >
      {options.map(opt => {
        const active = preference === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-label={`${opt.label} theme`}
            aria-pressed={active}
            title={`${opt.label} theme`}
            onClick={() => setPreference(opt.id)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
              minHeight: compact ? 28 : 30,
              minWidth: compact ? 28 : undefined,
              padding: compact ? '0 7px' : '0 9px',
              borderRadius: 999,
              border: 0,
              background: active ? 'var(--cr-theme-active-bg, #205e4d)' : 'transparent',
              color: active ? 'var(--cr-theme-active-ink, #ffffff)' : 'var(--cr-theme-muted, #485364)',
              fontSize: 11.5,
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'background 150ms ease, color 150ms ease',
            }}
          >
            {opt.icon}
            {!compact && <span>{opt.label}</span>}
          </button>
        );
      })}
    </div>
  );
}
