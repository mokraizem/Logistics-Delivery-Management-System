import { useSyncExternalStore } from 'react';

// Light or dark follows the system until someone chooses with the van on the road.
const root = document.documentElement;
const system = matchMedia('(prefers-color-scheme: dark)');
const saved = localStorage.getItem('appearance');
if (saved === 'light' || saved === 'dark') root.style.colorScheme = saved;

export const isDark = () =>
  root.style.colorScheme === 'dark' || (root.style.colorScheme === '' && system.matches);

const listeners = new Set<() => void>();
system.addEventListener('change', () => {
  for (const tell of listeners) tell();
});

export function setDark(dark: boolean) {
  root.style.colorScheme = dark ? 'dark' : 'light';
  localStorage.setItem('appearance', root.style.colorScheme);
  for (const tell of listeners) tell();
}

/** For pictures that CSS cannot recolor: the map and the 3D rooms. */
export const useDark = () =>
  useSyncExternalStore((tell) => {
    listeners.add(tell);
    return () => listeners.delete(tell);
  }, isDark);
