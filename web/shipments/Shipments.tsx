import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { lazy, Suspense, useState } from 'react';
import { today } from '../../shared/api.ts';
import type { OrderDetails, SavedOrder } from '../../shared/orders.ts';
import { PLACES } from '../../shared/places.ts';
import type { Address, Live, Shipments as State } from '../../shared/shipments.ts';
import { api, problemOf, queries, shipmentsQuery } from '../api.ts';
import { Mark } from '../board/Slip.tsx';
import { useText } from '../lang.tsx';
import { type Note, Panel } from '../lists/Lists.tsx';
import { OrderPage } from '../orders/OrderPage.tsx';
import orderCss from '../orders/orders.module.css';
import { Street } from './Street.tsx';
import css from './shipments.module.css';

// The map is large and only needed while something is on the road.
const Track = lazy(() => import('./Track.tsx').then((m) => ({ default: m.Track })));

type Open =
  | { is: 'order'; id: number }
  | { is: 'new'; draft: Partial<OrderDetails>; n: number }
  | { is: 'address'; address: Partial<Address> }
  | null;

const sameDoor = (a: Pick<Address, 'town' | 'address'>, b: Pick<Address, 'town' | 'address'>) =>
  a.town === b.town && a.address.trim().toLowerCase() === b.address.trim().toLowerCase();

export function Shipments() {
  const { data, error } = useQuery(shipmentsQuery);
  const text = useText();
  if (data) return <Page data={data} />;
  return error && <p role="alert">{text.problem[problemOf(error)]}</p>;
}

