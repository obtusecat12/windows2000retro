// Run with node --import tsx scripts/palm_hinges.test.ts
import assert from 'node:assert/strict';
import { LeafHinge } from '../src/core/palmFittings';

for (const rate of [12, 30, 60, 144]) {
  for (const stiffness of [44, 52]) {
    const hinge = new LeafHinge();
    const step = (target: number) => {
      hinge.advance(1 / rate, target, stiffness);
      assert(hinge.angle >= 0 && hinge.angle <= 1.39);
      assert(Number.isFinite(hinge.speed));
    };
    let rebound = false;
    for (let i = 0; i < rate * 2; i++) {
      step(0);
      if (hinge.speed > 0) rebound = true;
    }
    assert(rebound);
    assert(hinge.angle < 0.001);
    for (let i = 0; i < rate * 2; i++) step(1);
    assert(hinge.angle > 1.389);
    for (let i = 0; i < rate; i++) step(i % 2);
    for (let i = 0; i < rate * 2; i++) step(0);
    assert(hinge.angle < 0.001);
  }
}
