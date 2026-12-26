import { Link } from '@tanstack/react-router';
import bar from '../app.module.css';
import { LanguageButton, useText } from '../lang.tsx';
import css from './site.module.css';

/** The sign over the pages that anyone can open. */
export function Top() {
  const t = useText().site;
  return (
    <header className={`${bar.bar} ${css.top}`}>
      <svg viewBox="7 8 18 16" width="20" height="18" aria-hidden="true">
        <path d="M7.5 9l7 7-7 7M17 9l7 7-7 7" />
      </svg>
      <b>{t.name}</b>
      <nav aria-label={t.name}>
        {(['/track', '/tour'] as const).map((to) => (
          <Link key={to} to={to}>
            {({ isActive }) => (
              <>
                {isActive && <i />}
                <span>{to === '/track' ? t.track : t.tour}</span>
              </>
            )}
          </Link>
        ))}
      </nav>
      <LanguageButton />
      <Link to="/">{t.signIn}</Link>
    </header>
  );
}
