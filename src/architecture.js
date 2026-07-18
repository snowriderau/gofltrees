import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

import './styles.css';
import './architecture.css';
import { buildProceduralSignatureTree } from './procedural-signature-tree.js';
import {
  TREE_EXPORT_PROFILES,
  deriveTreeExportRecipe,
  supportsTreeExportProfile,
  treeExportFileSuffix,
} from './tree-export-profile.js';
import {
  BUILT_IN_ITERATIONS,
  SIGNATURE_PRESETS,
  cloneRecipe,
  markEzTreeControlExplicit,
  normaliseRecipe,
  recipeSummary,
} from './signature-tree-recipes.js';
import { catalogEntry } from './tree-catalog.js';

const byId = (id) => document.getElementById(id);
const STORAGE_KEY = 'ff-signature-tree-architecture-iterations-v1';
const WORKING_KEY = 'ff-signature-tree-architecture-working-v1';
const presetDescription = (presetId) => {
  const metadata = catalogEntry(presetId);
  const prefix = metadata?.reviewState === 'signature-draft'
    ? 'One-view editable draft; side, top and unseen structure are authored. '
    : '';
  return `${prefix}${metadata?.description ?? 'Editable deterministic tree recipe.'}`;
};

const presetSelect = byId('preset');
for (const [id, preset] of Object.entries(SIGNATURE_PRESETS)) {
  const option = document.createElement('option');
  option.value = id;
  option.textContent = catalogEntry(id)?.reviewState === 'signature-draft'
    ? `${preset.label} — one-view draft`
    : preset.label;
  presetSelect.append(option);
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xaed5f2);
scene.fog = new THREE.FogExp2(0xc5ddf0, 0.0045);

const viewer = byId('viewer');
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 350);
const pageParams = new URLSearchParams(location.search);
const requestedView = pageParams.get('view');
camera.position.set(31, 17, 34);
if (requestedView === 'front') {
  camera.position.set(0, 14, 46);
} else if (requestedView === 'side') {
  camera.position.set(46, 14, 0);
} else if (requestedView === 'top') {
  camera.position.set(0, 70, 0.01);
  camera.up.set(0, 0, -1);
}
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.16;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
viewer.append(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 10, 0);
controls.minDistance = 7;
controls.maxDistance = 110;
controls.maxPolarAngle = Math.PI * 0.495;

scene.add(new THREE.HemisphereLight(0xf4f9ff, 0x61784e, 2.35));
const sun = new THREE.DirectionalLight(0xffecd0, 3.15);
sun.position.set(-24, 35, 22);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -30;
sun.shadow.camera.right = 30;
sun.shadow.camera.top = 36;
sun.shadow.camera.bottom = -8;
scene.add(sun);

const fillLight = new THREE.DirectionalLight(0xc9dcff, 1.2);
fillLight.position.set(24, 18, -20);
scene.add(fillLight);

