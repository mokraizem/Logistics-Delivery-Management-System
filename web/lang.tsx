import { createContext, type ReactNode, use, useLayoutEffect, useState } from 'react';
import { I18nProvider } from 'react-aria-components';
import { type Lang, text } from './text.ts';

const saved = localStorage.getItem('language');
const first: Lang =
  saved === 'en' || saved === 'ar' ? saved : navigator.language.startsWith('ar') ? 'ar' : 'en';

const Context = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({
  lang: first,
  setLang: () => {},
});

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState(first);
  useLayoutEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem('language', lang);
  }, [lang]);
  return (
    <Context value={{ lang, setLang }}>
      <I18nProvider locale={text[lang].locale}>{children}</I18nProvider>
    </Context>
  );
}

export const useText = () => text[use(Context).lang];
export const useRtl = () => use(Context).lang === 'ar';

export function LanguageButton() {
  const { lang, setLang } = use(Context);
  const other = lang === 'ar' ? 'en' : 'ar';
  return (
    <button type="button" lang={other} onClick={() => setLang(other)}>
      {text[other].language}
    </button>
  );
}
