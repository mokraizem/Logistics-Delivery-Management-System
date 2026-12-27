import { createContext, type ReactNode, use, useState } from 'react';
import { I18nProvider } from 'react-aria-components';
import { en, type Text } from './text.ts';

type Lang = 'en' | 'ar';
/** Arabic is its own download, so nobody waits for words they do not read. */
const words: { en: Text; ar?: Text } = { en };
async function load(lang: Lang) {
  if (lang === 'ar') words.ar ??= (await import('./text.ar.ts')).ar;
}

const saved = localStorage.getItem('language');
const first: Lang =
  saved === 'en' || saved === 'ar' ? saved : navigator.language.startsWith('ar') ? 'ar' : 'en';

await load(first);

const Context = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({
  lang: first,
  setLang: () => {},
});

// The layout stays left to right in both languages; only the words change. The owner's decision.
function remember(lang: Lang) {
  document.documentElement.lang = lang;
  localStorage.setItem('language', lang);
}
remember(first);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState(first);
  const setLang = async (l: Lang) => {
    await load(l);
    remember(l);
    set(l);
  };
  return (
    <Context value={{ lang, setLang }}>
      {/* Arabic words, but "Latn" tells React Aria that columns and arrow keys run left to right. */}
      <I18nProvider locale={lang === 'ar' ? 'ar-Latn-AE' : 'en-GB'}>{children}</I18nProvider>
    </Context>
  );
}

export const useText = () => words[use(Context).lang] ?? en;

export function LanguageButton() {
  const { lang, setLang } = use(Context);
  const other = lang === 'ar' ? 'en' : 'ar';
  return (
    <button type="button" lang={other} onClick={() => setLang(other)}>
      {other === 'ar' ? 'العربية' : 'English'}
    </button>
  );
}