const crownRimLight = new THREE.DirectionalLight(0xe2f1d5, 0.7);
crownRimLight.position.set(2, 28, -30);
scene.add(crownRimLight);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(85, 96),
  new THREE.MeshStandardMaterial({ color: 0x789c5b, roughness: 0.97 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const grid = new THREE.GridHelper(100, 100, 0x97b47e, 0x688c55);
grid.position.y = 0.012;
grid.material.transparent = true;
grid.material.opacity = 0.24;
scene.add(grid);

let workingRecipe = normaliseRecipe(loadWorkingRecipe());
let currentBuild = null;
let currentBuildRecipe = workingRecipe;
let rebuildTimer = null;

const EZ_TREE_CONTROL_IDS = [
  'barkType', 'barkTint', 'barkFlatShading', 'barkTextured',
  'barkTextureScaleX', 'barkTextureScaleY',
  'leafType', 'leafTint', 'leafBillboard', 'leafAngle', 'leafCount', 'leafStart',
  'leafSize', 'leafSizeVariance', 'leafAlphaTest', 'leafRoundedNormals',
];

const EZ_TREE_EXPLICIT_KEYS = {
  barkType: ['bark', 'type'],
  barkTint: ['bark', 'tint'],
  barkFlatShading: ['bark', 'flatShading'],
  barkTextured: ['bark', 'textured'],
  barkTextureScaleX: ['bark', 'textureScale'],
  barkTextureScaleY: ['bark', 'textureScale'],
  leafType: ['leaves', 'type'],
  leafTint: ['leaves', 'tint'],
  leafBillboard: ['leaves', 'billboard'],
  leafAngle: ['leaves', 'angle'],
  leafCount: ['leaves', 'count'],
  leafStart: ['leaves', 'start'],
  leafSize: ['leaves', 'size'],
  leafSizeVariance: ['leaves', 'sizeVariance'],
  leafAlphaTest: ['leaves', 'alphaTest'],
  leafRoundedNormals: ['leaves', 'roundedNormals'],
};

const ALWAYS_ACTIVE_CONTROLS = [
  'assetId', 'seed', 'heightM', 'trunkCount', 'trunkSpacing', 'baseRadius', 'clearRatio',
  'trunkLean', 'trunkCurve', 'primaryBranches', 'lowerBranches', 'branchReach', 'branchRise',
  'branchDroop', 'attachmentScatter', 'weightSag', 'forkSpread',
  'crownWidth', 'crownDepth', 'crownHeight', 'crownOffset', 'clusters', 'clusterScale', 'asymmetry',
  ...EZ_TREE_CONTROL_IDS,
];

const COTTONWOOD_ACTIVE_CONTROLS = [
  'assetId', 'seed', 'heightM', 'baseRadius', 'clearRatio', 'trunkLean', 'trunkCurve',
  'primaryBranches', 'lowerBranches', 'branchReach', 'branchRise', 'branchDroop',
  'interiorSprays', 'attachmentScatter', 'weightSag', 'forkSpread',
  'crownWidth', 'crownDepth', 'crownHeight', 'crownOffset', 'clusters', 'needleDensity',
  'clusterScale', 'asymmetry', 'coreFill', 'hierarchyDepth', 'continuationBias',
  'planTorsion', 'tipRecovery', 'coverageScale', 'quickCoverageScale',
  ...EZ_TREE_CONTROL_IDS,
];

const CONTROL_RECIPE_PATHS = {
  heightM: ['heightM'],
  trunkCount: ['trunk.count'], trunkSpacing: ['trunk.spacingM'], baseRadius: ['trunk.baseRadiusM'],
  clearRatio: ['trunk.clearRatio'], trunkLean: ['trunk.lean'], trunkCurve: ['trunk.curve'],
  primaryBranches: ['branches.primaryPerTrunk', 'architectureParameters.primaryPerTree'],
  lowerBranches: ['branches.lowerPerTrunk'], branchReach: ['branches.reach'], branchRise: ['branches.rise'],
  branchDroop: ['branches.droop'], branchWhorls: ['branches.whorls'],
  trunkTipRadius: ['trunk.tipRadiusRatio'], leaderPersistence: ['trunk.leaderPersistence'],
  branchRetention: ['branches.branchRetention'],
  interiorSprays: ['branches.interiorSprays'], attachmentScatter: ['branches.attachmentScatterM'],
  weightSag: ['branches.weightSag', 'architectureParameters.midspanSag'],
  forkSpread: ['branches.forkSpread'], outwardBias: ['branches.outwardBias'],
  crownWidth: ['crown.widthM'], crownDepth: ['crown.depthM'], crownHeight: ['crown.heightM'],
  shoulderPersistence: ['crown.shoulderPersistence'],
  combShootRise: ['crown.combShootRise'], sprayThickness: ['crown.sprayThicknessM'],
  crownOffset: ['crown.offsetXM'], clusters: ['crown.clusters'], needleDensity: ['crown.needleDensity'],
  alphaTest: ['crown.alphaTest'], leaderPadCopies: ['crown.leaderPadCopies'],
  domeStrength: ['crown.domeStrength'], domeEdgeRatio: ['crown.domeEdgeRatio'],
  clusterScale: ['crown.clusterScaleM'], flatness: ['crown.flatness'], asymmetry: ['crown.asymmetry'],
  cohesion: ['crown.cohesion'], coreFill: ['crown.coreFill'],
  barkType: ['bark.type'], barkTint: ['bark.tint'], barkFlatShading: ['bark.flatShading'],
  roughBarkHeight: ['bark.roughBarkHeight'], furrowStrength: ['bark.furrowStrength'],
  barkTextured: ['bark.textured'], barkTextureScaleX: ['bark.textureScale.x'],
  barkTextureScaleY: ['bark.textureScale.y'], leafType: ['leaves.type'], leafTint: ['leaves.tint'],
  leafBillboard: ['leaves.billboard'], leafAngle: ['leaves.angle'], leafCount: ['leaves.count'],
  leafStart: ['leaves.start'], leafSize: ['leaves.size'], leafSizeVariance: ['leaves.sizeVariance'],
  leafAlphaTest: ['leaves.alphaTest'], leafRoundedNormals: ['leaves.roundedNormals'],
  sprayDroop: ['foliage.sprayDroop'],
  leafTipTint: ['materials.foliageTip'],
  leaderCount: ['trunk.codominantLeaders', 'leaders.count', 'architectureParameters.codominantLeaderCount'],
  hierarchyDepth: [
    'branches.hierarchyDepth', 'branches.branchOrders', 'branches.orderCount',
    'architectureParameters.branchOrders',
  ],
  lowerScaffoldFraction: ['branches.lowerScaffoldFraction', 'architectureParameters.lowerScaffoldFraction'],
  continuationBias: ['branches.continuationBias', 'architectureParameters.continuationBias'],
  planTorsion: ['branches.planTorsion', 'branches.torsion', 'architectureParameters.planTorsion'],
  tipRecovery: ['branches.tipRecovery', 'branches.terminalRecovery', 'architectureParameters.terminalRecovery'],
  coverageScale: ['crown.coverageScale'], quickCoverageScale: ['crown.coverageScale'],
  windStrength: ['environment.windStrength'],
};

function consumedControlIds(recipe) {
  if (recipe.architecture === 'cottonwood-decurrent-tiered') {
    return new Set(COTTONWOOD_ACTIVE_CONTROLS);
  }
  const active = new Set(ALWAYS_ACTIVE_CONTROLS);
  if (recipe.architecture === 'stone-pine-whorled') {
    [
      'branchWhorls', 'interiorSprays', 'outwardBias', 'needleDensity', 'alphaTest',
      'leaderPadCopies',
    ].forEach((id) => active.add(id));
    if (recipe.crown.terminalPadYMode === 'dome-profile') {
      active.add('domeStrength');
      active.add('domeEdgeRatio');
    }
  } else {
    [
      'leaderCount', 'hierarchyDepth', 'lowerScaffoldFraction', 'continuationBias',
      'planTorsion', 'tipRecovery', 'coverageScale', 'coreFill',
    ].forEach((id) => active.add(id));
    if (recipe.architecture === 'scots-pine-decayed-whorls') active.add('branchWhorls');
    if (recipe.architecture === 'coastal-cypress-flagged') active.add('windStrength');
  }
  return active;
}

function architectureName(recipe) {
  const names = {
    'stone-pine-whorled': 'this Stone Pine',
    'cottonwood-decurrent-tiered': 'this Cottonwood',
    'eucalypt-adaptive': 'this Eucalyptus',
    'coastal-cypress-flagged': 'this Monterey Cypress',
    'scots-pine-decayed-whorls': 'this Scots Pine',
    'norfolk-pine-whorled': 'this Norfolk Pine',
  };
  return names[recipe.architecture] ?? 'this tree';
}

function updateArchitectureControlCopy(recipe) {
  const cottonwood = recipe.architecture === 'cottonwood-decurrent-tiered';
  const stonePine = recipe.architecture === 'stone-pine-whorled';
  const eucalypt = recipe.architecture === 'eucalypt-adaptive';
  const norfolkPine = recipe.architecture === 'norfolk-pine-whorled';
  byId('primaryBranchesLabel').textContent = norfolkPine
    ? 'Branches / whorl'
    : (eucalypt ? 'Major crown scaffolds' : 'Primary / trunk');
  byId('branchWhorlsLabel').textContent = norfolkPine ? 'Visible branch tiers' : 'Whorls';
  byId('interiorSpraysLabel').textContent = norfolkPine ? 'Secondary rails / branch' : 'Interior tips / branch';
  byId('branchWhorls').max = norfolkPine ? '18' : '5';
  byId('clearRatioLabel').textContent = eucalypt ? 'First major fork height' : 'Clear trunk / branch start';
  byId('clearRatioHelp').textContent = eucalypt
    ? 'Directly sets the generated first load-bearing fork as a percentage of tree height.'
    : 'Sets the clear-trunk datum used by the selected family.';
  byId('clusterScaleLabel').textContent = eucalypt ? 'Foliage packet spread (m)' : 'Spray reach / size (m)';
  byId('coreFillLabel').textContent = stonePine ? 'Connected crown core' : 'Interior crown fill';
  byId('coreFillHelp').textContent = cottonwood
    ? 'Increases branch-supported foliage allocation inside the crown; it does not add a solid core.'
    : (stonePine
      ? 'Connects the authored umbrella masses when this Stone Pine recipe uses a crown core.'
      : 'Biases branch-supported foliage toward the crown interior.');
  byId('domeStrengthLabel').textContent = cottonwood ? 'Upper crown dome' : 'Dome arc strength';
  byId('domeStrengthHelp').textContent = cottonwood
    ? 'Shapes the rise from the outer crown into the upper crown.'
    : 'Shapes the vertical arc across the crown.';
  byId('domeEdgeRatioLabel').textContent = cottonwood ? 'Outer crown height' : 'Dome edge height';
  byId('domeEdgeRatioHelp').textContent = cottonwood
    ? 'Sets how high the outer crown sits relative to the tree height.'
    : 'Sets the height of the crown edge relative to the dome centre.';
}

function updateControlCapabilities(recipe, build = null) {
  const declared = build?.activeControls
    ?? build?.group.userData?.activeControls
    ?? build?.group.userData?.consumedControls;
  const declaredIsAuthoritative = Array.isArray(declared) && declared.some((path) => (
    path === 'heightM'
      || path.startsWith('trunk.')
      || path.startsWith('branches.')
      || path.startsWith('crown.')
  ));
  const active = declaredIsAuthoritative
    ? new Set(['assetId', 'seed'])
    : consumedControlIds(recipe);
  if (Array.isArray(declared) && declared.length > 0) {
    const paths = new Set(declared.flatMap((path) => path.split('|')));
    for (const [controlId, candidates] of Object.entries(CONTROL_RECIPE_PATHS)) {
      if (candidates.some((candidate) => paths.has(candidate))) active.add(controlId);
    }
  }
  updateArchitectureControlCopy(recipe);
  updateOutputs();
  let disabledCount = 0;
  for (const id of controlIds) {
    const input = byId(id);
    const enabled = active.has(id);
    input.disabled = !enabled;
    const label = input.closest('label');
    label?.classList.toggle('control-inactive', !enabled);
    if (label) {
      label.title = enabled ? '' : `Not used by ${architectureName(recipe)}`;
      const help = label.querySelector(':scope > .control-help');
      if (help) help.hidden = !enabled;
      let useNote = label.querySelector(':scope > .control-use-note');
      if (!useNote) {
        useNote = document.createElement('small');
        useNote.className = 'control-use-note';
        label.append(useNote);
      }
      useNote.hidden = enabled;
      useNote.textContent = enabled ? '' : `Not used by ${architectureName(recipe)}.`;
      const output = label.querySelector(':scope > output');
      if (!enabled && output) output.value = 'not used';
    }
    if (!enabled) disabledCount += 1;
  }
  byId('capabilityNote').textContent = disabledCount > 0
    ? `Only controls that change ${architectureName(recipe)} are enabled. Grey controls show stored recipe fields but are not applied by this tree.`
    : `Every shown control changes ${architectureName(recipe)}.`;
}

function frameRequestedView(recipe, build = null) {
  if (!requestedView) return;
  const bounds = build ? new THREE.Box3().setFromObject(build.group) : null;
  const center = bounds?.getCenter(new THREE.Vector3())
    ?? new THREE.Vector3(recipe.crown.offsetXM * 0.18, recipe.heightM * 0.46, 0);
  const size = bounds?.getSize(new THREE.Vector3())
    ?? new THREE.Vector3(recipe.crown.widthM, recipe.heightM, recipe.crown.depthM);
  const distance = Math.max(size.y, size.x * 0.78, size.z) * 1.9;
  const viewPadding = recipe.architecture === 'norfolk-pine-whorled' ? 1.35 : 1;
  controls.target.copy(center);
  camera.up.set(0, 1, 0);
  if (requestedView === 'front') camera.position.set(center.x, center.y, center.z + distance * viewPadding);
  else if (requestedView === 'side') camera.position.set(center.x + distance * viewPadding, center.y, center.z);
  else if (requestedView === 'top') {
    camera.position.set(center.x, center.y + distance * 1.35, center.z + 0.01);
    camera.up.set(0, 0, -1);
    controls.target.copy(center);
  }
  camera.lookAt(controls.target);
  controls.update();
}

function loadWorkingRecipe() {
  const parameters = new URLSearchParams(location.search);
  const requestedPreset = parameters.get('preset');
  const requestedRevision = Number(parameters.get('iteration'));
  if (SIGNATURE_PRESETS[requestedPreset] && Number.isInteger(requestedRevision)) {
    const iteration = BUILT_IN_ITERATIONS.find((entry) => (
      entry.assetId === requestedPreset && entry.revision === requestedRevision
    ));
    if (iteration) return cloneRecipe(iteration.recipe);
  }
  if (SIGNATURE_PRESETS[requestedPreset]) return cloneRecipe(SIGNATURE_PRESETS[requestedPreset]);
  try {
    const saved = JSON.parse(localStorage.getItem(WORKING_KEY));
    if (saved && ['ff-tree-architecture', 'tree-architecture-lab'].includes(saved.schema)) {
      return normaliseRecipe(saved);
    }
  } catch {
    // A malformed local draft never blocks the lab.
  }
  return cloneRecipe(SIGNATURE_PRESETS['bonnie-doon-h12-triple-umbrella']);
}

function setStatus(message, error = false) {
  const status = byId('status');
  status.textContent = message;
  status.classList.toggle('error', error);
}

function fillControls(recipe) {
  recipe = normaliseRecipe(recipe);
  byId('assetId').value = recipe.id;
  byId('seed').value = recipe.seed;
  byId('heightM').value = recipe.heightM;
  byId('trunkCount').value = recipe.trunk.count;
  byId('trunkSpacing').value = recipe.trunk.spacingM;
  byId('baseRadius').value = recipe.trunk.baseRadiusM;
  byId('trunkTipRadius').value = Math.round((recipe.trunk.tipRadiusRatio ?? 0.09) * 100);
  byId('leaderPersistence').value = Math.round((recipe.trunk.leaderPersistence ?? 0.72) * 100);
  byId('clearRatio').value = Math.round(recipe.trunk.clearRatio * 100);
  byId('trunkLean').value = recipe.trunk.lean;
  byId('trunkCurve').value = recipe.trunk.curve;
  byId('primaryBranches').value = recipe.branches.primaryPerTrunk;
  byId('lowerBranches').value = recipe.branches.lowerPerTrunk;
  byId('branchReach').value = recipe.branches.reach;
  byId('branchRise').value = recipe.branches.rise;
  byId('branchDroop').value = recipe.branches.droop;
  byId('branchWhorls').value = recipe.branches.whorls;
  byId('interiorSprays').value = recipe.branches.interiorSprays;
  byId('attachmentScatter').value = recipe.branches.attachmentScatterM;
  byId('weightSag').value = recipe.branches.weightSag;
  byId('branchRetention').value = Math.round((recipe.branches.branchRetention ?? 1) * 100);
  byId('forkSpread').value = recipe.branches.forkSpread;
  byId('outwardBias').value = recipe.branches.outwardBias;
  byId('crownWidth').value = recipe.crown.widthM;
  byId('crownDepth').value = recipe.crown.depthM;
  byId('crownHeight').value = recipe.crown.heightM;
  byId('shoulderPersistence').value = Math.round((recipe.crown.shoulderPersistence ?? 0) * 100);
  byId('combShootRise').value = recipe.crown.combShootRise ?? (0.48 + recipe.branches.rise * 0.35);
  byId('sprayThickness').value = recipe.crown.sprayThicknessM ?? 0.115;
  byId('crownOffset').value = recipe.crown.offsetXM;
  byId('clusters').value = recipe.crown.clusters;
  byId('needleDensity').value = recipe.crown.needleDensity;
  byId('alphaTest').value = recipe.crown.alphaTest;
  byId('leaderPadCopies').value = recipe.crown.leaderPadCopies;
  byId('domeStrength').value = Math.round(recipe.crown.domeStrength * 100);
  byId('domeEdgeRatio').value = Math.round(recipe.crown.domeEdgeRatio * 100);
  byId('clusterScale').value = Math.round(recipe.crown.clusterScaleM * 100);
  byId('flatness').value = Math.round(recipe.crown.flatness * 100);
  byId('asymmetry').value = Math.round(recipe.crown.asymmetry * 100);
  byId('cohesion').value = Math.round(recipe.crown.cohesion * 100);
  byId('coreFill').value = Math.round(recipe.crown.coreFill * 100);
  byId('barkType').value = recipe.bark.type;
  byId('barkTint').value = recipe.bark.tint;
  byId('barkFlatShading').checked = recipe.bark.flatShading;
  byId('barkTextured').checked = recipe.bark.textured;
  byId('barkTextureScaleX').value = recipe.bark.textureScale.x;
  byId('barkTextureScaleY').value = recipe.bark.textureScale.y;
  byId('roughBarkHeight').value = Math.round((recipe.bark.roughBarkHeight ?? 0) * 100);
  byId('furrowStrength').value = Math.round((recipe.bark.furrowStrength ?? 0) * 100);
  byId('leafType').value = recipe.leaves.type;
  byId('leafTint').value = recipe.leaves.tint;
  byId('leafTipTint').value = recipe.materials.foliageTip;
  byId('leafBillboard').value = recipe.leaves.billboard;
  byId('leafAngle').value = recipe.leaves.angle;
  byId('leafCount').value = recipe.leaves.count;
  byId('leafStart').value = recipe.leaves.start;
  byId('leafSize').value = recipe.leaves.size;
  byId('leafSizeVariance').value = recipe.leaves.sizeVariance;
  byId('leafAlphaTest').value = recipe.leaves.alphaTest;
  byId('leafRoundedNormals').checked = recipe.leaves.roundedNormals;
  byId('sprayDroop').value = Math.round((recipe.foliage?.sprayDroop ?? 0.45) * 100);
  byId('leaderCount').value = recipe.trunk.codominantLeaders
    ?? recipe.leaders?.count
    ?? recipe.architectureParameters?.codominantLeaderCount
    ?? 3;
  byId('hierarchyDepth').value = recipe.architectureParameters?.branchOrders
    ?? recipe.branches.hierarchyDepth
    ?? recipe.branches.branchOrders
    ?? 3;
  byId('lowerScaffoldFraction').value = recipe.architectureParameters?.lowerScaffoldFraction
    ?? recipe.branches.lowerScaffoldFraction
    ?? 0.34;
  byId('continuationBias').value = recipe.architectureParameters?.continuationBias
    ?? recipe.branches.continuationBias
    ?? 0.68;
  byId('planTorsion').value = recipe.architectureParameters?.planTorsion
    ?? recipe.branches.planTorsion
    ?? recipe.branches.torsion
    ?? 0.25;
  byId('tipRecovery').value = recipe.architectureParameters?.terminalRecovery
    ?? recipe.branches.tipRecovery
    ?? recipe.branches.terminalRecovery
    ?? 0.28;
  byId('coverageScale').value = Math.round((recipe.crown.coverageScale ?? 1) * 100);
  byId('quickCoverageScale').value = byId('coverageScale').value;
  byId('windStrength').value = recipe.environment?.windStrength ?? 0;
  updateOutputs();
  updateControlCapabilities(recipe);
}

function collectRecipe() {
  const recipe = cloneRecipe(workingRecipe);
  recipe.id = byId('assetId').value.trim() || 'untitled-signature-tree';
  recipe.label = recipe.id;
  recipe.seed = Number(byId('seed').value);
  recipe.heightM = Number(byId('heightM').value);
  recipe.trunk.count = Number(byId('trunkCount').value);
  recipe.trunk.spacingM = Number(byId('trunkSpacing').value);
  recipe.trunk.baseRadiusM = Number(byId('baseRadius').value);
  recipe.trunk.tipRadiusRatio = Number(byId('trunkTipRadius').value) / 100;
  recipe.trunk.leaderPersistence = Number(byId('leaderPersistence').value) / 100;
  recipe.trunk.clearRatio = Number(byId('clearRatio').value) / 100;
  recipe.trunk.lean = Number(byId('trunkLean').value);
  recipe.trunk.curve = Number(byId('trunkCurve').value);
  recipe.branches.primaryPerTrunk = Number(byId('primaryBranches').value);
  recipe.branches.lowerPerTrunk = Number(byId('lowerBranches').value);
  recipe.branches.reach = Number(byId('branchReach').value);
  recipe.branches.rise = Number(byId('branchRise').value);
  recipe.branches.droop = Number(byId('branchDroop').value);
  recipe.branches.whorls = Number(byId('branchWhorls').value);
  recipe.branches.interiorSprays = Number(byId('interiorSprays').value);
  recipe.branches.attachmentScatterM = Number(byId('attachmentScatter').value);
  recipe.branches.weightSag = Number(byId('weightSag').value);
  recipe.branches.branchRetention = Number(byId('branchRetention').value) / 100;
  recipe.branches.forkSpread = Number(byId('forkSpread').value);
  recipe.branches.outwardBias = Number(byId('outwardBias').value);
  recipe.crown.widthM = Number(byId('crownWidth').value);
  recipe.crown.depthM = Number(byId('crownDepth').value);
  recipe.crown.heightM = Number(byId('crownHeight').value);
  recipe.crown.shoulderPersistence = Number(byId('shoulderPersistence').value) / 100;
  recipe.crown.combShootRise = Number(byId('combShootRise').value);
  recipe.crown.sprayThicknessM = Number(byId('sprayThickness').value);
  recipe.crown.offsetXM = Number(byId('crownOffset').value);
  recipe.crown.clusters = Number(byId('clusters').value);
  recipe.crown.needleDensity = Number(byId('needleDensity').value);
  recipe.crown.alphaTest = Number(byId('alphaTest').value);
  recipe.crown.leaderPadCopies = Number(byId('leaderPadCopies').value);
  recipe.crown.domeStrength = Number(byId('domeStrength').value) / 100;
  recipe.crown.domeEdgeRatio = Number(byId('domeEdgeRatio').value) / 100;
  recipe.crown.clusterScaleM = Number(byId('clusterScale').value) / 100;
  recipe.crown.flatness = Number(byId('flatness').value) / 100;
  recipe.crown.asymmetry = Number(byId('asymmetry').value) / 100;
  recipe.crown.cohesion = Number(byId('cohesion').value) / 100;
  recipe.crown.coreFill = Number(byId('coreFill').value) / 100;
  recipe.bark = {
    ...(recipe.bark ?? {}),
    type: byId('barkType').value,
    tint: byId('barkTint').value,
    flatShading: byId('barkFlatShading').checked,
    textured: byId('barkTextured').checked,
    textureScale: {
      x: Number(byId('barkTextureScaleX').value),
      y: Number(byId('barkTextureScaleY').value),
    },
    roughBarkHeight: Number(byId('roughBarkHeight').value) / 100,
    furrowStrength: Number(byId('furrowStrength').value) / 100,
  };
  recipe.leaves = {
    ...(recipe.leaves ?? {}),
    type: byId('leafType').value,
    tint: byId('leafTint').value,
    billboard: byId('leafBillboard').value,
    angle: Number(byId('leafAngle').value),
    count: Number(byId('leafCount').value),
    start: Number(byId('leafStart').value),
    size: Number(byId('leafSize').value),
    sizeVariance: Number(byId('leafSizeVariance').value),
    alphaTest: Number(byId('leafAlphaTest').value),
    roundedNormals: byId('leafRoundedNormals').checked,
  };
  recipe.foliage = {
    ...(recipe.foliage ?? {}),
    sprayDroop: Number(byId('sprayDroop').value) / 100,
  };
  recipe.materials = {
    ...(recipe.materials ?? {}),
    bark: recipe.bark.tint,
    foliage: recipe.leaves.tint,
    foliageTip: byId('leafTipTint').value,
  };
  recipe.trunk.codominantLeaders = Number(byId('leaderCount').value);
  recipe.branches.hierarchyDepth = Number(byId('hierarchyDepth').value);
  recipe.branches.branchOrders = recipe.branches.hierarchyDepth;
  recipe.branches.lowerScaffoldFraction = Number(byId('lowerScaffoldFraction').value);
  recipe.branches.continuationBias = Number(byId('continuationBias').value);
  recipe.branches.planTorsion = Number(byId('planTorsion').value);
  recipe.branches.torsion = recipe.branches.planTorsion;
  recipe.branches.tipRecovery = Number(byId('tipRecovery').value);
  recipe.crown.coverageScale = Number(byId('coverageScale').value) / 100;
  recipe.environment = { ...(recipe.environment ?? {}), windStrength: Number(byId('windStrength').value) };
  if (recipe.architecture !== 'stone-pine-whorled') {
    recipe.architectureParameters = {
      ...(recipe.architectureParameters ?? {}),
      branchOrders: recipe.branches.hierarchyDepth,
      lowerScaffoldFraction: recipe.branches.lowerScaffoldFraction,
      continuationBias: recipe.branches.continuationBias,
      planTorsion: recipe.branches.planTorsion,
      midspanSag: recipe.branches.weightSag,
      terminalRecovery: recipe.branches.tipRecovery,
    };
  }
  return normaliseRecipe(recipe);
}

function updateOutputs() {
  byId('clearRatioOut').value = `${byId('clearRatio').value}%`;
  byId('trunkTipRadiusOut').value = `${byId('trunkTipRadius').value}%`;
  byId('leaderPersistenceOut').value = `${byId('leaderPersistence').value}%`;
  byId('branchRetentionOut').value = `${byId('branchRetention').value}%`;
  byId('shoulderPersistenceOut').value = `${byId('shoulderPersistence').value}%`;
  byId('roughBarkHeightOut').value = `${byId('roughBarkHeight').value}%`;
  byId('furrowStrengthOut').value = `${byId('furrowStrength').value}%`;
  byId('sprayDroopOut').value = `${byId('sprayDroop').value}%`;
  byId('flatnessOut').value = `${byId('flatness').value}%`;
  byId('asymmetryOut').value = `${byId('asymmetry').value}%`;
  byId('cohesionOut').value = `${byId('cohesion').value}%`;
  byId('coreFillOut').value = `${byId('coreFill').value}%`;
  byId('domeStrengthOut').value = `${byId('domeStrength').value}%`;
  byId('domeEdgeRatioOut').value = `${byId('domeEdgeRatio').value}%`;
  byId('coverageScaleOut').value = `${Number(byId('coverageScale').value) / 100}×`;
  byId('quickCoverageScaleOut').value = `${Number(byId('quickCoverageScale').value) / 100}×`;
}

function updateReference(presetId) {
  const metadata = catalogEntry(presetId);
  const recipe = SIGNATURE_PRESETS[presetId];
  const reference = metadata?.reference ?? recipe?.provenance?.localReference;
  const card = byId('referenceCard');
  card.hidden = !reference;
  if (!reference) return;
  const image = byId('referenceImage');
  const requestedSource = new URL(reference, location.href).href;
  image.onerror = () => {
    if (image.src === requestedSource) card.hidden = true;
  };
  image.onload = () => {
    if (image.src === requestedSource) card.hidden = false;
  };
  image.src = reference;
  const referenceCrop = metadata?.referenceCrop ?? recipe?.provenance?.referenceCrop;
  const scale = referenceCrop?.scale ?? 1;
  const [focusX, focusY] = referenceCrop?.focus ?? [0.5, 0.5];
  image.style.width = `${scale * 100}%`;
  image.style.height = `${scale * 156}px`;
  image.style.left = `${50 - focusX * scale * 100}%`;
  image.style.top = `${78 - focusY * scale * 156}px`;
  image.style.transform = '';
  const referenceTarget = metadata?.referenceTarget ?? recipe?.provenance?.referenceTarget;
  image.alt = referenceTarget ?? `${recipe.label} target reference`;
  byId('referenceLabel').textContent = referenceTarget ?? recipe.label;
}

function disposeBuild(build) {
  if (!build) return;
  scene.remove(build.group);
  build.group.traverse((object) => {
    object.geometry?.dispose();
    if (Array.isArray(object.material)) object.material.forEach((material) => { material.map?.dispose(); material.dispose(); });
    else if (object.material) { object.material.map?.dispose(); object.material.dispose(); }
  });
}

function recipeHash(recipe) {
  const text = JSON.stringify(recipe);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function selectedExportProfile() {
  return byId('exportProfile').value;
}

function updateExportProfileAvailability(recipe) {
  const select = byId('exportProfile');
  const saveIteration = byId('saveIteration');
  const lodOption = select.querySelector(`option[value="${TREE_EXPORT_PROFILES.COURSE_LOD1}"]`);
  const supported = supportsTreeExportProfile(recipe, TREE_EXPORT_PROFILES.COURSE_LOD1);
  lodOption.disabled = !supported;
  if (!supported && select.value === TREE_EXPORT_PROFILES.COURSE_LOD1) {
    select.value = TREE_EXPORT_PROFILES.DETAILED;
  }
  const previewingLod = select.value === TREE_EXPORT_PROFILES.COURSE_LOD1;
  saveIteration.disabled = previewingLod;
  saveIteration.title = previewingLod
    ? 'Switch to Detailed source before saving an editable source iteration.'
    : '';
  byId('exportProfileNote').textContent = previewingLod
    ? 'Same gum scaffold and seed; about one-quarter as many leaves at 1.5× size. Switch back to save the source.'
    : (supported
      ? 'Full editable geometry. Switch to Course LOD1 to preview the runtime export.'
      : 'Full editable geometry. Course LOD1 is currently authored for Eucalyptus trees.');
}

function rebuild() {
  try {
    const buildStartedAt = performance.now();
    setStatus('Building deterministic trunk, branch and crown modules…');
    workingRecipe = collectRecipe();
    updateExportProfileAvailability(workingRecipe);
    const profile = selectedExportProfile();
    const effectiveRecipe = deriveTreeExportRecipe(workingRecipe, profile);
    const nextBuild = buildProceduralSignatureTree(effectiveRecipe);
    disposeBuild(currentBuild);
    currentBuild = nextBuild;
    currentBuildRecipe = effectiveRecipe;
    scene.add(currentBuild.group);
    frameRequestedView(effectiveRecipe, currentBuild);
    localStorage.setItem(WORKING_KEY, JSON.stringify(workingRecipe));

    const summary = recipeSummary(effectiveRecipe);
    const selectedPreset = SIGNATURE_PRESETS[presetSelect.value];
    byId('hudPreset').textContent = selectedPreset?.label ?? 'Custom recipe';
    const structureStats = currentBuild.structureStats ?? currentBuild.group.userData?.structureStats;
    byId('hudStructure').textContent = structureStats?.firstWhorlHeightM
      ? `${summary.trunks} trunk · ${structureStats.whorlCount} tiers · first whorl ${Math.round(structureStats.firstWhorlHeightRatio * 100)}%`
      : (structureStats?.firstForkHeightM
      ? `${summary.trunks} trunks · first fork ${Math.round(structureStats.firstForkHeightRatio * 100)}% · crown ${Math.round((1 - effectiveRecipe.crown.heightM / effectiveRecipe.heightM) * 100)}%`
      : (effectiveRecipe.architecture === 'stone-pine-whorled'
      ? `${summary.trunks} trunks · ${effectiveRecipe.branches.whorls} whorls · crown ${summary.crownBasePercent}%`
      : `${summary.trunks} trunks · crown starts ${summary.crownBasePercent}%`));
    const profileLabel = profile === TREE_EXPORT_PROFILES.COURSE_LOD1 ? 'LOD1 · ' : '';
    byId('hudGeometry').textContent = `${profileLabel}${currentBuild.triangles.toLocaleString()} tri · ${currentBuild.drawCalls} draw calls`;
    byId('heightRule').textContent = `${summary.heightM.toFixed(1)} m`;
    byId('metricHeight').textContent = `${summary.heightM.toFixed(1)} m`;
    byId('metricCrown').textContent = `${summary.crownWidthM.toFixed(1)} × ${summary.crownDepthM.toFixed(1)} m`;
    const authoredBand = effectiveRecipe.architectureParameters?.attachmentBandM
      ?? effectiveRecipe.branches.attachmentBandM;
    byId('metricBranchStart').textContent = structureStats?.firstWhorlHeightM
      ? `${structureStats.firstWhorlHeightM.toFixed(1)} m · generated first whorl`
      : (structureStats?.firstForkHeightM
      ? `${structureStats.firstForkHeightM.toFixed(1)} m · generated first fork`
      : (authoredBand
      ? `${(effectiveRecipe.heightM * effectiveRecipe.trunk.clearRatio).toFixed(1)}–${Math.max(effectiveRecipe.heightM * effectiveRecipe.trunk.clearRatio + 0.8, authoredBand[1]).toFixed(1)} m · authored`
      : (effectiveRecipe.branches.attachmentScatterM > 0
        ? `${summary.firstBranchMinM.toFixed(1)}–${summary.firstBranchMaxM.toFixed(1)} m · ${summary.crownBasePercent}% datum`
        : `${summary.crownBaseM.toFixed(1)} m / ${summary.crownBasePercent}%`)));
    byId('metricTrunks').textContent = effectiveRecipe.architectureParameters?.sharedBase
      ? `${summary.trunks} fused axes`
      : String(summary.trunks);
    byId('metricBranches').textContent = String(
      effectiveRecipe.architectureParameters?.primaryPerTree ?? summary.primaryBranches,
    );
    const foliageStats = currentBuild.foliageStats ?? currentBuild.group.userData?.foliageCoverage;
    byId('metricFoliage').textContent = foliageStats
      ? `${foliageStats.retainedTerminalPaths.toLocaleString()} paths · ${foliageStats.sprayCount.toLocaleString()} sprays`
      : `${(currentBuild.foliageAnchors?.length ?? 0).toLocaleString()} anchors`;
    byId('metricTriangles').textContent = currentBuild.triangles.toLocaleString();
    byId('metricCostTier').textContent = profile === TREE_EXPORT_PROFILES.COURSE_LOD1
      ? 'Course LOD1'
      : (currentBuild.triangles > 150000
        ? 'Hero · LOD available'
        : (currentBuild.triangles > 60000 ? 'Detailed' : 'Lightweight'));
    byId('metricDrawCalls').textContent = String(currentBuild.drawCalls);
    updateControlCapabilities(workingRecipe, currentBuild);
    const sourceHash = recipeHash(workingRecipe);
    const buildHash = recipeHash(effectiveRecipe);
    const buildMilliseconds = Math.round(performance.now() - buildStartedAt);
    setStatus(profile === TREE_EXPORT_PROFILES.COURSE_LOD1
      ? `Ready in ${buildMilliseconds} ms · Course LOD1 ${buildHash} from source ${sourceHash} · source controls remain editable.`
      : `Ready in ${buildMilliseconds} ms · recipe ${sourceHash} · orbit and tune the structure, then save an iteration.`);
  } catch (error) {
    console.error(error);
    setStatus(error.message, true);
  }
}

function scheduleRebuild() {
  updateOutputs();
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(rebuild, 25);
}

function download(data, fileName, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

function loadIterations() {
  let saved = [];
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY));
    saved = Array.isArray(value) ? value : [];
  } catch {
    saved = [];
  }
  const savedIds = new Set(saved.map((entry) => entry.iterationId).filter(Boolean));
  const seeded = BUILT_IN_ITERATIONS
    .filter((entry) => !savedIds.has(entry.iterationId))
    .map((entry) => ({
      ...entry,
      source: 'lab-baseline',
      generatorVersion: entry.generatorVersion ?? (entry.recipe.crown.foliageMode === 'hybrid-cards'
        ? 3
        : (entry.recipe.crown.coreFill > 0 ? 2 : 1)),
      recipeHash: recipeHash(entry.recipe),
      triangles: estimateTriangles(entry.recipe),
    }));
  const merged = [...seeded, ...saved];
  if (seeded.length > 0) localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  return merged;
}

function estimateTriangles(recipe) {
  const trunks = recipe.trunk.count * 9 * 32;
  const primaryLimbFactor = recipe.architecture === 'stone-pine-whorled'
    ? 3 + recipe.branches.interiorSprays
    : 1;
  const limbs = recipe.trunk.count
    * (recipe.branches.primaryPerTrunk * primaryLimbFactor + recipe.branches.lowerPerTrunk) * 4 * 28;
  if (recipe.crown.foliageMode === 'hybrid-cards') {
    const crownCore = recipe.crown.coreFill > 0 && recipe.crown.distributionMode !== 'branch-tip-pads'
      ? Math.round(10 + recipe.crown.coreFill * 26) * 3 * 2
      : 0;
    const terminalCards = recipe.crown.distributionMode === 'branch-tip-pads' ? 8 : 6;
    return trunks + limbs + recipe.crown.clusters * terminalCards + crownCore;
  }
  const crownCore = recipe.crown.coreFill > 0 ? 160 : 0;
  return trunks + limbs + recipe.crown.clusters * 80 + crownCore;
}

function storeIterations(iterations) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(iterations));
}

