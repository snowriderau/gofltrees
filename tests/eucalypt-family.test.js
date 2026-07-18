import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

import { buildEucalyptTree } from '../src/families/eucalypt-tree.js';
import { SIGNATURE_PRESETS, cloneRecipe, normaliseRecipe } from '../src/signature-tree-recipes.js';

function build(id, mutate = () => {}) {
  const recipe = cloneRecipe(SIGNATURE_PRESETS[id]);
  mutate(recipe);
  return buildEucalyptTree(normaliseRecipe(recipe));
}

function bytes(attribute) {
  return Buffer.from(attribute.array.buffer, attribute.array.byteOffset, attribute.array.byteLength);
}

function dispose(buildResult) {
  for (const child of buildResult.group.children) {
    child.geometry.dispose();
    child.material.dispose();
  }
}

test('Eucalypt families build deterministic two-draw-call assets', () => {
  for (const id of ['river-red-gum-mature-fairway', 'spotted-gum-mature-course']) {
    const first = build(id);
    const second = build(id);
    assert.equal(first.drawCalls, 2);
    assert.equal(first.group.children.length, 2);
    assert.ok(first.triangles > 35_000 && first.triangles < 200_000);
    assert.ok(first.foliageAnchors.length > 150);
    for (let meshIndex = 0; meshIndex < 2; meshIndex += 1) {
      assert.deepEqual(
        bytes(first.group.children[meshIndex].geometry.getAttribute('position')),
        bytes(second.group.children[meshIndex].geometry.getAttribute('position')),
      );
    }
    dispose(first);
    dispose(second);
  }
});

test('Eucalypt bark is vertex-coloured and foliage uses explicit indexed leaves', () => {
  const result = build('spotted-gum-mature-course');
  const [wood, foliage] = result.group.children;
  assert.ok(wood.geometry.getAttribute('color'));
  assert.ok(foliage.geometry.getAttribute('color'));
  assert.ok(foliage.geometry.index.count > 30_000);
  assert.equal(foliage.material.side, THREE.DoubleSide);
  dispose(result);
});

test('hierarchical seeds vary the asset and droop changes curved wood', () => {
  const baseline = build('river-red-gum-mature-fairway');
  const adjacentSeed = build('river-red-gum-mature-fairway', (recipe) => { recipe.seed += 1; });
  const lowerDroop = build('river-red-gum-mature-fairway', (recipe) => {
    recipe.branches.droop = 0.02;
    recipe.branches.weightSag = 0.04;
  });
  const baseWood = bytes(baseline.group.children[0].geometry.getAttribute('position'));
  assert.notDeepEqual(baseWood, bytes(adjacentSeed.group.children[0].geometry.getAttribute('position')));
  assert.notDeepEqual(baseWood, bytes(lowerDroop.group.children[0].geometry.getAttribute('position')));
  dispose(baseline);
  dispose(adjacentSeed);
  dispose(lowerDroop);
});

test('coverageScale retains more branch-bound foliage sites without resizing leaves', () => {
  const sparse = build('spotted-gum-mature-course', (recipe) => { recipe.crown.coverageScale = 0.35; });
  const full = build('spotted-gum-mature-course', (recipe) => { recipe.crown.coverageScale = 2.5; });
  const sparseFoliage = sparse.group.children[1].geometry;
  const fullFoliage = full.group.children[1].geometry;
  assert.ok(fullFoliage.index.count > sparseFoliage.index.count * 1.35);
  // Authored leaf scale remains statistically unchanged; only retained sites
  // and therefore leaf count increase.
  const sparsePositions = sparseFoliage.getAttribute('position');
  const fullPositions = fullFoliage.getAttribute('position');
  const averageLeafSpan = (positions) => {
    const count = Math.min(1000, Math.floor(positions.count / 4));
    let total = 0;
    for (let index = 0; index < count; index += 1) {
      const a = new THREE.Vector3().fromBufferAttribute(positions, index * 4);
      const b = new THREE.Vector3().fromBufferAttribute(positions, index * 4 + 2);
      total += a.distanceTo(b);
    }
    return total / count;
  };
  assert.ok(Math.abs(averageLeafSpan(sparsePositions) - averageLeafSpan(fullPositions)) < 0.015);
  dispose(sparse);
  dispose(full);
});

test('Spotted Gum clearRatio is an active fork-height control', () => {
  const lowFork = build('spotted-gum-mature-course', (recipe) => {
    recipe.trunk.clearRatio = 0.18;
  });
  const highFork = build('spotted-gum-mature-course', (recipe) => {
    recipe.trunk.clearRatio = 0.44;
  });
  assert.ok(lowFork.activeControls.includes('trunk.clearRatio'));
  assert.ok(highFork.activeControls.includes('trunk.clearRatio'));
  assert.notDeepEqual(
    bytes(lowFork.group.children[0].geometry.getAttribute('position')),
    bytes(highFork.group.children[0].geometry.getAttribute('position')),
  );
  dispose(lowFork);
  dispose(highFork);
});

test('all gum drafts use one adaptive builder and only publish live controls', () => {
  const ids = [
    'river-red-gum-mature-fairway',
    'spotted-gum-mature-course',
    'blackbutt-open-grown-broad-draft',
    'blackbutt-thin-tall-draft',
    'spotted-gum-mature-signature-draft',
    'young-red-spotted-gum-signature-draft',
  ];
  for (const id of ids) {
    const result = build(id);
    assert.equal(result.group.userData.builder, 'eucalypt-adaptive-family-v2');
    assert.equal(result.group.userData.family, 'eucalypt');
    assert.equal(result.drawCalls, 2);
    assert.ok(!result.activeControls.includes('leaves.type'));
    assert.ok(!result.activeControls.includes('leaves.alphaTest'));
    assert.match(result.foliageStats.supportSemantics, /leaf base is attached/);
    dispose(result);
  }
});

test('leader persistence and bark stocking remain independent Eucalyptus controls', () => {
  const spreading = build('blackbutt-open-grown-broad-draft', (recipe) => {
    recipe.trunk.leaderPersistence = 0.2;
    recipe.bark.roughBarkHeight = 0.1;
  });
  const persistent = build('blackbutt-open-grown-broad-draft', (recipe) => {
    recipe.trunk.leaderPersistence = 0.95;
    recipe.bark.roughBarkHeight = 0.65;
  });
  const spreadingWood = spreading.group.children[0].geometry;
  const persistentWood = persistent.group.children[0].geometry;
  assert.notDeepEqual(bytes(spreadingWood.getAttribute('position')), bytes(persistentWood.getAttribute('position')));
  assert.notDeepEqual(bytes(spreadingWood.getAttribute('color')), bytes(persistentWood.getAttribute('color')));
  dispose(spreading);
  dispose(persistent);
});
