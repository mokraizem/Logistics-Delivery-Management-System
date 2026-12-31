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
  useLocation,
} from '@tanstack/react-router';
import * as m from 'motion/react-m';
import { type ComponentType, useEffect, useRef } from 'react';
import type { Role } from '../shared/api.ts';
import { api, meQuery, problemOf, queries, shipmentsQuery, useMe } from './api.ts';
import css from './app.module.css';
import { LanguageButton, useText } from './lang.tsx';
import { SignIn } from './SignIn.tsx';
import { Mark } from './scene/Mark.tsx';
import { Road } from './scene/Road.tsx';

type Page =
  | 'today'
  | 'drive'
  | 'fleet'
  | 'routes'
  | 'load'
  | 'warehouse'
  | 'problems'
  | 'map'
  | 'orders'
  | 'shipments'
  | 'board'
  | 'companies'
  | 'people'
  | 'finances'
  | 'reports';

const PAGES: Record<Role, [Page, ...Page[]]> = {
  super_admin: ['companies', 'reports'],
  company_admin: [
    'orders',
    'problems',
    'board',
    'routes',
    'warehouse',
    'load',
    'map',
    'fleet',
    'people',
    'finances',
    'reports',
  ],
  operations_manager: [
    'today',
    'problems',
    'map',
    'board',
    'routes',
    'warehouse',
    'load',
    'fleet',
    'orders',
    'reports',
  ],
  dispatcher: ['board', 'routes', 'load', 'problems', 'map', 'fleet', 'orders'],
  warehouse_manager: ['warehouse', 'load', 'orders'],
  driver: ['drive', 'orders'],
  customer: ['shipments', 'orders'],
};

/** Pages for people without an account. They bring their own frame. */
const OPEN = /^\/(track|tour|contact)(\/|$)/;
const Shell = () => (OPEN.test(useLocation().pathname) ? <Outlet /> : <Frame />);

function Frame() {
  const t = useText();
  const me = useQuery(meQuery);
  const { pathname } = useLocation();
  const pages = useRef<HTMLElement>(null);
  // On a phone not every page fits the bar, so the one you are on moves into view.
  useEffect(() => {
    const nav = pages.current;
    const here = nav?.querySelector<HTMLElement>('[aria-current]');
    if (nav && here) nav.scrollLeft = here.offsetLeft - (nav.clientWidth - here.offsetWidth) / 2;
  }, [pathname, me.data]);
  // The link for a new password also works for someone who asked for it in Settings.
  if (pathname === '/reset') return <SignIn problem="signed_out" />;
  if (me.isPending) return null;
  if (!me.data) {
    const problem = problemOf(me.error);
    if (problem !== 'failed') return <SignIn problem={problem} />;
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
        <Mark />
        <b dir="auto">{company ?? t.nav.platform}</b>
        <nav ref={pages} aria-label={t.nav.label}>
          {PAGES[role].map((page) => (
            <Link key={page} to={`/${page}`} viewTransition>
              {({ isActive }) => (
                <>
                  {isActive && (
                    <m.i
                      layoutId="here"
                      transition={{ type: 'spring', duration: 0.35, bounce: 0.15 }}
                    />
                  )}
                  <span>{t.nav[page]}</span>
                  {page === 'shipments' && <Unread />}
                </>
              )}
            </Link>
          ))}
        </nav>
        <Link
          to="/settings"
          aria-label={`${t.nav.who(name, t.role[role])}. ${t.nav.settings}`}
          title={t.nav.settings}
        >
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <path d="M2 6h9M15 6h3M2 14h3M9 14h9" />
            <circle cx="13" cy="6" r="2" />
            <circle cx="7" cy="14" r="2" />
          </svg>
          <small>{t.nav.who(name, t.role[role])}</small>
        </Link>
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
      <Road slim />
    </div>
  );
}

/** How much news a customer has not read yet, on every page they are on. */
function Unread() {
  const n = useQuery(shipmentsQuery).data?.news.filter((n) => n.fresh).length;
  return n ? <em>{n}</em> : null;
}

const Home = () => <Navigate to={`/${PAGES[useMe().role][0]}`} replace />;

/** The API refuses the data anyway; this keeps people off screens that would only show an error. */
function only(page: Page, Screen: ComponentType) {
  return function Guarded() {
    return PAGES[useMe().role].includes(page) ? <Screen /> : <Navigate to="/" replace />;
  };
}