function renderIterations() {
  const list = byId('iterationList');
  list.replaceChildren();
  const entries = loadIterations().filter((entry) => entry.assetId === workingRecipe.id).reverse();
  if (entries.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'field-note';
    empty.textContent = 'No saved builds for this asset yet.';
    list.append(empty);
    return;
  }
  for (const entry of entries) {
    const item = document.createElement('li');
    item.className = 'iteration-item';
    const title = document.createElement('strong');
    title.textContent = `v${entry.revision} · ${entry.recipeHash} · ${entry.triangles.toLocaleString()} tri`;
    const detail = document.createElement('span');
    detail.textContent = entry.note || new Date(entry.createdAt).toLocaleString();
    detail.title = `${new Date(entry.createdAt).toLocaleString()} · ${entry.note || 'No note'}`;
    const restore = document.createElement('button');
    restore.type = 'button';
    restore.textContent = 'Restore';
    restore.addEventListener('click', () => {
      workingRecipe = normaliseRecipe(entry.recipe);
      fillControls(workingRecipe);
      rebuild();
    });
    item.append(title, detail, restore);
    list.append(item);
  }
}

presetSelect.addEventListener('change', () => {
  workingRecipe = normaliseRecipe(SIGNATURE_PRESETS[presetSelect.value]);
  const url = new URL(location.href);
  url.searchParams.set('preset', presetSelect.value);
  history.replaceState(null, '', url);
  byId('presetNote').textContent = presetDescription(presetSelect.value);
  updateReference(presetSelect.value);
  fillControls(workingRecipe);
  frameRequestedView(workingRecipe);
  rebuild();
  renderIterations();
});

