import { Link } from '@tanstack/react-router';
import bar from '../app.module.css';
import { LanguageButton, useText } from '../lang.tsx';
import { Mark } from '../scene/Mark.tsx';
import css from './site.module.css';

/** The sign over the pages that anyone can open. */
export function Top() {
  const t = useText().site;
  return (
    <header className={`${bar.bar} ${css.top}`}>
      <Mark />
      <b>{t.name}</b>
      <nav aria-label={t.name}>
        {(['/track', '/tour', '/contact'] as const).map((to) => (
          <Link key={to} to={to}>
            {({ isActive }) => (
              <>
                {isActive && <i />}
                <span>{t[to.slice(1) as 'track' | 'tour' | 'contact']}</span>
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
