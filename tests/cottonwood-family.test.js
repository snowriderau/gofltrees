import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

import { buildCottonwoodTree } from '../src/families/cottonwood-tree.js';
import { SIGNATURE_PRESETS, cloneRecipe, normaliseRecipe } from '../src/signature-tree-recipes.js';

function recipe(seed = 12157) {
  const result = normaliseRecipe(cloneRecipe(SIGNATURE_PRESETS['plains-cottonwood-mature-open']));
  result.seed = seed;
  return result;
}

function signature(build) {
  const result = [];
  build.group.traverse((object) => {
    const positions = object.geometry?.getAttribute('position');
    if (!positions) return;
    for (let index = 0; index < positions.count; index += Math.max(1, Math.floor(positions.count / 97))) {
      result.push(positions.getX(index), positions.getY(index), positions.getZ(index));
    }
  });
  return result;
}

function dispose(build) {
  build.group.traverse((object) => {
    object.geometry?.dispose();
    object.material?.dispose();
  });
}

test('cottonwood builder is deterministic, seed-variable, and two draw calls', () => {
  const first = buildCottonwoodTree(recipe());
  const again = buildCottonwoodTree(recipe());
  const adjacent = buildCottonwoodTree(recipe(12158));
  assert.equal(first.drawCalls, 2);
  assert.equal(first.group.children.length, 2);
  assert.deepEqual(signature(first), signature(again));
  assert.notDeepEqual(signature(first), signature(adjacent));
  assert.ok(first.foliageAnchors.length >= 70);
  dispose(first); dispose(again); dispose(adjacent);
});

test('cottonwood has a broad non-pole envelope and responds to reach', () => {
  const baseline = buildCottonwoodTree(recipe());
  const compactRecipe = recipe();
  compactRecipe.branches.reach = 0.66;
  const compact = buildCottonwoodTree(compactRecipe);
  const baselineSize = new THREE.Box3().setFromObject(baseline.group).getSize(new THREE.Vector3());
  const compactSize = new THREE.Box3().setFromObject(compact.group).getSize(new THREE.Vector3());
  assert.ok(baselineSize.x > baselineSize.y * 0.65, `expected broad crown, got ${baselineSize.x}/${baselineSize.y}`);
  assert.ok(baselineSize.z > baselineSize.y * 0.45, `expected real side depth, got ${baselineSize.z}/${baselineSize.y}`);
  assert.ok(compactSize.x < baselineSize.x * 0.93, 'branch reach must materially alter the silhouette');
  dispose(baseline); dispose(compact);
});

test('coverage retains terminal paths and adds sprays without scaling leaf primitives', () => {
  const sparseRecipe = recipe();
  sparseRecipe.crown.coverageScale = 0.6;
  const denseRecipe = recipe();
  denseRecipe.crown.coverageScale = 1.6;
  const sparse = buildCottonwoodTree(sparseRecipe);
  const dense = buildCottonwoodTree(denseRecipe);
  assert.ok(dense.foliageStats.retainedTerminalPaths > sparse.foliageStats.retainedTerminalPaths);
  assert.ok(dense.foliageStats.sprayCount > sparse.foliageStats.sprayCount * 2);
  assert.deepEqual(dense.foliageStats.leafPrimitiveLengthM, sparse.foliageStats.leafPrimitiveLengthM);
  assert.equal(dense.foliageStats.spraySizeControl, 'crown.clusterScaleM');
  dispose(sparse); dispose(dense);
});