byId('exportProfile').addEventListener('change', () => {
  const url = new URL(location.href);
  if (selectedExportProfile() === TREE_EXPORT_PROFILES.COURSE_LOD1) url.searchParams.set('lod', '1');
  else url.searchParams.delete('lod');
  history.replaceState(null, '', url);
  updateExportProfileAvailability(workingRecipe);
  rebuild();
});

const controlIds = [
  'assetId', 'seed', 'heightM', 'trunkCount', 'trunkSpacing', 'baseRadius', 'trunkTipRadius',
  'leaderPersistence', 'clearRatio',
  'trunkLean', 'trunkCurve', 'primaryBranches', 'lowerBranches', 'branchReach', 'branchRise',
  'branchDroop', 'branchWhorls', 'interiorSprays', 'attachmentScatter', 'weightSag',
  'forkSpread', 'outwardBias', 'branchRetention',
  'crownWidth', 'crownDepth', 'crownHeight', 'shoulderPersistence', 'combShootRise', 'sprayThickness',
  'crownOffset', 'clusters', 'needleDensity', 'alphaTest',
  'leaderPadCopies',
  'domeStrength', 'domeEdgeRatio',
  'clusterScale', 'flatness', 'asymmetry',
  'cohesion',
  'coreFill',
  ...EZ_TREE_CONTROL_IDS,
  'leafTipTint', 'roughBarkHeight', 'furrowStrength', 'sprayDroop',
  'leaderCount', 'hierarchyDepth', 'lowerScaffoldFraction', 'continuationBias',
  'planTorsion', 'tipRecovery', 'coverageScale', 'quickCoverageScale', 'windStrength',
];
for (const id of controlIds) {
  byId(id).addEventListener('input', () => {
    if (id === 'coverageScale') byId('quickCoverageScale').value = byId('coverageScale').value;
    if (id === 'quickCoverageScale') byId('coverageScale').value = byId('quickCoverageScale').value;
    if (id === 'alphaTest') byId('leafAlphaTest').value = byId('alphaTest').value;
    if (id === 'leafAlphaTest') byId('alphaTest').value = byId('leafAlphaTest').value;
    const explicitKey = EZ_TREE_EXPLICIT_KEYS[id];
    if (explicitKey) markEzTreeControlExplicit(workingRecipe, explicitKey[0], explicitKey[1]);
    scheduleRebuild();
  });
}
byId('assetId').addEventListener('change', renderIterations);

