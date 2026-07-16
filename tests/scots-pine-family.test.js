import assert from 'node:assert/strict';
import test from 'node:test';

import * as THREE from 'three';

import { buildScotsPineTree, supportsScotsPineRecipe } from '../src/families/scots-pine-tree.js';
import { SIGNATURE_PRESETS } from '../src/signature-tree-recipes.js';

function recipe() {
  return structuredClone(SIGNATURE_PRESETS['scots-pine-mature-open-course']);
}

function dispose(build) {
  build.group.traverse((object) => {
    object.geometry?.dispose();
    object.material?.dispose();
  });
}

function fingerprint(build) {
  return build.group.children.map((mesh) => {
    const values = mesh.geometry.getAttribute('position').array;
    let hash = 2166136261;
    for (let index = 0; index < values.length; index += 31) {
      hash ^= Math.round(values[index] * 10000);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash;
  });
}

test('Scots Pine builds a two-call decayed-whorl tree with live, dead and missing outcomes', () => {
  const input = recipe();
  assert.equal(supportsScotsPineRecipe(input), true);
  const build = buildScotsPineTree(input);
  assert.equal(build.drawCalls, 2);
  assert.equal(build.group.children.length, 2);
  assert.ok(build.triangles > 8000 && build.triangles < 100000);
  assert.ok(build.terminalShoots.length > 12);
  assert.ok(build.scaffoldEvents.some((event) => event.live > 0));
  assert.ok(build.scaffoldEvents.some((event) => event.dead > 0));
  assert.ok(build.scaffoldEvents.some((event) => event.missing > 0));
  const size = new THREE.Box3().setFromObject(build.group).getSize(new THREE.Vector3());
  assert.ok(size.y > input.heightM * 0.92);
  assert.ok(size.x > input.crown.widthM * 0.6);
  assert.ok(size.z > input.crown.depthM * 0.55);
  dispose(build);
});

test('Scots Pine is exact for one seed and changes for an adjacent seed', () => {
  const input = recipe();
  const first = buildScotsPineTree(input);
  const repeat = buildScotsPineTree(recipe());
  const adjacentInput = recipe();
  adjacentInput.seed += 1;
  const adjacent = buildScotsPineTree(adjacentInput);
  assert.deepEqual(fingerprint(first), fingerprint(repeat));
  assert.notDeepEqual(fingerprint(first), fingerprint(adjacent));
  dispose(first);
  dispose(repeat);
  dispose(adjacent);
});

test('whorls alter the scaffold graph and coverage alters surviving terminal occupancy', () => {
  const lowWhorlRecipe = recipe();
  lowWhorlRecipe.branches.whorls = 4;
  const highWhorlRecipe = recipe();
  highWhorlRecipe.branches.whorls = 7;
  const lowWhorl = buildScotsPineTree(lowWhorlRecipe);
  const highWhorl = buildScotsPineTree(highWhorlRecipe);
  assert.notEqual(lowWhorl.scaffoldEvents.length, highWhorl.scaffoldEvents.length);
  assert.notDeepEqual(
    lowWhorl.scaffoldEvents.map((event) => [event.live, event.dead, event.missing]),
    highWhorl.scaffoldEvents.map((event) => [event.live, event.dead, event.missing]),
  );

  const sparseRecipe = recipe();
  sparseRecipe.crown.coverageScale = 0.5;
  const fullRecipe = recipe();
  fullRecipe.crown.coverageScale = 1.8;
  const sparse = buildScotsPineTree(sparseRecipe);
  const full = buildScotsPineTree(fullRecipe);
  assert.ok(full.terminalShoots.length > sparse.terminalShoots.length);
  assert.ok(full.group.children[1].geometry.getAttribute('position').count
    > sparse.group.children[1].geometry.getAttribute('position').count * 1.5);
  dispose(lowWhorl);
  dispose(highWhorl);
  dispose(sparse);
  dispose(full);
});

