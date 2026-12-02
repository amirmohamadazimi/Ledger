import { useEffect, useState } from 'react';
import type { ThemePref } from '../core/types';

const STORAGE_KEY = 'pl-theme';

export function useTheme() {
  const [pref, setPref] = useState<ThemePref>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch {
      // ignore storage errors
    }
    return 'system';
  });

  const [resolvedDark, setResolvedDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = pref === 'dark' || (pref === 'system' && mq.matches);
      setResolvedDark(dark);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    try {
      localStorage.setItem(STORAGE_KEY, pref);
    } catch {
      // ignore
    }
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [pref]);

  const cycleTheme = () => {
    setPref((cur) => (cur === 'system' ? 'light' : cur === 'light' ? 'dark' : 'system'));
  };

  return { pref, setPref, resolvedDark, cycleTheme };
}
