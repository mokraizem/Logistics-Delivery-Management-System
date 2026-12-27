import type Lenis from 'lenis';
import { useMotionValue, useReducedMotion } from 'motion/react';
import {
  lazy,
  type RefObject,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { Role } from '../../shared/api.ts';
import { clock } from '../../shared/clock.ts';
import { useText } from '../lang.tsx';
import { Road } from '../scene/Road.tsx';
import { Moon, Skyline, Van } from '../scene/Scene.tsx';
import { Depot, Motorway, Office, Shop, Villa } from './Buildings.tsx';
import { CodeForm } from './CodeForm.tsx';
import { gsap, startScroll } from './scroll.ts';
import css from './site.module.css';
import { Top } from './Top.tsx';

// Brings the map, so it waits until someone has nearly scrolled to it.
const Coverage = lazy(() => import('./Coverage.tsx').then((m) => ({ default: m.Coverage })));

/** Who has the delivery in hand at every stop, and when. The first moment is before anything happens. */
const WHO: Role[] = ['customer', 'warehouse_manager', 'dispatcher', 'operations_manager', 'driver'];
const TIMES = [340, 370, 510, 555, 840, 1160];
// The van drives for a while and stands for a while; these are shares of the scroll.
const FIRST = 0.6;
const DRIVE = 1.3;
const STAND = 1;
const END = FIRST + WHO.length * (DRIVE + STAND);
/** When the van reaches a place, and the middle of its stay there. */
const reach = (i: number) => (i ? FIRST + i * (DRIVE + STAND) - STAND : 0);
const middle = (i: number) => (i ? reach(i) + STAND / 2 : 0);

/** Where they are, and their size. */
const CLOUDS: [number, number, number][] = [
  [1010, 70, 1.2],
  [1190, 260, 0.8],
  [1450, 180, 0.7],
  [1690, 60, 1],
  [2180, 170, 1.3],
];

/** One delivery through one day: scrolling is driving. */
export function Tour() {
  const still = useReducedMotion();
  const foot = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const t = useText().site;
  useEffect(() => {
    const seen = new IntersectionObserver(([it]) => it?.isIntersecting && setNear(true), {
      rootMargin: '100%',
    });
    if (foot.current) seen.observe(foot.current);
    return () => seen.disconnect();
  }, []);
  return (
    <div className={css.page}>
      <Top />
      <main>
        {still ? <Pictures /> : <Day />}
        <div className={css.coverage} ref={foot}>
          {near && (
            <Suspense>
              <Coverage />
            </Suspense>
          )}
        </div>
        <section className={css.ask}>
          <h2>{t.ask}</h2>
          <CodeForm />
        </section>
      </main>
      <Road slim />
    </div>
  );
}

function useBuildings() {
  const text = useText();
  const board = text.site.minutes(12);
  return [
    <Shop key="shop" />,
    <Depot key="depot" />,
    <Office key="office" />,
    <Motorway key="motorway" board={board} />,
    <Villa key="villa" />,
  ];
}

/** The same story without movement, for people who asked their computer for less of it. */
function Pictures() {
  const text = useText();
  const t = text.site;
  const buildings = useBuildings();
  return (
    <div className={css.pictures}>
      <h1>{t.title.join(' ')}</h1>
      {WHO.map((who, i) => (
        <section key={who}>
          <Sign i={i} />
          {buildings[i]}
        </section>
      ))}
    </div>
  );
}

function Sign({ i }: { i: number }) {
  const stop = useText().site.stops[i];
  return (
    <div className={css.sign}>
      <time>{clock(TIMES[i + 1] ?? 0)}</time>
      <h2>{stop?.name}</h2>
      <p>{stop?.says}</p>
    </div>
  );
}

function Day() {
  const text = useText();
  const t = text.site;
  const root = useRef<HTMLElement>(null);
  const range = useRef<HTMLInputElement>(null);
  const hour = useRef<HTMLOutputElement>(null);
  const turn = useMotionValue(0);
  const [here, setHere] = useState(0);
  const { goTo, slide } = useDay({ root, range, hour, turn, onReach: setHere });
  const buildings = useBuildings();

  const world = (night: boolean) => (
    <div className={css.layer} data-night={night || undefined} aria-hidden="true">
      {buildings.map((building, i) => (
        <div key={WHO[i]} style={{ left: `${(i + 1) * 100}%` }}>
          {building}
        </div>
      ))}
      {/* The road in between: lamps. */}
      {[...Array(16)].map((_, i) => (
        <i key={i} style={{ left: `${20 + i * 36}%` }} />
      ))}
    </div>
  );

  return (
    <section
      className={css.day}
      ref={root}
      style={{ height: `calc(100svh - var(--road) + ${Math.round(END * 72)}svh)` }}
    >
      <div className={css.stage}>
        <div className={css.sky} aria-hidden="true">
          <div data-sky="dawn" />
          <div data-sky="dusk" />
          <div data-sky="night" />
          <i data-sky="sun" />
          <i data-sky="moon" />
          <div data-sky="van" />
          <Moon className={css.moon} />
        </div>
        <svg className={css.clouds} data-move="clouds" aria-hidden="true">
          {CLOUDS.map(([x, y, size]) => (
            <path
              key={x}
              transform={`translate(${x} ${y}) scale(${size})`}
              d="M12 40h150M44 24h96M66 8h38"
            />
          ))}
        </svg>
        <div className={css.distance} data-move="far" aria-hidden="true">
          <Skyline />
          <div data-night>
            <Skyline />
          </div>
        </div>
        <div className={css.distance} data-near data-move="near" aria-hidden="true">
          <Skyline />
          <div data-night>
            <Skyline />
          </div>
        </div>
        <div className={css.asphalt}>
          <div data-night />
        </div>
        <div className={css.world} data-move="world">
          {world(false)}
          {world(true)}
          <div className={css.title}>
            <h1>
              {t.title.map((line) => (
                <span key={line}>{line} </span>
              ))}
            </h1>
            <p>{t.titleHelp}</p>
          </div>
          {t.stops.map((stop, i) => (
            <div key={WHO[i]} className={css.stop} style={{ left: `${(i + 1) * 100}%` }}>
              <Sign i={i} />
              <button
                type="button"
                aria-label={stop.name}
                title={t.again}
                tabIndex={here === i + 1 ? 0 : -1}
                onClick={(e) => e.detail < 2 && here !== i + 1 && goTo(i + 1)}
                onDoubleClick={() => goTo(i + 1, true)}
              >
                <span>{text.role[WHO[i] ?? 'driver']}</span>
              </button>
            </div>
          ))}
        </div>
        <div className={css.van} aria-hidden="true">
          <Van turn={turn} width={150} />
          <div data-night>
            <Van turn={turn} width={150} />
          </div>
        </div>
        <svg className={css.carton} data-move="carton" viewBox="0 0 34 30" aria-hidden="true">
          <path d="M0 4h34v26H0z" />
          <path d="M0 4h34v7H0zM14 4h6v13h-6z" />
        </svg>
        <div className={css.control}>
          <output ref={hour}>{clock(TIMES[0] ?? 0)}</output>
          <div>
            <input
              ref={range}
              type="range"
              min="0"
              max="1000"
              step="5"
              defaultValue="0"
              aria-label={t.along}
              onChange={(e) => slide(Number(e.target.value) / 1000)}
            />
            <ol>
              {t.stops.map((stop, i) => (
                <li key={WHO[i]} style={{ left: `${(middle(i + 1) / END) * 100}%` }}>
                  <button
                    type="button"
                    aria-current={here === i + 1 ? 'step' : undefined}
                    onClick={() => goTo(i + 1)}
                  >
                    <span>{stop.name}</span>
                    <time>{clock(TIMES[i + 1] ?? 0)}</time>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Ties the whole day to the scroll position. */
function useDay({
  root,
  range,
  hour,
  turn,
  onReach,
}: {
  root: RefObject<HTMLElement | null>;
  range: RefObject<HTMLInputElement | null>;
  hour: RefObject<HTMLOutputElement | null>;
  turn: { set: (degrees: number) => void };
  onReach: (place: number) => void;
}) {
  const lenis = useRef<Lenis | null>(null);
  const span = useRef({ start: 0, end: 0 });

  useLayoutEffect(() => {
    const scroll = startScroll();
    lenis.current = scroll.lenis;
    const all = gsap.context(() => {
      const night = '[data-night]';
      const wide = () => innerWidth;
      const line = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          ...{ trigger: root.current, start: 'top top', end: 'bottom bottom' },
          ...{ scrub: true, invalidateOnRefresh: true },
          onRefresh: ({ start, end }) => {
            span.current = { start, end };
          },
          onUpdate: ({ progress }) => {
            const at = progress * END;
            if (range.current) range.current.value = String(progress * 1000);
            if (hour.current) hour.current.textContent = clock(timeAt(at));
            onReach(WHO.findLastIndex((_, i) => at >= reach(i + 1) - DRIVE / 3) + 1);
          },
        },
      });
      const world = { x: 0 };
      for (let i = 1; i <= WHO.length; i++) {
        const go = { duration: DRIVE, ease: 'power1.inOut' };
        const from = reach(i) - DRIVE;
        line.to('[data-move=world]', { x: () => -i * wide(), ...go }, from);
        line.to('[data-move=clouds]', { x: () => -i * 0.07 * wide(), ...go }, from);
        line.to('[data-move=far]', { x: () => -i * 0.16 * wide(), ...go }, from);
        line.to('[data-move=near]', { x: () => -i * 0.42 * wide(), ...go }, from);
        // The wheels turn as far as the van has driven.
        const roll = { x: i, ...go, onUpdate: () => turn.set((world.x * wide() * 360) / 65) };
        line.to(world, roll, from);
      }

      // The day.
      const sunset = middle(5) - 0.6;
      line.to('[data-sky=dawn]', { autoAlpha: 0, duration: 2 }, 0.8);
      line.fromTo(night, { autoAlpha: 0.6 }, { autoAlpha: 0, duration: 1.4 }, 0);
      line.fromTo('[data-sky=sun]', { x: '4vw' }, { x: '78vw', duration: sunset }, 0);
      line.fromTo(
        '[data-sky=sun]',
        { y: '56svh' },
        { y: '7svh', duration: sunset / 2, ease: 'sine.out' },
        0,
      );
      line.to('[data-sky=sun]', { y: '64svh', duration: sunset / 2, ease: 'sine.in' }, sunset / 2);
      line.fromTo('[data-sky=dusk]', { autoAlpha: 0 }, { autoAlpha: 1, duration: 1 }, sunset - 1.3);
      line.fromTo(
        '[data-sky=night]',
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 0.7 },
        sunset - 0.4,
      );
      line.to(night, { autoAlpha: 1, duration: 0.7 }, sunset - 0.5);
      line.fromTo(
        '[data-sky=moon]',
        { x: '70vw', y: '60svh' },
        { y: '8svh', duration: END - sunset, ease: 'sine.out' },
        sunset,
      );

      line.to('[data-sky=moon]', { autoAlpha: 1, duration: 0.3 }, sunset + 0.1);
      line.to('[data-move=clouds]', { autoAlpha: 0.12, duration: 0.8 }, sunset - 0.6);

      // The carton: from the shop into the van, onto a shelf and back, and at last to the door.
      const van = () => Math.max(24, wide() * 0.2) + 44;
      const carton = '[data-move=carton]';
      const out = () => wide() * (wide() < 700 ? 0.5 : 0.62);
      const hop = (to: () => number, y: number, at: number) => {
        line.to(carton, { x: to, duration: 0.3 }, at);
        line.to(carton, { y: Math.min(y, -60) - 60, duration: 0.15, ease: 'sine.out' }, at);
        line.to(carton, { y, duration: 0.15, ease: 'sine.in' }, at + 0.15);
      };
      gsap.set(carton, { x: out() });
      line.to(carton, { autoAlpha: 1, duration: 0.08 }, reach(1));
      hop(van, -26, reach(1) + 0.3);
      line.to(carton, { autoAlpha: 0, duration: 0.05 }, reach(1) + 0.6);
      line.to(carton, { autoAlpha: 1, duration: 0.05 }, reach(2));
      hop(out, -120, reach(2) + 0.05);
      hop(van, -26, reach(2) + 0.6);
      line.to(carton, { autoAlpha: 0, duration: 0.05 }, reach(2) + 0.9);
      line.to(carton, { autoAlpha: 1, duration: 0.05 }, reach(5));
      hop(out, 0, reach(5) + 0.1);
      line.set({}, {}, END);
    }, root);
    return () => {
      all.revert();
      scroll.stop();
      lenis.current = null;
    };
  }, [root, range, hour, turn, onReach]);

  const y = (at: number) => {
    const { start, end } = span.current;
    return start + (at / END) * (end - start);
  };
  return {
    slide: (share: number) => lenis.current?.scrollTo(y(share * END), { immediate: true }),
    /** Drives to a place, or once more from the one before it. */
    goTo(i: number, again = false) {
      if (again) lenis.current?.scrollTo(y(reach(i) - DRIVE), { immediate: true });
      const far = again ? DRIVE : Math.abs(y(middle(i)) - scrollY) / (y(1) - y(0));
      lenis.current?.scrollTo(y(middle(i)), {
        duration: Math.min(9, 1.5 + far * 1.6),
        easing: (p) => p * p * (3 - 2 * p),
      });
    },
  };
}

/** The clock runs evenly from one stop to the next. */
function timeAt(at: number) {
  const i = TIMES.findLastIndex((_, i) => at >= middle(i));
  const [a, b] = [TIMES[i] ?? 0, TIMES[i + 1]];
  if (b === undefined) return a;
  return Math.round(a + ((b - a) * (at - middle(i))) / (middle(i + 1) - middle(i)));
}
