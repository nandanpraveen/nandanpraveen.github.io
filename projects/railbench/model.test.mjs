import assert from 'node:assert/strict';
import { end, floor, simulate, start } from './model.mjs';

for (const capacitance of [47, 100, 220]) {
  for (const placement of ['near', 'far']) {
    for (const wake of ['together', 'staggered']) {
      const options = { placement, capacitance, wake };
      const trace = simulate(options);
      assert.equal(trace.points[0].t, start);
      assert.equal(trace.points.at(-1).t, end);
      assert.equal(trace.points[0].load, 0.08);
      assert.equal(trace.points.at(-1).load, 0.08);
      assert.ok(trace.points.some(point => Math.abs(point.load - 0.48) < 1e-9));
      assert.ok(trace.points.every(point => Number.isFinite(point.rail)));
      assert.ok(Math.abs(trace.minimum.rail - simulate(options, 0.05).minimum.rail) < 0.0001);
    }
  }
}

const minimum = (placement, wake) => simulate({ placement, wake, capacitance: 100 }).minimum.rail;
assert.ok(minimum('far', 'together') < floor);
assert.ok(minimum('near', 'together') > floor);
assert.ok(minimum('far', 'staggered') > floor);
assert.ok(Math.abs(minimum('near', 'together') - minimum('far', 'together') - 0.092) < 0.0002);
console.log('RailBench model passed all 12 settings and the default comparison.');
