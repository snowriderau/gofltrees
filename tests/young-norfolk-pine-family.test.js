import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import * as THREE from 'three';

import { buildNorfolkPineTree } from '../src/families/young-norfolk-pine-tree.js';
import { SIGNATURE_PRESETS, cloneRecipe, normaliseRecipe } from '../src/signature-tree-recipes.js';

function build(mutate = () => {}) {
  const recipe = cloneRecipe(SIGNATURE_PRESETS['young-norfolk-pine-upright']);
  mutate(recipe);
  return buildNorfolkPineTree(normaliseRecipe(recipe));
}

function buildMature(mutate = () => {}) {
  const recipe = cloneRecipe(SIGNATURE_PRESETS['norfolk-pine-mature-open-tiers']);
  mutate(recipe);
  return buildNorfolkPineTree(normaliseRecipe(recipe));
}

function bytes(geometry) {
  const attribute = geometry.getAttribute('position');
  return Buffer.from(attribute.array.buffer, attribute.array.byteOffset, attribute.array.byteLength);
}

function geometryHash(geometry) {
  return createHash('sha256').update(bytes(geometry)).digest('hex');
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
  assert.equal(first.group.userData.builder, 'dedicated-norfolk-pine-family-v2');
  for (let index = 0; index < 2; index += 1) {
    assert.deepEqual(bytes(first.group.children[index].geometry), bytes(second.group.children[index].geometry));
  }
  assert.notDeepEqual(bytes(first.group.children[0].geometry), bytes(adjacent.group.children[0].geometry));
  assert.equal(geometryHash(first.group.children[0].geometry), '83a45c32c584b068d8e48dc8965df46e886fea3e223c81012ae00dd48c768b35');
  assert.equal(geometryHash(first.group.children[1].geometry), '031842cad08aff2c5bade49ce11aa8c4a1d485fbb9bae118810342a151df5209');
  dispose(first);
  dispose(second);
  dispose(adjacent);
});

test('Mature Norfolk Pine is a configuration of the same family with visible age mechanics', () => {
  const result = buildMature();
  const stats = result.structureStats;
  const branches = result.whorlEvents.flatMap((event) => event.branches);
  const retained = branches.filter((branch) => branch.retained);
  const missing = branches.filter((branch) => branch.retained === false);
  assert.equal(result.group.userData.family, 'norfolk-pine');
  assert.equal(stats.groundStemCount, 1);
  assert.equal(stats.persistentLeader, true);
  assert.equal(stats.whorlCount, 16);
  assert.ok(missing.length >= 15, 'mature configuration must lose individual branch sectors');
  assert.ok(stats.totalPrimaryBranches < 80);
  assert.equal(
    stats.secondaryBranchPaths,
    stats.totalPrimaryBranches * result.recipe.branches.interiorSprays,
  );
  assert.ok(stats.generatedWidthToHeight >= 0.54 && stats.generatedWidthToHeight <= 0.68);
  assert.ok(stats.leaderApexDeviationRatio >= 0.012 && stats.leaderApexDeviationRatio <= 0.03);
  assert.ok(retained.every((branch) => {
    const slope = (branch.endpoint[1] - branch.attachment[1]) / branch.horizontalReachM;
    return slope >= -0.14 && slope <= 0.18;
  }), 'mature primaries must remain horizontal-to-gently-recovered');
  assert.equal(result.drawCalls, 2);
  assert.ok(result.foliageStats.retainedTerminalPaths > stats.totalPrimaryBranches);
  dispose(result);
});

test('legacy young architecture names resolve to the same Norfolk backend', () => {
  const recipe = cloneRecipe(SIGNATURE_PRESETS['young-norfolk-pine-upright']);
  recipe.architecture = 'young-norfolk-pine-whorled';
  const safe = normaliseRecipe(recipe);
  assert.equal(safe.architecture, 'norfolk-pine-whorled');
  const result = buildNorfolkPineTree(recipe);
  assert.equal(result.group.userData.builder, 'dedicated-norfolk-pine-family-v2');
  dispose(result);
});

test('branch retention and secondary rails change separate mature mechanics', () => {
  const open = buildMature((recipe) => { recipe.branches.branchRetention = 0.5; });
  const retained = buildMature((recipe) => { recipe.branches.branchRetention = 1; });
  const noRails = buildMature((recipe) => { recipe.branches.interiorSprays = 0; });
  const twoRails = buildMature((recipe) => { recipe.branches.interiorSprays = 2; });
  assert.ok(retained.structureStats.totalPrimaryBranches > open.structureStats.totalPrimaryBranches);
  assert.equal(noRails.structureStats.secondaryBranchPaths, 0);
  assert.deepEqual(noRails.whorlEvents, twoRails.whorlEvents);
  assert.deepEqual(
    noRails.foliageAnchors.filter((anchor) => !anchor.secondary)
      .map((anchor) => [anchor.point.toArray(), anchor.supportEnd.toArray()]),
    twoRails.foliageAnchors.filter((anchor) => !anchor.secondary)
      .map((anchor) => [anchor.point.toArray(), anchor.supportEnd.toArray()]),
  );
  assert.equal(retained.drawCalls, 2);
  dispose(open);
  dispose(retained);
  dispose(noRails);
  dispose(twoRails);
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
  assert.deepEqual(bytes(sparse.group.children[0].geometry), bytes(dense.group.children[0].geometry));
  assert.equal(sparse.drawCalls, 2);
  assert.equal(dense.drawCalls, 2);
  dispose(sparse);
  dispose(dense);
});
