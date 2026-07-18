import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { buildProceduralSignatureTree } from '../src/procedural-signature-tree.js';
import { SIGNATURE_PRESETS, cloneRecipe } from '../src/signature-tree-recipes.js';
import {
  TREE_EXPORT_PROFILES,
  deriveTreeExportRecipe,
  supportsTreeExportProfile,
  treeExportFileSuffix,
} from '../src/tree-export-profile.js';

const GUM_DRAFT_IDS = [
  'blackbutt-open-grown-broad-draft',
  'blackbutt-thin-tall-draft',
  'spotted-gum-mature-signature-draft',
  'young-red-spotted-gum-signature-draft',
];

function attributeBytes(attribute) {
  return Buffer.from(attribute.array.buffer, attribute.array.byteOffset, attribute.array.byteLength);
}

function dispose(build) {
  build.group.traverse((object) => {
    object.geometry?.dispose();
    if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
    else object.material?.dispose();
  });
}

test('Course LOD1 is an immutable Eucalyptus-only leaf transform', () => {
  const source = cloneRecipe(SIGNATURE_PRESETS[GUM_DRAFT_IDS[0]]);
  const before = structuredClone(source);
  const detailed = deriveTreeExportRecipe(source, TREE_EXPORT_PROFILES.DETAILED);
  const lod = deriveTreeExportRecipe(source, TREE_EXPORT_PROFILES.COURSE_LOD1);

  assert.deepEqual(source, before);
  assert.equal(lod.id, source.id);
  assert.equal(lod.seed, source.seed);
  assert.equal(lod.leaves.count, 9);
  assert.equal(lod.leaves.size, source.leaves.size * 1.5);
  assert.equal(lod.lod.profile, TREE_EXPORT_PROFILES.COURSE_LOD1);
  assert.match(lod.lod.strategy, /preserve-scaffold/);

  const { leaves: sourceLeaves, lod: ignoredSourceLod, ...sourceStructure } = detailed;
  const { leaves: lodLeaves, lod: ignoredLod, ...lodStructure } = lod;
  assert.deepEqual(lodStructure, sourceStructure);
  assert.deepEqual(
    { ...lodLeaves, count: sourceLeaves.count, size: sourceLeaves.size },
    sourceLeaves,
  );

  const pine = SIGNATURE_PRESETS['bonnie-doon-h4-twin-umbrella'];
  assert.equal(supportsTreeExportProfile(pine, TREE_EXPORT_PROFILES.COURSE_LOD1), false);
  assert.throws(
    () => deriveTreeExportRecipe(pine, TREE_EXPORT_PROFILES.COURSE_LOD1),
    /not available/,
  );
});

test('Course LOD1 halves gum geometry without altering generated wood or scaffold statistics', () => {
  for (const id of GUM_DRAFT_IDS) {
    const source = cloneRecipe(SIGNATURE_PRESETS[id]);
    const lodRecipe = deriveTreeExportRecipe(source, TREE_EXPORT_PROFILES.COURSE_LOD1);
    const detailed = buildProceduralSignatureTree(source);
    const lod = buildProceduralSignatureTree(lodRecipe);

    assert.equal(detailed.drawCalls, 2, `${id} detailed draw calls`);
    assert.equal(lod.drawCalls, 2, `${id} LOD1 draw calls`);
    assert.ok(lod.triangles <= detailed.triangles * 0.6, `${id} must remove at least 40%`);
    assert.ok(lod.triangles >= detailed.triangles * 0.45, `${id} should remain a LOD1, not a proxy`);
    assert.deepEqual(lod.primaryEvents, detailed.primaryEvents, `${id} primary scaffold events`);
    for (const key of [
      'groundStemCount', 'firstForkHeightM', 'firstForkHeightRatio', 'authoredCrownBaseM',
      'leaderPersistence', 'codominantLeaderCount', 'potentialPrimaryScaffolds',
      'retainedPrimaryScaffolds', 'lowerSurvivingLimbs',
    ]) {
      assert.equal(lod.structureStats[key], detailed.structureStats[key], `${id} ${key}`);
    }
    for (const key of ['generatedHeightM', 'generatedWidthM', 'generatedDepthM']) {
      const ratio = lod.structureStats[key] / detailed.structureStats[key];
      assert.ok(ratio >= 0.97 && ratio <= 1.03, `${id} ${key} envelope continuity`);
    }
    assert.deepEqual(
      attributeBytes(lod.group.children[0].geometry.getAttribute('position')),
      attributeBytes(detailed.group.children[0].geometry.getAttribute('position')),
      `${id} wood positions`,
    );
    assert.equal(lod.foliageStats.sprayCount, detailed.foliageStats.sprayCount);
    assert.match(lod.foliageStats.supportSemantics, /leaf base is attached/);

    dispose(detailed);
    dispose(lod);
  }
});

test('the studio exposes matching preview/export profiles and LOD1 filenames', () => {
  const html = readFileSync(new URL('../architecture.html', import.meta.url), 'utf8');
  const source = readFileSync(new URL('../src/architecture.js', import.meta.url), 'utf8');
  assert.match(html, /id="exportProfile"/);
  assert.match(html, /value="course-lod1"/);
  assert.match(source, /deriveTreeExportRecipe\(workingRecipe, profile\)/);
  assert.match(source, /sourceRecipeHash/);
  assert.equal(treeExportFileSuffix(TREE_EXPORT_PROFILES.COURSE_LOD1), '.lod1');
  assert.equal(treeExportFileSuffix(TREE_EXPORT_PROFILES.DETAILED), '');
});
