import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

import { buildAustralianBroadleafTree } from '../src/families/australian-broadleaf-tree.js';
import { SIGNATURE_PRESETS, cloneRecipe, normaliseRecipe } from '../src/signature-tree-recipes.js';

const IDS = ['smooth-barked-apple-open-grown', 'moreton-bay-fig-mature-course'];

function recipe(id, seed) {
  const result = normaliseRecipe(cloneRecipe(SIGNATURE_PRESETS[id]));
  if (seed) result.seed = seed;
  return result;
}

function signature(build) {
  const values = [];
  build.group.traverse((object) => {
    const position = object.geometry?.getAttribute('position');
    if (!position) return;
    const stride = Math.max(1, Math.floor(position.count / 113));
    for (let index = 0; index < position.count; index += stride) {
      values.push(position.getX(index), position.getY(index), position.getZ(index));
    }
  });
  return values;
}

function dispose(build) {
  build.group.traverse((object) => {
    object.geometry?.dispose();
    object.material?.dispose();
  });
}

for (const id of IDS) {
  test(`${id} is deterministic, seed-variable, and exactly two draw calls`, () => {
    const first = buildAustralianBroadleafTree(recipe(id));
    const again = buildAustralianBroadleafTree(recipe(id));
    const adjacent = buildAustralianBroadleafTree(recipe(id, recipe(id).seed + 1));
    assert.equal(first.drawCalls, 2);
    assert.equal(first.group.children.length, 2);
    assert.deepEqual(signature(first), signature(again));
    assert.notDeepEqual(signature(first), signature(adjacent));
    assert.ok(first.foliageAnchors.length > 80);
    dispose(first); dispose(again); dispose(adjacent);
  });
}

test('Apple is broad and Fig is broad, deep, buttressed, and structurally distinct', () => {
  const apple = buildAustralianBroadleafTree(recipe(IDS[0]));
  const fig = buildAustralianBroadleafTree(recipe(IDS[1]));
  const appleSize = new THREE.Box3().setFromObject(apple.group).getSize(new THREE.Vector3());
  const figSize = new THREE.Box3().setFromObject(fig.group).getSize(new THREE.Vector3());
  assert.ok(appleSize.x > appleSize.y * 1.15);
  assert.ok(figSize.x > figSize.y * 1.2);
  assert.ok(figSize.z > figSize.y);
  assert.equal(apple.group.userData.form, 'smooth-barked-apple');
  assert.equal(fig.group.userData.form, 'moreton-bay-fig');
  assert.ok(fig.triangles > apple.triangles * 1.2, 'Fig root plate and cohesive crown should be materially richer');
  assert.ok(apple.foliageStats.retainedTerminalPaths >= 450, 'Apple should retain a broad secondary/terminal support graph');
  dispose(apple); dispose(fig);
});

for (const id of IDS) {
  test(`${id} coverage changes retention and path occupancy, never leaf size`, () => {
    const sparseRecipe = recipe(id); sparseRecipe.crown.coverageScale = 0.6;
    const denseRecipe = recipe(id); denseRecipe.crown.coverageScale = 1.6;
    const sparse = buildAustralianBroadleafTree(sparseRecipe);
    const dense = buildAustralianBroadleafTree(denseRecipe);
    assert.ok(dense.foliageStats.retainedTerminalPaths > sparse.foliageStats.retainedTerminalPaths);
    assert.ok(dense.foliageStats.sprayCount > sparse.foliageStats.sprayCount * 2);
    assert.deepEqual(dense.foliageStats.leafPrimitiveLengthM, sparse.foliageStats.leafPrimitiveLengthM);
    assert.equal(dense.foliageStats.spraySizeControl, 'crown.clusterScaleM');
    dispose(sparse); dispose(dense);
  });
}
