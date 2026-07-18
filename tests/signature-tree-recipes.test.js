import assert from 'node:assert/strict';
import test from 'node:test';

import {
  SIGNATURE_PRESETS,
  cloneRecipe,
  normaliseRecipe,
  recipeSummary,
} from '../src/signature-tree-recipes.js';
import { TREE_PRESET_CATALOG } from '../src/tree-catalog.js';
import { buildProceduralSignatureTree } from '../src/procedural-signature-tree.js';

test('Bonnie Doon presets remain separate editable values', () => {
  const h4 = cloneRecipe(SIGNATURE_PRESETS['bonnie-doon-h4-twin-umbrella']);
  h4.trunk.count = 6;
  assert.equal(SIGNATURE_PRESETS['bonnie-doon-h4-twin-umbrella'].trunk.count, 2);
});

test('normalisation keeps unsafe inputs inside the generator envelope', () => {
  const recipe = cloneRecipe(SIGNATURE_PRESETS['bonnie-doon-h12-triple-umbrella']);
  recipe.trunk.count = 99;
  recipe.trunk.clearRatio = -1;
  recipe.crown.clusters = 1000;
  const safe = normaliseRecipe(recipe);
  assert.equal(safe.trunk.count, 6);
  assert.equal(safe.trunk.clearRatio, 0.05);
  assert.equal(safe.crown.clusters, 800);
});

test('summary reports structural values rather than visual guesses', () => {
  const recipe = SIGNATURE_PRESETS['bonnie-doon-h12-triple-umbrella'];
  const summary = recipeSummary(recipe);
  assert.equal(summary.trunks, 3);
  assert.equal(summary.primaryBranches, 24);
  assert.equal(summary.crownBasePercent, 49);
});

test('current Bonnie Doon presets attach foliage to branch tips', () => {
  assert.equal(
    SIGNATURE_PRESETS['bonnie-doon-h4-twin-umbrella'].crown.distributionMode,
    'branch-tip-pads',
  );
  assert.equal(
    SIGNATURE_PRESETS['bonnie-doon-h12-triple-umbrella'].crown.distributionMode,
    'branch-tip-pads',
  );
});

test('Stone Pine presets use the whorl model without constraining other families', () => {
  const stonePines = Object.values(SIGNATURE_PRESETS).filter((recipe) => recipe.species === 'pinus-pinea');
  assert.equal(stonePines.length, 4);
  for (const recipe of stonePines) {
    assert.equal(recipe.species, 'pinus-pinea');
    assert.equal(recipe.architecture, 'stone-pine-whorled');
    assert.ok(recipe.branches.whorls >= 2);
    assert.equal(recipe.crown.includeLowerPads, false);
  }
});

test('Stone Pine presets support Node-based CLI geometry probes', () => {
  const stonePines = Object.values(SIGNATURE_PRESETS).filter((recipe) => recipe.species === 'pinus-pinea');
  for (const recipe of stonePines) {
    const build = buildProceduralSignatureTree(cloneRecipe(recipe));
    assert.equal(build.drawCalls, 2);
    assert.ok(build.triangles > 1_000);
    build.group.traverse((object) => {
      object.geometry?.dispose();
      if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
      else object.material?.dispose();
    });
  }
});

test('evidence-led broadleaf presets retain their implemented architecture families', () => {
  const expected = new Map([
    ['river-red-gum-mature-fairway', 'eucalypt-sympodial'],
    ['spotted-gum-mature-course', 'eucalypt-irregular-ascending'],
    ['smooth-barked-apple-open-grown', 'broadleaf-sympodial'],
    ['moreton-bay-fig-mature-course', 'banyan-sympodial'],
    ['diablo-h18-mature-valley-oak', 'oak-open-grown-arching'],
    ['plains-cottonwood-mature-open', 'cottonwood-decurrent-tiered'],
  ]);
  for (const [id, architecture] of expected) {
    assert.equal(normaliseRecipe(SIGNATURE_PRESETS[id]).architecture, architecture);
  }
});

test('dedicated-family aliases normalise to one effective control value', () => {
  const recipe = cloneRecipe(SIGNATURE_PRESETS['plains-cottonwood-mature-open']);
  recipe.branches.branchOrders = 2;
  delete recipe.branches.hierarchyDepth;
  recipe.branches.planTorsion = 0.41;
  delete recipe.branches.torsion;
  recipe.branches.tipRecovery = 0.37;
  delete recipe.branches.terminalRecovery;
  const safe = normaliseRecipe(recipe);
  assert.equal(safe.branches.branchOrders, 2);
  assert.equal(safe.branches.hierarchyDepth, 2);
  assert.equal(safe.architectureParameters.branchOrders, 2);
  assert.equal(safe.branches.planTorsion, 0.41);
  assert.equal(safe.branches.torsion, 0.41);
  assert.equal(safe.architectureParameters.planTorsion, 0.41);
  assert.equal(safe.branches.tipRecovery, 0.37);
  assert.equal(safe.branches.terminalRecovery, 0.37);
  assert.equal(safe.architectureParameters.terminalRecovery, 0.37);
});

test('every published catalog entry resolves to an editable preset', () => {
  const ids = TREE_PRESET_CATALOG.map((entry) => entry.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const entry of TREE_PRESET_CATALOG) {
    assert.ok(SIGNATURE_PRESETS[entry.id], `${entry.id} is missing its recipe`);
    assert.ok(entry.category);
    assert.ok(entry.description);
    assert.ok(entry.tags.length > 0);
  }
});

test('Norfolk Pine library drafts report authored tier counts and remain visibly unaccepted', () => {
  const young = recipeSummary(SIGNATURE_PRESETS['young-norfolk-pine-upright']);
  const mature = recipeSummary(SIGNATURE_PRESETS['norfolk-pine-mature-open-tiers']);
  assert.equal(young.primaryBranches, 70);
  assert.equal(mature.primaryBranches, 96);
  assert.equal(young.crownBasePercent, 21);
  assert.equal(mature.crownBasePercent, 16);
  for (const id of ['young-norfolk-pine-upright', 'norfolk-pine-mature-open-tiers']) {
    const entry = TREE_PRESET_CATALOG.find((candidate) => candidate.id === id);
    assert.equal(entry.reviewState, 'signature-draft');
    assert.equal(entry.category, 'signature-draft');
  }
});
