import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drivers, NOW, orders } from './demo.ts';
import { bestFix, type Driver, firstFree, judge, needs, place, slotsFor, whereAt } from './plan.ts';

const driver = (id: string) => drivers.find((d) => d.id === id) as Driver;
const problem = (id: number, start: number, d: string) =>
  judge(orders, [{ id, start }], driver(d), NOW).problem?.is;

test('refuses plans that cannot work', () => {
  assert.equal(problem(48221, 9 * 60, 'd6'), 'past');
  assert.equal(problem(48221, 15 * 60 + 45, 'd1'), 'hours');
  assert.equal(problem(48221, 13 * 60 + 15, 'd6'), 'overlap');
  assert.equal(problem(48224, 15 * 60, 'd6'), 'heavy');
  assert.equal(problem(48205, 15 * 60, 'd6'), 'held');
  assert.equal(problem(48203, 15 * 60, 'd6'), 'started');
});

test('warns about short drives and missed windows but allows them', () => {
  const v = judge(orders, [{ id: 48221, start: 15 * 60 + 15 }], driver('d7'), NOW);
  assert.equal(v.problem, null);
  assert.deepEqual(v.warnings, [
    { is: 'window', customer: 'Mamzar Clinic', from: 12 * 60, to: 15 * 60 },
  ]);
  const tight = judge(orders, [{ id: 48225, start: 14 * 60 }], driver('d6'), NOW);
  assert.ok(tight.warnings.some((w) => w.is === 'drive' && w.free === 15));
});

test('warns when a move leaves too little time for the stop after it', () => {
  const v = judge(orders, [{ id: 48225, start: 12 * 60 + 15 }], driver('d6'), NOW);
  assert.ok(
    v.warnings.some((w) => w.is === 'drive' && w.from === 'Business Bay' && w.to === 'Al Mamzar'),
  );
});

test('a group keeps its spacing, and waiting orders queue with the drive between', () => {
  assert.deepEqual(slotsFor(orders, [48218, 48219], 48219, 14 * 60), [
    { id: 48218, start: 12 * 60 + 30 },
    { id: 48219, start: 14 * 60 },
  ]);
  const [first, second] = slotsFor(orders, [48221, 48226], 48226, 15 * 60);
  assert.deepEqual(first, { id: 48226, start: 15 * 60 });
  assert.ok(second && second.start > 15 * 60 + 30);
});

test('the first free slot is one the board accepts', () => {
  const start = firstFree(orders, 48221, driver('d6'), NOW);
  assert.ok(start !== null);
  assert.deepEqual(judge(orders, [{ id: 48221, start }], driver('d6'), NOW), {
    problem: null,
    warnings: [],
  });
  const after = place(orders, [{ id: 48221, start }], 'd6').find((o) => o.id === 48221);
  assert.equal(after?.stage, 'assigned');
});

test('follows a driver through the day', () => {
  const at = (time: number) => whereAt(orders, driver('d6'), time);
  assert.deepEqual(at(10 * 60), { kind: 'here', place: 'Al Quoz', until: 11 * 60 + 10 });
  const road = at(11 * 60 + 20);
  assert.ok(road.kind === 'driving' && road.to === 'Bur Dubai' && road.share > 0 && road.share < 1);
  const door = at(11 * 60 + 30);
  assert.ok(door.kind === 'here' && door.place === 'Bur Dubai' && door.order?.id === 48218);
  assert.deepEqual(at(19 * 60), { kind: 'here', place: 'Al Mamzar', until: null });
});

test('lists what needs a person, worst first', () => {
  const at = (now: number) => needs(orders, [], drivers, now).map((n) => `${n.id} ${n.why}`);
  const morning = at(NOW);
  assert.equal(morning[0], '48205 held');
  assert.deepEqual(morning.slice(1, 7), [
    '48221 nobody',
    '48226 nobody',
    '48222 nobody',
    '48223 nobody',
    '48224 nobody',
    '48225 nobody',
  ]);
  const old = orders.map((o) => (o.id === 48217 ? { ...o, start: null } : o));
  assert.ok(needs(old, [], drivers, NOW).some((n) => n.id === 48217 && n.why === 'no_time'));
  // By 13:30 the glass is overdue, and orders that nobody started have gone past their time.
  const later = at(13 * 60 + 30);
  assert.equal(later[0], '48203 late');
  assert.ok(later.includes('48216 late') && later.includes('48217 not_left'));
});

test('the suggested driver is the first who fits without a warning', () => {
  const best = bestFix(orders, 48221, drivers, NOW);
  assert.ok(best?.clean);
  assert.equal(judge(orders, [{ id: 48221, start: best.start }], best.driver, NOW).problem, null);
  for (const d of drivers) {
    const start = firstFree(orders, 48221, d, NOW);
    if (start === null || start >= best.start) continue;
    assert.ok(judge(orders, [{ id: 48221, start }], d, NOW).warnings.length);
  }
  assert.equal(bestFix(orders, 48221, [], NOW), null);
});
