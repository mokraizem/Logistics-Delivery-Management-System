// Light or dark follows the system until someone chooses on the sign-in page.
const root = document.documentElement;
const saved = localStorage.getItem('appearance');
if (saved === 'light' || saved === 'dark') root.style.colorScheme = saved;

export const isDark = () =>
  root.style.colorScheme === 'dark' ||
  (root.style.colorScheme === '' && matchMedia('(prefers-color-scheme: dark)').matches);

export function setDark(dark: boolean) {
  root.style.colorScheme = dark ? 'dark' : 'light';
  localStorage.setItem('appearance', root.style.colorScheme);
}
