import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drivers, NOW, orders } from './demo.ts';
import { type Driver, firstFree, judge, place, slotsFor } from './plan.ts';

const driver = (id: string) => drivers.find((d) => d.id === id) as Driver;
const problem = (id: number, start: number, d: string) =>
  judge(orders, [{ id, start }], driver(d), NOW).problem;

test('refuses plans that cannot work', () => {
  assert.match(problem(48221, 9 * 60, 'd6') ?? '', /already passed/);
  assert.match(problem(48221, 15 * 60 + 45, 'd1') ?? '', /works 07:00 to 16:00/);
  assert.match(problem(48221, 13 * 60 + 15, 'd6') ?? '', /another stop/);
  assert.match(problem(48224, 15 * 60, 'd6') ?? '', /200 kg overweight/);
  assert.match(problem(48205, 15 * 60, 'd6') ?? '', /on hold/);
  assert.match(problem(48203, 15 * 60, 'd6') ?? '', /on the road/);
});

test('warns about short drives and missed windows but allows them', () => {
  const v = judge(orders, [{ id: 48221, start: 15 * 60 + 15 }], driver('d7'), NOW);
  assert.equal(v.problem, null);
  assert.match(v.warnings.join(), /expects delivery 12:00 to 15:00/);
  const tight = judge(orders, [{ id: 48225, start: 14 * 60 }], driver('d6'), NOW);
  assert.match(tight.warnings.join(), /only 15 min free/);
});

test('warns when a move leaves too little time for the stop after it', () => {
  const v = judge(orders, [{ id: 48226, start: 12 * 60 + 15 }], driver('d6'), NOW);
  assert.match(v.warnings.join(), /from Selby to York/);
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
