import assert from 'node:assert/strict';
import test from 'node:test';

import { createForegroundMask, extractSilhouette, simplifyPolyline } from '../src/image-to-tree.js';

function image(width, height, fill = [255, 255, 255, 255]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let offset = 0; offset < data.length; offset += 4) data.set(fill, offset);
  return { data, width, height };
}

test('alpha cut-outs remain the source of truth', () => {
  const source = image(4, 4, [20, 120, 40, 0]);
  source.data[(1 * 4 + 2) * 4 + 3] = 255;
  const result = createForegroundMask(source);
  assert.equal(result.usedAlpha, true);
  assert.equal(result.mask[1 * 4 + 2], 255);
  assert.equal(result.mask[0], 0);
});

test('uniform backgrounds are removed by colour distance', () => {
  const source = image(6, 6);
  for (let y = 1; y < 5; y += 1) {
    for (let x = 2; x < 4; x += 1) source.data.set([20, 110, 35, 255], (y * 6 + x) * 4);
  }
  const result = createForegroundMask(source, { tolerance: 50, mode: 'background' });
  assert.ok(result.mask[3 * 6 + 2] > 240);
  assert.equal(result.mask[0], 0);
});

test('row envelope produces a bounded silhouette', () => {
  const mask = new Uint8ClampedArray(8 * 8);
  for (let y = 1; y <= 6; y += 1) for (let x = 2; x <= 5; x += 1) mask[y * 8 + x] = 255;
  const shape = extractSilhouette(mask, 8, 8, { rowStep: 1, simplify: 0.1 });
  assert.deepEqual(shape.bounds, { minX: 2, minY: 1, maxX: 5, maxY: 6, width: 4, height: 6 });
  assert.ok(shape.contour.length >= 4);
});

test('polyline simplification removes collinear points', () => {
  const points = [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }];
  assert.deepEqual(simplifyPolyline(points, 0.01), [points[0], points[2]]);
});

