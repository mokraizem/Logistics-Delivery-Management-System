import { useQuery } from '@tanstack/react-query';
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  lazyRouteComponent,
  Navigate,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import type { ComponentType } from 'react';
import type { Me, Role } from '../shared/api.ts';
import { api, meQuery, problemOf, queries } from './api.ts';
import css from './app.module.css';
import { LanguageButton, useText } from './lang.tsx';
import { SignIn } from './SignIn.tsx';

type Page = 'board' | 'companies' | 'people';

const PAGES: Record<Role, Page[]> = {
  super_admin: ['companies'],
  company_admin: ['people', 'board'],
  operations_manager: ['board'],
  dispatcher: ['board'],
  warehouse_manager: [],
  driver: [],
  customer: [],
};

function Frame() {
  const t = useText();
  const me = useQuery(meQuery);
  if (me.isPending) return null;
  if (!me.data) {
    const problem = problemOf(me.error);
    if (problem !== 'failed') return <SignIn closed={problem === 'closed'} />;
    return (
      <p role="alert" className={css.message}>
        {t.problem.failed}
      </p>
    );
  }
  const { name, role, company } = me.data;
  return (
    <div className={css.frame}>
      <header className={css.bar}>
        <b dir="auto">{company ?? t.nav.platform}</b>
        <nav aria-label={t.nav.label}>
          {PAGES[role].map((page) => (
            <Link key={page} to={`/${page}`}>
              {t.nav[page]}
            </Link>
          ))}
        </nav>
        <span>{t.nav.who(name, t.role[role])}</span>
        <LanguageButton />
        <button
          type="button"
          onClick={async () => {
            await api('auth/sign-out', 'POST', {});
            queries.clear();
            location.assign('/');
          }}
        >
          {t.nav.signOut}
        </button>
      </header>
      <Outlet />
    </div>
  );
}

const useMe = () => useQuery(meQuery).data as Me;

function Home() {
  const t = useText();
  const { role } = useMe();
  const [first] = PAGES[role];
  if (first) return <Navigate to={`/${first}`} replace />;
  return <p className={css.message}>{t.nav.nothing(t.role[role])}</p>;
}

/** The API refuses the data anyway; this keeps people off screens that would only show an error. */
function only(page: Page, Screen: ComponentType) {
  return function Guarded() {
    return PAGES[useMe().role].includes(page) ? <Screen /> : <Navigate to="/" replace />;
  };
}

const root = createRootRoute({ component: Frame, notFoundComponent: () => <Navigate to="/" /> });
const router = createRouter({
  routeTree: root.addChildren([
    createRoute({ getParentRoute: () => root, path: '/', component: Home }),
    createRoute({
      getParentRoute: () => root,
      path: '/board',
      component: only(
        'board',
        lazyRouteComponent(() => import('./board/Board.tsx'), 'Board'),
      ),
    }),
    createRoute({
      getParentRoute: () => root,
      path: '/companies',
      component: only(
        'companies',
        lazyRouteComponent(() => import('./lists/Companies.tsx'), 'Companies'),
      ),
    }),
    createRoute({
      getParentRoute: () => root,
      path: '/people',
      component: only(
        'people',
        lazyRouteComponent(() => import('./lists/People.tsx'), 'People'),
      ),
    }),
  ]),
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

export const App = () => <RouterProvider router={router} />;
