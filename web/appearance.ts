import { motionValue } from 'motion/react';

// Light or dark follows the system until someone chooses with the van on the road.
const root = document.documentElement;
const system = matchMedia('(prefers-color-scheme: dark)');
const saved = localStorage.getItem('appearance');
if (saved === 'light' || saved === 'dark') root.style.colorScheme = saved;

export const isDark = () =>
  root.style.colorScheme === 'dark' || (root.style.colorScheme === '' && system.matches);

/** The hour on every page: 0 is day, 1 is night. The van sets it, and everything drawn follows. */
export const night = motionValue(isDark() ? 1 : 0);
const share = (t: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (t - from) / (to - from)));
function paint(t: number) {
  // Whole percents only: nobody sees less, and the page is not painted more often than that.
  const set = (name: string, n: number) => {
    const value = `${Math.round(n * 100)}%`;
    if (root.style.getPropertyValue(name) !== value) root.style.setProperty(name, value);
  };
  set('--night', t);
  set('--turn', share(t, 0.35, 0.65));
  set('--flip', t > 0.5 ? 1 : 0);
  set('--dusk', Math.min(share(t, 0.08, 0.42), share(t, 0.85, 0.55)) * 0.8);
}
paint(night.get());
night.on('change', paint);

system.addEventListener('change', () => night.set(isDark() ? 1 : 0));

export function setDark(dark: boolean) {
  root.style.colorScheme = dark ? 'dark' : 'light';
  localStorage.setItem('appearance', root.style.colorScheme);
}
