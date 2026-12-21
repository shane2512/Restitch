import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aligned, initialPose, step } from '../src/puzzle.js';

test('practice matches quantized wrapping, clamping and the seam tolerances', () => {
  assert.equal(aligned(initialPose), false);
  assert.equal(step({ ...initialPose, x: 24 }, 'right').x, 24);
  assert.equal(step({ ...initialPose, angle: 355 }, 'cw').angle, 0);
  assert.equal(aligned({ x: -1, y: 1, angle: 357 }), true);
  assert.equal(aligned({ x: -1, y: 1, angle: 356 }), false);
});
