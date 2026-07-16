import assert from 'node:assert/strict';
import test from 'node:test';

import * as THREE from 'three';

import {
  buildOakTree,
  loadedOakPathTo,
  supportsOakRecipe,
} from '../src/families/oak-tree.js';
import { SIGNATURE_PRESETS } from '../src/signature-tree-recipes.js';

const IDS = [
  'diablo-h18-mature-valley-oak',
  'english-oak-mature-open-course',
  'tpc-sawgrass-17-tree-island-live-oak',
];

function dispose(build) {
  build.group.traverse((object) => {
    object.geometry?.dispose();
    object.material?.dispose();
  });
}

function positionFingerprint(build) {
  return build.group.children.map((mesh) => {
    const values = mesh.geometry.getAttribute('position').array;
    let hash = 2166136261;
    for (let index = 0; index < values.length; index += 37) {
      const quantized = Math.round(values[index] * 10000);
      hash ^= quantized;
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash;
  });
}

test('dedicated oak family builds three distinct two-draw-call assets', () => {
  for (const id of IDS) {
    const recipe = structuredClone(SIGNATURE_PRESETS[id]);
    assert.equal(supportsOakRecipe(recipe), true);
    const build = buildOakTree(recipe);
    assert.equal(build.drawCalls, 2);
    assert.equal(build.group.children.length, 2);
    assert.ok(build.triangles > 30000 && build.triangles < 100000);
    assert.ok(build.foliageAnchors.length > 250);
    assert.equal(build.group.userData.builder, 'dedicated-oak-family-v1');
    assert.ok(build.activeControls.includes('branches.weightSag'));

    const size = new THREE.Box3().setFromObject(build.group).getSize(new THREE.Vector3());
    assert.ok(size.x > recipe.crown.widthM * 0.72, `${id} front spread`);
    assert.ok(size.z > recipe.crown.depthM * 0.72, `${id} side spread`);
    assert.ok(size.y > recipe.heightM * 0.88, `${id} height`);
    dispose(build);
  }
});

test('oak family seeds are exact, adjacent seeds vary, and branch sub-seeds are stable', () => {
  const recipe = structuredClone(SIGNATURE_PRESETS['english-oak-mature-open-course']);
  const first = buildOakTree(recipe);
  const repeat = buildOakTree(structuredClone(recipe));
  const adjacent = buildOakTree({ ...structuredClone(recipe), seed: recipe.seed + 1 });
  assert.deepEqual(positionFingerprint(first), positionFingerprint(repeat));
  assert.notDeepEqual(positionFingerprint(first), positionFingerprint(adjacent));

  // Geometry before the additional primary is byte-identical because every
  // structural event has a hierarchical sub-seed rather than consuming one
  // shared random stream.
  const expandedRecipe = structuredClone(recipe);
  expandedRecipe.branches.primaryPerTrunk += 1;
  const expanded = buildOakTree(expandedRecipe);
  const originalWood = first.group.children[0].geometry.getAttribute('position').array;
  const expandedWood = expanded.group.children[0].geometry.getAttribute('position').array;
  const prefixLength = Math.min(originalWood.length, 1200);
  assert.deepEqual(
    Array.from(originalWood.slice(0, prefixLength)),
    Array.from(expandedWood.slice(0, prefixLength)),
  );
  dispose(first);
  dispose(repeat);
  dispose(adjacent);
  dispose(expanded);
});

test('coverageScale changes occupied bearer paths without inflating leaf size', () => {
  const sparseRecipe = structuredClone(SIGNATURE_PRESETS['tpc-sawgrass-17-tree-island-live-oak']);
  sparseRecipe.crown.coverageScale = 0.5;
  const fullRecipe = structuredClone(sparseRecipe);
  fullRecipe.crown.coverageScale = 1.8;
  const sparse = buildOakTree(sparseRecipe);
  const full = buildOakTree(fullRecipe);
  assert.ok(full.foliageAnchors.length > sparse.foliageAnchors.length * 1.35);
  // Leaf quad size derives from clusterScaleM, not coverageScale.
  const sparsePosition = sparse.group.children[1].geometry.getAttribute('position');
  const fullPosition = full.group.children[1].geometry.getAttribute('position');
  const firstEdge = (attribute) => new THREE.Vector3().fromBufferAttribute(attribute, 0)
    .distanceTo(new THREE.Vector3().fromBufferAttribute(attribute, 1));
  assert.ok(Math.abs(firstEdge(sparsePosition) - firstEdge(fullPosition)) < 0.00001);
  dispose(sparse);
  dispose(full);
});

test('loaded oak paths form one smooth shoulder, loaded span and recovered tip', () => {
  const start = new THREE.Vector3(0, 6, 0);
  const target = new THREE.Vector3(10, 8, 0);
  const curve = loadedOakPathTo(start, target, {
    rise: 0.24,
    sag: 0.2,
    recovery: 0.22,
    torsion: 0.12,
  });
  const lineY = (t) => THREE.MathUtils.lerp(start.y, target.y, t);
  assert.ok(curve.getPoint(0.2).y > lineY(0.2) + 0.15, 'inner shoulder rises above load line');
  assert.ok(curve.getPoint(0.7).y < lineY(0.7) - 0.18, 'outer midspan carries visible load');
  assert.ok(curve.getTangent(0.98).y > 0.35, 'terminal tangent recovers upward');

  let maximumTangentStep = 0;
  for (let index = 1; index <= 100; index += 1) {
    maximumTangentStep = Math.max(
      maximumTangentStep,
      curve.getTangent((index - 1) / 100).angleTo(curve.getTangent(index / 100)),
    );
  }
  assert.ok(maximumTangentStep < 0.04, `continuous load curve, max tangent step ${maximumTangentStep}`);
});

test('every live oak terminal receives a guaranteed branch-bound foliage spray', () => {
  for (const id of IDS) {
    const build = buildOakTree(structuredClone(SIGNATURE_PRESETS[id]));
    assert.ok(build.liveTerminals.length > 50, `${id} records terminal hierarchy`);
    assert.equal(
      build.foliageStats.coveredTerminalPaths,
      build.liveTerminals.length,
      `${id} covers every live terminal path`,
    );
    assert.ok(
      build.foliageStats.guaranteedTerminalSprays >= build.liveTerminals.length,
      `${id} reserves at least one foliage spray per live terminal`,
    );
    assert.equal(
      build.liveTerminals.every((terminal) => (
        terminal.terminal === true && build.foliageAnchors.includes(terminal)
      )),
      true,
      `${id} terminal spray anchors remain on their bearer paths`,
    );
    assert.equal(build.drawCalls, 2);
    dispose(build);
  }
});