byId('exportGlb').addEventListener('click', async () => {
  if (!currentBuild) return;
  try {
    setStatus('Encoding modular geometry as binary glTF…');
    const result = await new GLTFExporter().parseAsync(currentBuild.group, {
      binary: true,
      onlyVisible: true,
      includeCustomExtensions: true,
    });
    const profile = selectedExportProfile();
    const suffix = treeExportFileSuffix(profile);
    download(result, `${workingRecipe.id}${suffix}.glb`, 'model/gltf-binary');
    setStatus(`${profile === TREE_EXPORT_PROFILES.COURSE_LOD1 ? 'Course LOD1' : 'Detailed'} GLB exported · export the matching recipe beside it.`);
  } catch (error) {
    setStatus(`GLB export failed: ${error.message}`, true);
  }
});

byId('exportRecipe').addEventListener('click', () => {
  const profile = selectedExportProfile();
  const suffix = treeExportFileSuffix(profile);
  const payload = {
    ...currentBuildRecipe,
    build: {
      lodProfile: profile,
      sourceRecipeHash: recipeHash(workingRecipe),
      recipeHash: recipeHash(currentBuildRecipe),
      triangles: currentBuild?.triangles ?? null,
      drawCalls: currentBuild?.drawCalls ?? null,
      threeRevision: THREE.REVISION,
    },
  };
  download(`${JSON.stringify(payload, null, 2)}\n`, `${workingRecipe.id}${suffix}.recipe.json`, 'application/json');
});

