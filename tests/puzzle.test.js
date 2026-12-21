import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aligned, initialPose, step, previewPose } from '../src/puzzle.js';

test('practice matches quantized wrapping, clamping and the seam tolerances', () => {
  assert.equal(aligned(initialPose), false);
  assert.equal(step({ ...initialPose, x: 24 }, 'right').x, 24);
  assert.equal(step({ ...initialPose, angle: 355 }, 'cw').angle, 0);
  assert.equal(aligned({ x: -1, y: 1, angle: 357 }), true);
  assert.equal(aligned({ x: -1, y: 1, angle: 356 }), false);
});


test('draft preview keeps the partner axis from the latest accepted room', () => {
  const room = { x: 3, y: 2, angle: 45 };
  const draft = { x: 1, y: 0, angle: 30 };
  assert.deepEqual(previewPose(room, draft, 0), { x: 1, y: 0, angle: 45 });
  assert.deepEqual(previewPose(room, draft, 1), { x: 3, y: 2, angle: 30 });
});