function Page({ data }: { data: State }) {
  const text = useText();
  const t = text.shipments;
  const [open, setOpen] = useState<Open>(null);
  const [lit, setLit] = useState<number | null>(null);
  const [note, setNote] = useState<Note>(null);
  const { open: coming, past, addresses, news } = data;
  const liveOf = (o: SavedOrder) => data.live.find((l) => l.order === o.id);

  const act = useMutation({
    mutationFn: ({
      path,
      method = 'POST',
      body,
    }: {
      path: string;
      method?: string;
      body?: object;
    }) => api(path, method, body),
    onSettled: () => queries.invalidateQueries({ queryKey: ['orders'] }),
  });

  // Where something is going that has no name yet stands on the street as well.
  const unnamed = coming
    .filter((o, i) => {
      const first = coming.findIndex((x) => sameDoor(x, o)) === i;
      return first && !addresses.some((a) => sameDoor(a, o));
    })
    .map(({ town, address, phone }) => ({ id: '', name: '', town, address, phone }));
  const houses = [...addresses, ...unnamed];

  function request(a?: Partial<OrderDetails>) {
    const { town, address, phone } = a ?? {};
    setOpen((was) => ({
      is: 'new',
      n: was?.is === 'new' ? was.n + 1 : 0,
      draft: { town, address, phone, ...a },
    }));
  }
  const again = ({ town, address, phone, goods, kg, size, minutes, from, to }: SavedOrder) =>
    request({ town, address, phone, goods, kg, size, minutes, from, to });

  const day = new Intl.DateTimeFormat(text.locale, {
    ...{ weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' },
  });
  const when = new Intl.DateTimeFormat(text.locale, {
    ...{ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false },
    timeZone: 'Asia/Dubai',
  });
  const says = (o: SavedOrder, live?: Live) =>
    o.stage === 'moving'
      ? live
        ? t.arrives(live.left)
        : t.onRoad
      : o.stage === 'assigned' && o.start !== null
        ? t.planned(o.start)
        : o.stage === 'held'
          ? t.held
          : t.waiting;
  const newest = Math.max(0, ...news.map((n) => n.id));
  const tracked = coming.find((o) => o.id === lit && liveOf(o)) ?? coming.find(liveOf);
  const track = tracked && liveOf(tracked);

  return (
    <main className={`${orderCss.page} ${css.page}`}>
      <div className={css.main}>
        <Street
          houses={houses}
          orders={coming.map((order) => ({
            order,
            share: liveOf(order)?.share,
            house: houses.findIndex((h) => sameDoor(h, order)),
          }))}
          lit={lit}
          onLight={setLit}
          onOrder={(id) => setOpen({ is: 'order', id })}
          onHouse={(address) => setOpen({ is: 'address', address })}
          onRequest={(address) =>
            request(
              address && { town: address.town, address: address.address, phone: address.phone },
            )
          }
        >
          <header>
            <div>
              <h1>{t.title}</h1>
              <p>{t.help}</p>
            </div>
            <p role="status" data-problem={note?.problem || undefined}>
              {note?.text}
            </p>
            <button type="button" onClick={() => setOpen({ is: 'address', address: {} })}>
              {t.addAddress}
            </button>
            <button type="button" data-main onClick={() => request()}>
              {text.orders.request}
            </button>
          </header>
        </Street>
        <div className={css.under}>
          <div>
            <section>
              <h2>{t.open}</h2>
              {coming.length === 0 && <p>{t.noOpen}</p>}
              <ul className={css.coming}>
                {coming.map((o) => {
                  const live = liveOf(o);
                  return (
                    <li key={o.id} data-stage={o.stage} data-lit={lit === o.id || undefined}>
                      <button
                        type="button"
                        aria-label={`${text.orders.label(o.id)}: ${says(o, live)}`}
                        onClick={() => setOpen({ is: 'order', id: o.id })}
                        onMouseEnter={() => setLit(o.id)}
                        onMouseLeave={() => setLit(null)}
                      >
                        <b>{says(o, live)}</b>
                        <span>{t.window(day.format(new Date(o.day)), o.from, o.to)}</span>
                        <bdi>
                          {addresses.find((a) => sameDoor(a, o))?.name ??
                            text.join(text.place(o.town), o.address)}
                        </bdi>
                        <bdi>{o.goods}</bdi>
                        {o.hold && <em>{text.hold(o.hold)}</em>}
                        <small>
                          <Mark stage={o.stage} />
                          {text.join(text.stage[o.stage], text.orders.label(o.id))}
                        </small>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
            {tracked && track && (
              <Suspense>
                <Track key={tracked.id} live={track} town={tracked.town} />
              </Suspense>
            )}
            <section>
              <h2>
                {t.past}
                <Link to="/orders">{t.all}</Link>
              </h2>
              {past.length === 0 && <p>{t.noPast}</p>}
              <ul className={css.past}>
                {past.map((o) => (
                  <li key={o.id} data-stage={o.stage}>
                    <i>
                      <Mark stage={o.stage} />
                    </i>
                    <button
                      type="button"
                      onClick={() => setOpen({ is: 'order', id: o.id })}
                      onDoubleClick={() => again(o)}
                    >
                      <bdi>{o.goods}</bdi>
                    </button>
                    <span>
                      {day.format(new Date(o.day))} <bdi>{text.place(o.town)}</bdi>
                    </span>
                    <button type="button" data-again onClick={() => again(o)}>
                      {t.again}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <section className={css.news}>
            <h2>
              {t.news}
              {news.some((n) => n.fresh) && (
                <button
                  type="button"
                  onClick={() => act.mutate({ path: 'shipments/seen', body: { upTo: newest } })}
                >
                  {t.read}
                </button>
              )}
            </h2>
            {news.length === 0 && <p>{t.noNews}</p>}
            <ol>
              {news.map((n) => (
                <li key={n.id} data-fresh={n.fresh || undefined} data-stage={n.what}>
                  <button
                    type="button"
                    onMouseEnter={() => setLit(n.order)}
                    onMouseLeave={() => setLit(null)}
                    onClick={() => setOpen({ is: 'order', id: n.order })}
                  >
                    <i title={n.fresh ? t.unread : undefined} />
                    <b>{t.did[n.what]}</b>
                    <span>{t.to(text.place(n.town))}</span>
                    {n.note && (
                      <bdi>
                        {n.what === 'delivered'
                          ? text.orders.receivedBy(n.note)
                          : n.what === 'held'
                            ? text.hold(n.note)
                            : n.note}
                      </bdi>
                    )}
                    <small>{when.format(new Date(n.at))}</small>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
      {open?.is === 'order' && (
        <OrderPage key={open.id} id={String(open.id)} onOpen={() => setOpen(null)} />
      )}
      {open?.is === 'new' && (
        <OrderPage
          key={`new ${open.n}`}
          id="new"
          draft={{ day: today(), ...open.draft }}
          onOpen={(id) => setOpen(id ? { is: 'order', id: Number(id) } : null)}
        />
      )}
      {open?.is === 'address' && (
        <AddressPanel
          key={open.address.id || open.address.address}
          address={open.address}
          onClose={() => setOpen(null)}
          onDeliver={() => request({ ...open.address, name: undefined } as Partial<OrderDetails>)}
          onRemove={async () => {
            await act.mutateAsync({ path: `addresses/${open.address.id}`, method: 'DELETE' });
            const { id: _, ...body } = open.address;
            setOpen(null);
            setNote({ text: t.removed(body.name ?? '') });
          }}
          onSave={async (body) => {
            const { id } = open.address;
            await act.mutateAsync(
              id ? { path: `addresses/${id}`, method: 'PUT', body } : { path: 'addresses', body },
            );
            setOpen(null);
            setNote({ text: t.saved(body.name) });
          }}
        />
      )}
    </main>
  );
}

function AddressPanel({
  address: a,
  onSave,
  onRemove,
  onDeliver,
  onClose,
}: {
  address: Partial<Address>;
  onSave: (body: Omit<Address, 'id'>) => Promise<void>;
  onRemove: () => Promise<void>;
  onDeliver: () => void;
  onClose: () => void;
}) {
  const text = useText();
  const t = text.shipments;
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function run(go: () => Promise<void>) {
    setBusy(true);
    try {
      await go();
    } catch (e) {
      setProblem(text.problem[problemOf(e)]);
      setBusy(false);
    }
  }
  return (
    <Panel
      title={a.id ? t.editAddress : a.address ? t.save : t.addAddress}
      problem={problem}
      busy={busy}
      onClose={onClose}
      onSave={(form) =>
        run(() =>
          onSave({
            name: String(form.get('name')),
            phone: String(form.get('phone')),
            town: String(form.get('town')),
            address: String(form.get('address')),
          }),
        )
      }
    >
      {a.address && (
        <div className={css.choices}>
          <button type="button" data-main onClick={onDeliver}>
            {t.here}
          </button>
          {a.id && (
            <button type="button" disabled={busy} onClick={() => run(onRemove)}>
              {t.remove}
            </button>
          )}
        </div>
      )}
      <label>
        {t.called}
        <input name="name" dir="auto" required minLength={2} maxLength={80} defaultValue={a.name} />
      </label>
      <label>
        {text.orders.area}
        <select name="town" defaultValue={a.town ?? ''} required>
          <option value="" disabled />
          {Object.keys(PLACES).map((p) => (
            <option key={p} value={p}>
              {text.place(p)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {text.orders.address}
        <input
          name="address"
          dir="auto"
          required
          minLength={3}
          maxLength={200}
          defaultValue={a.address}
        />
      </label>
      <label>
        {text.orders.phone}
        <input
          name="phone"
          type="tel"
          dir="ltr"
          placeholder="+971 50 123 4567"
          pattern="\+971[\s\d\-]{8,16}"
          title="+971 50 123 4567"
          defaultValue={a.phone}
          required
        />
      </label>
    </Panel>
  );
}
