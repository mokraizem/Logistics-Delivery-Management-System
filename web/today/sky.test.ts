import assert from 'node:assert/strict';
import test from 'node:test';
import { skyAt } from './sky.ts';

test('the sun is highest at noon, red when it sets, and then the moon comes up', () => {
  const [morning, noon, setting, night] = [skyAt(450), skyAt(720), skyAt(1055), skyAt(1200)];
  assert.ok(noon.height > 0.98 && noon.red === 0 && noon.dark === 0 && noon.sun);
  assert.ok(morning.height < noon.height && morning.height > 0);
  assert.ok(setting.red > 0.9 && setting.height < 0.1 && setting.sun);
  assert.ok(!night.sun && night.dark === 1 && night.height > 0.85 && night.red === 0);
});
