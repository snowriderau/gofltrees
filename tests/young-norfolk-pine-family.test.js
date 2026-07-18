import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

import { buildYoungNorfolkPineTree } from '../src/families/young-norfolk-pine-tree.js';
import { SIGNATURE_PRESETS, cloneRecipe, normaliseRecipe } from '../src/signature-tree-recipes.js';

function build(mutate = () => {}) {
  const recipe = cloneRecipe(SIGNATURE_PRESETS['young-norfolk-pine-upright']);
  mutate(recipe);
  return buildYoungNorfolkPineTree(normaliseRecipe(recipe));
}

function bytes(geometry) {
  const attribute = geometry.getAttribute('position');
  return Buffer.from(attribute.array.buffer, attribute.array.byteOffset, attribute.array.byteLength);
}

function dispose(result) {
  result.group.traverse((object) => {
    object.geometry?.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.filter(Boolean).forEach((material) => material.dispose());
  });
}

test('Young Norfolk Pine is a deterministic dedicated two-draw family', () => {
  const first = build();
  const second = build();
  const adjacent = build((recipe) => { recipe.seed += 1; });
  assert.equal(first.drawCalls, 2);
  assert.equal(first.group.children.length, 2);
  assert.equal(first.group.userData.builder, 'dedicated-young-norfolk-pine-v1');
  for (let index = 0; index < 2; index += 1) {
    assert.deepEqual(bytes(first.group.children[index].geometry), bytes(second.group.children[index].geometry));
  }
  assert.notDeepEqual(bytes(first.group.children[0].geometry), bytes(adjacent.group.children[0].geometry));
  dispose(first);
  dispose(second);
  dispose(adjacent);
});

test('Young Norfolk Pine preserves the measured signature architecture', () => {
  const result = build();
  const stats = result.structureStats;
  assert.equal(stats.groundStemCount, 1);
  assert.equal(stats.persistentLeader, true);
  assert.equal(stats.whorlCount, 14);
  assert.equal(stats.branchesPerWhorl, 5);
  assert.equal(stats.totalPrimaryBranches, 70);
  assert.ok(stats.firstWhorlHeightRatio >= 0.18 && stats.firstWhorlHeightRatio <= 0.24);
  assert.ok(stats.leaderApexDeviationRatio < 0.015);
  assert.ok(stats.generatedWidthToHeight >= 0.635 && stats.generatedWidthToHeight <= 0.715);
  assert.ok(stats.generatedDepthToHeight > 0.3);
  assert.equal(result.whorlEvents.length, 14);
  for (const event of result.whorlEvents) {
    assert.equal(event.branches.length, 5);
    for (const branch of event.branches) {
      assert.ok(branch.endpoint[1] > branch.attachment[1], `whorl ${event.index} branch must rise`);
    }
  }
  assert.equal(result.foliageStats.retainedTerminalPaths, 70);
  assert.ok(result.foliageStats.sprayCount > 1000);
  assert.ok(result.triangles < 160_000);
  dispose(result);
});

test('coverage changes supported shoot occupancy without changing authored shoot size', () => {
  const sparse = build((recipe) => { recipe.crown.coverageScale = 0.5; });
  const dense = build((recipe) => { recipe.crown.coverageScale = 1.5; });
  assert.ok(dense.foliageStats.sprayCount > sparse.foliageStats.sprayCount * 1.6);
  assert.equal(sparse.recipe.leaves.size, dense.recipe.leaves.size);
  assert.equal(sparse.drawCalls, 2);
  assert.equal(dense.drawCalls, 2);
  dispose(sparse);
  dispose(dense);
});