const root = createRootRoute({ component: Shell, notFoundComponent: () => <Navigate to="/" /> });
const orders = createRoute({
  getParentRoute: () => root,
  path: '/orders',
  component: only(
    'orders',
    lazyRouteComponent(() => import('./orders/Orders.tsx'), 'Orders'),
  ),
});
// Orders reads the id itself, so the list stays as it was when an order opens beside it.
const oneOrder = createRoute({ getParentRoute: () => orders, path: '$id' });
const drive = createRoute({
  getParentRoute: () => root,
  path: '/drive',
  component: only(
    'drive',
    lazyRouteComponent(() => import('./drive/Drive.tsx'), 'Drive'),
  ),
});
const oneStop = createRoute({ getParentRoute: () => drive, path: '$id' });
const TrackPage = lazyRouteComponent(() => import('./site/TrackPage.tsx'), 'TrackPage');
/** Instead of the text of the error, which is for us and not for visitors. */
function Broken() {
  return (
    <p role="alert" className={css.message}>
      {useText().problem.failed}
    </p>
  );
}
const router = createRouter({
  defaultErrorComponent: Broken,
  routeTree: root.addChildren([
    createRoute({ getParentRoute: () => root, path: '/', component: Home }),
    createRoute({ getParentRoute: () => root, path: '/track', component: TrackPage }),
    createRoute({ getParentRoute: () => root, path: '/track/$code', component: TrackPage }),
    createRoute({
      getParentRoute: () => root,
      path: '/tour',
      component: lazyRouteComponent(() => import('./site/Tour.tsx'), 'Tour'),
    }),
    createRoute({
      getParentRoute: () => root,
      path: '/contact',
      component: lazyRouteComponent(() => import('./site/Contact.tsx'), 'Contact'),
    }),
    // The sign-in page reads these itself. Signed in, there is nothing to register.
    createRoute({ getParentRoute: () => root, path: '/register', component: Home }),
    createRoute({ getParentRoute: () => root, path: '/register/$who', component: Home }),
    createRoute({ getParentRoute: () => root, path: '/forgot', component: Home }),
    createRoute({ getParentRoute: () => root, path: '/reset', component: Home }),
    orders.addChildren([oneOrder]),
    drive.addChildren([oneStop]),
    createRoute({
      getParentRoute: () => root,
      path: '/today',
      component: only(
        'today',
        lazyRouteComponent(() => import('./today/Today.tsx'), 'Today'),
      ),
    }),
    createRoute({
      getParentRoute: () => root,
      path: '/problems',
      component: only(
        'problems',
        lazyRouteComponent(() => import('./problems/Problems.tsx'), 'Problems'),
      ),
    }),
    createRoute({
      getParentRoute: () => root,
      path: '/map',
      component: only(
        'map',
        lazyRouteComponent(() => import('./map/LiveMap.tsx'), 'LiveMap'),
      ),
    }),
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
      path: '/routes',
      component: only(
        'routes',
        lazyRouteComponent(() => import('./routes/Routes.tsx'), 'Routes'),
      ),
    }),
    createRoute({
      getParentRoute: () => root,
      path: '/load',
      component: only(
        'load',
        lazyRouteComponent(() => import('./load/LoadPage.tsx'), 'LoadPage'),
      ),
    }),
    createRoute({
      getParentRoute: () => root,
      path: '/warehouse',
      component: only(
        'warehouse',
        lazyRouteComponent(() => import('./warehouse/Warehouse.tsx'), 'Warehouse'),
      ),
    }),
    createRoute({
      getParentRoute: () => root,
      path: '/shipments',
      component: only(
        'shipments',
        lazyRouteComponent(() => import('./shipments/Shipments.tsx'), 'Shipments'),
      ),
    }),
    createRoute({
      getParentRoute: () => root,
      path: '/fleet',
      component: only(
        'fleet',
        lazyRouteComponent(() => import('./fleet/Fleet.tsx'), 'Fleet'),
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
    createRoute({
      getParentRoute: () => root,
      path: '/finances',
      component: only(
        'finances',
        lazyRouteComponent(() => import('./finances/Finances.tsx'), 'Finances'),
      ),
    }),
    // For the Company Admin and the customer; the API refuses everyone else.
    createRoute({
      getParentRoute: () => root,
      path: '/invoices/$id',
      component: lazyRouteComponent(() => import('./finances/InvoicePage.tsx'), 'InvoicePage'),
    }),
    createRoute({
      getParentRoute: () => root,
      path: '/settings',
      component: lazyRouteComponent(() => import('./settings/Settings.tsx'), 'Settings'),
    }),
    createRoute({
      getParentRoute: () => root,
      path: '/reports',
      component: only(
        'reports',
        lazyRouteComponent(() => import('./reports/Reports.tsx'), 'Reports'),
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
