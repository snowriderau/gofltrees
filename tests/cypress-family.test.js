import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

import { buildCypressTree } from '../src/families/cypress-tree.js';
import { SIGNATURE_PRESETS, cloneRecipe, normaliseRecipe } from '../src/signature-tree-recipes.js';

function build(mutate = () => {}) {
  const recipe = cloneRecipe(SIGNATURE_PRESETS['monterey-cypress-coastal-flagged']);
  mutate(recipe);
  return buildCypressTree(normaliseRecipe(recipe));
}

function bytes(attribute) {
  return Buffer.from(attribute.array.buffer, attribute.array.byteOffset, attribute.array.byteLength);
}

function dispose(result) {
  for (const child of result.group.children) {
    child.geometry.dispose();
    child.material.dispose();
  }
}

test('Monterey Cypress is deterministic, indexed, and exactly two draw calls', () => {
  const first = build();
  const second = build();
  assert.equal(first.drawCalls, 2);
  assert.equal(first.group.children.length, 2);
  assert.ok(first.triangles > 20_000 && first.triangles < 220_000);
  assert.ok(first.foliageAnchors.length > 100);
  for (let index = 0; index < 2; index += 1) {
    assert.deepEqual(
      bytes(first.group.children[index].geometry.getAttribute('position')),
      bytes(second.group.children[index].geometry.getAttribute('position')),
    );
  }
  assert.ok(first.group.children[0].geometry.getAttribute('color'));
  assert.ok(first.group.children[1].geometry.getAttribute('color'));
  assert.equal(first.group.children[1].material.side, THREE.DoubleSide);
  dispose(first);
  dispose(second);
});

test('adjacent seeds and wind strength alter the structural graph', () => {
  const baseline = build();
  const adjacent = build((recipe) => { recipe.seed += 1; });
  const sheltered = build((recipe) => { recipe.environment.windStrength = 0.08; });
  const exposed = build((recipe) => { recipe.environment.windStrength = 1; });
  const baselineWood = bytes(baseline.group.children[0].geometry.getAttribute('position'));
  assert.notDeepEqual(baselineWood, bytes(adjacent.group.children[0].geometry.getAttribute('position')));
  assert.notDeepEqual(
    bytes(sheltered.group.children[0].geometry.getAttribute('position')),
    bytes(exposed.group.children[0].geometry.getAttribute('position')),
  );
  const shelteredBox = new THREE.Box3().setFromObject(sheltered.group);
  const exposedBox = new THREE.Box3().setFromObject(exposed.group);
  assert.ok(exposedBox.max.x > shelteredBox.max.x + 0.4);
  for (const result of [baseline, adjacent, sheltered, exposed]) dispose(result);
});

test('coverageScale changes branch-path occupancy rather than frond size', () => {
  const sparse = build((recipe) => { recipe.crown.coverageScale = 0.35; });
  const full = build((recipe) => { recipe.crown.coverageScale = 2.5; });
  const sparseFoliage = sparse.group.children[1].geometry;
  const fullFoliage = full.group.children[1].geometry;
  assert.ok(fullFoliage.index.count > sparseFoliage.index.count * 1.5);
  const averageFrondLength = (geometry) => {
    const positions = geometry.getAttribute('position');
    const count = Math.min(500, Math.floor(positions.count / 6));
    let total = 0;
    for (let index = 0; index < count; index += 1) {
      const base = new THREE.Vector3().fromBufferAttribute(positions, index * 6);
      const tip = new THREE.Vector3().fromBufferAttribute(positions, index * 6 + 5);
      total += base.distanceTo(tip);
    }
    return total / count;
  };
  assert.ok(Math.abs(averageFrondLength(sparseFoliage) - averageFrondLength(fullFoliage)) < 0.02);
  dispose(sparse);
  dispose(full);
});

test('declared Cypress controls are live and unsupported recursive controls stay disabled', () => {
  const baseline = build();
  const continued = build((recipe) => { recipe.branches.continuationBias = 0.82; });
  const deeper = build((recipe) => { recipe.crown.depthM *= 1.18; });
  const baselineWood = bytes(baseline.group.children[0].geometry.getAttribute('position'));
  assert.notDeepEqual(baselineWood, bytes(continued.group.children[0].geometry.getAttribute('position')));
  assert.notDeepEqual(baselineWood, bytes(deeper.group.children[0].geometry.getAttribute('position')));
  assert.ok(baseline.activeControls.includes('branches.continuationBias'));
  assert.ok(baseline.activeControls.includes('crown.depthM'));
  assert.ok(!baseline.activeControls.includes('branches.hierarchyDepth'));
  assert.ok(!baseline.activeControls.includes('branches.orderCount'));
  assert.ok(!baseline.activeControls.includes('branches.outwardBias'));
  assert.equal(baseline.foliageStats.mode, 'branch-supported-pad-retention');
  assert.match(baseline.foliageStats.supportSemantics, /generated twig rail/);
  for (const result of [baseline, continued, deeper]) dispose(result);
});