byId('saveIteration').addEventListener('click', () => {
  const iterations = loadIterations();
  const existing = iterations.filter((entry) => entry.assetId === workingRecipe.id);
  const revision = existing.reduce((highest, entry) => Math.max(highest, entry.revision), 0) + 1;
  iterations.push({
    schema: 'ff-tree-architecture-iteration',
    schemaVersion: 1,
    assetId: workingRecipe.id,
    revision,
    createdAt: new Date().toISOString(),
    note: byId('iterationNote').value.trim(),
    recipeHash: recipeHash(workingRecipe),
    triangles: currentBuild?.triangles ?? 0,
    recipe: cloneRecipe(workingRecipe),
  });
  storeIterations(iterations);
  byId('iterationNote').value = '';
  renderIterations();
  setStatus(`Saved ${workingRecipe.id} iteration v${revision}.`);
});

byId('exportLedger').addEventListener('click', () => {
  const entries = loadIterations().filter((entry) => entry.assetId === workingRecipe.id);
  const ledger = {
    schema: 'ff-tree-architecture-ledger',
    schemaVersion: 1,
    assetId: workingRecipe.id,
    exportedAt: new Date().toISOString(),
    iterations: entries,
  };
  download(`${JSON.stringify(ledger, null, 2)}\n`, `${workingRecipe.id}.iterations.json`, 'application/json');
});

function resize() {
  const width = viewer.clientWidth;
  const height = viewer.clientHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / Math.max(height, 1);
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(viewer);
renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});

const matchingPreset = Object.keys(SIGNATURE_PRESETS).find((id) => id === workingRecipe.id)
  ?? 'bonnie-doon-h12-triple-umbrella';
presetSelect.value = matchingPreset;
if (pageParams.get('lod') === '1') byId('exportProfile').value = TREE_EXPORT_PROFILES.COURSE_LOD1;
byId('presetNote').textContent = presetDescription(matchingPreset);
updateReference(matchingPreset);
fillControls(workingRecipe);
updateExportProfileAvailability(workingRecipe);
frameRequestedView(workingRecipe);
resize();
rebuild();
renderIterations();
