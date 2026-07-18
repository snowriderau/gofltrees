const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value)));

const BARK_TEXTURE_TYPES = ['birch', 'oak', 'pine', 'willow'];
const LEAF_TEXTURE_TYPES = ['ash', 'aspen', 'oak', 'pine'];
export const EZ_TREE_EXPLICIT_CONTROLS = Symbol.for('tree-lab.ez-tree-explicit-controls');

function normaliseTint(value, fallback = '#ffffff') {
  if (Number.isInteger(value) && value >= 0 && value <= 0xffffff) {
    return `#${value.toString(16).padStart(6, '0')}`;
  }
  if (typeof value !== 'string') return fallback;
  const compact = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(compact)) return compact;
  if (/^0x[0-9a-f]{6}$/.test(compact)) return `#${compact.slice(2)}`;
  return fallback;
}

function inferTextureTypes(recipe) {
  const identity = `${recipe.species ?? ''} ${recipe.architecture ?? ''} ${recipe.foliage?.type ?? ''}`.toLowerCase();
  if (/pinus|pine|conifer|needle|cypress/.test(identity)) return { bark: 'pine', leaves: 'pine' };
  if (/betula|birch/.test(identity)) return { bark: 'birch', leaves: 'aspen' };
  if (/populus|aspen|cottonwood/.test(identity)) return { bark: 'willow', leaves: 'aspen' };
  if (/fraxinus|\bash\b/.test(identity)) return { bark: 'oak', leaves: 'ash' };
  if (/quercus|\boak\b/.test(identity)) return { bark: 'oak', leaves: 'oak' };
  if (/eucalyptus|corymbia|angophora|gum/.test(identity)) return { bark: 'willow', leaves: 'oak' };
  return { bark: 'oak', leaves: 'oak' };
}

function legacyLeafDefaults(recipe) {
  const architecture = recipe.architecture ?? '';
  const species = recipe.species ?? '';
  const clusterScale = Number(recipe.crown?.clusterScaleM) || 1;
  const terminalScale = Number(recipe.crown?.terminalPadScale) || 1;
  const needleDensity = Number(recipe.crown?.needleDensity) || 390;

  if (['eucalypt-adaptive', 'eucalypt-sympodial', 'eucalypt-irregular-ascending'].includes(architecture)) {
    return { count: 24, start: 0.12, size: 0.42, sizeVariance: 0.22 };
  }
  if (species === 'angophora-costata') {
    return { count: 26, start: 0.1, size: 0.26, sizeVariance: 0.308 };
  }
  if (species === 'ficus-macrophylla') {
    return { count: 56, start: 0.1, size: 0.3, sizeVariance: 0.333 };
  }
  if (architecture === 'cottonwood-decurrent-tiered') {
    return { count: 35, start: 0.08, size: 0.1225, sizeVariance: 0.306 };
  }
  if (/^quercus-/.test(species) || architecture === 'oak-open-grown-arching') {
    const foliageScale = species === 'quercus-lobata' ? 1.03 : (species === 'quercus-virginiana' ? 1.14 : 1.12);
    return {
      count: species === 'quercus-virginiana' ? 24 : 22,
      start: 0,
      size: clusterScale * foliageScale * terminalScale * 1.18 * 0.1775,
      sizeVariance: 0.32,
    };
  }
  if (architecture === 'coastal-cypress-flagged') {
    return { count: 48, start: 0.08, size: 0.35, sizeVariance: 0.257 };
  }
  if (architecture === 'scots-pine-decayed-whorls') {
    return {
      count: Math.round(clamp(Math.round(needleDensity / 17), 24, 40)),
      start: 0.62,
      size: clusterScale * 1.08 * 0.4,
      sizeVariance: 0.3,
    };
  }
  if (architecture === 'stone-pine-whorled') {
    const terminals = Math.max(1, Number(recipe.trunk?.count) || 1) * (
      (Number(recipe.crown?.leaderPadCopies) || 1)
      + (Number(recipe.branches?.primaryPerTrunk) || 1) * (2 + (Number(recipe.branches?.interiorSprays) || 0))
    );
    return {
      count: Math.max(1, Math.round((Number(recipe.crown?.clusters) || terminals) / (terminals * 0.68))),
      start: 0,
      size: clusterScale * terminalScale * 0.95,
      sizeVariance: 0.1,
    };
  }
  const terminals = Math.max(1, Number(recipe.trunk?.count) || 1) * (
    1 + (Number(recipe.branches?.primaryPerTrunk) || 1)
      + (recipe.crown?.includeLowerPads ? (Number(recipe.branches?.lowerPerTrunk) || 0) : 0)
  );
  return {
    count: Math.max(1, Math.round((Number(recipe.crown?.clusters) || terminals) / terminals)),
    start: 0,
    size: clusterScale * (recipe.crown?.distributionMode === 'branch-tip-pads' ? terminalScale * 0.95 : 1),
    sizeVariance: recipe.crown?.distributionMode === 'branch-tip-pads' ? 0.1 : 0.25,
  };
}

function explicitControlKeys(recipe) {
  const previous = recipe?.[EZ_TREE_EXPLICIT_CONTROLS];
  return {
    bark: [...(previous?.bark ?? Object.keys(recipe?.bark ?? {}))],
    leaves: [...(previous?.leaves ?? Object.keys(recipe?.leaves ?? {}))],
  };
}

function attachExplicitControlKeys(recipe, keys) {
  Object.defineProperty(recipe, EZ_TREE_EXPLICIT_CONTROLS, {
    value: { bark: [...keys.bark], leaves: [...keys.leaves] },
    enumerable: false,
    configurable: true,
  });
  return recipe;
}

export function markEzTreeControlExplicit(recipe, group, key) {
  if (!['bark', 'leaves'].includes(group)) return recipe;
  const keys = explicitControlKeys(recipe);
  if (!keys[group].includes(key)) keys[group].push(key);
  return attachExplicitControlKeys(recipe, keys);
}

export const SIGNATURE_PRESETS = {
  'bonnie-doon-h4-twin-umbrella': {
    schema: 'ff-tree-architecture',
    schemaVersion: 1,
    id: 'bonnie-doon-h4-twin-umbrella',
    label: 'Bonnie Doon H4 · twin umbrella',
    seed: 4104,
    architecture: 'stone-pine-whorled',
    species: 'pinus-pinea',
    heightM: 17.5,
    trunk: {
      count: 2,
      spacingM: 2.5,
      baseRadiusM: 0.42,
      lean: 0.14,
      curve: 0.34,
      clearRatio: 0.46,
    },
    branches: {
      primaryPerTrunk: 10,
      lowerPerTrunk: 2,
      reach: 1.02,
      rise: 0.1,
      droop: 0.11,
      whorls: 3,
      interiorSprays: 2,
      attachmentScatterM: 1.1,
      weightSag: 0.18,
      forkSpread: 0.36,
      outwardBias: 0.44,
    },
    crown: {
      widthM: 20.4,
      depthM: 14.6,
      heightM: 7.2,
      offsetXM: -1,
      flatness: 0.68,
      asymmetry: 0.32,
      cohesion: 0.78,
      coreFill: 0.15,
      foliageMode: 'hybrid-cards',
      distributionMode: 'branch-tip-pads',
      terminalPadScale: 1.32,
      terminalPadAspect: 0.68,
      leaderPadScale: 1.18,
      leaderPadCopies: 4,
      terminalPadYMode: 'dome-profile',
      domeStrength: 0.84,
      domeEdgeRatio: 0.42,
      includeLowerPads: false,
      clusters: 400,
      clusterScaleM: 1.46,
      needleDensity: 540,
      alphaTest: 0.2,
    },
    materials: { bark: '#77634b', foliage: '#1d3825', foliageTip: '#365234' },
    leaves: {
      type: 'pine', tint: '#cbd7c0', billboard: 'double', angle: 0, count: 6,
      start: 0, size: 1.83, sizeVariance: 0.1, alphaTest: 0.2, roundedNormals: true,
    },
  },
  'bonnie-doon-h12-triple-umbrella': {
    schema: 'ff-tree-architecture',
    schemaVersion: 1,
    id: 'bonnie-doon-h12-triple-umbrella',
    label: 'Bonnie Doon H12 · triple umbrella',
    seed: 1203,
    architecture: 'stone-pine-whorled',
    species: 'pinus-pinea',
    heightM: 21.5,
    trunk: {
      count: 3,
      spacingM: 2.4,
      baseRadiusM: 0.39,
      lean: 0.1,
      curve: 0.23,
      clearRatio: 0.49,
    },
    branches: {
      primaryPerTrunk: 8,
      lowerPerTrunk: 1,
      reach: 0.82,
      rise: 0.15,
      droop: 0.07,
      whorls: 3,
      interiorSprays: 0,
      attachmentScatterM: 0,
      weightSag: 0,
      forkSpread: 0.28,
      outwardBias: 0.52,
    },
    crown: {
      widthM: 13.8,
      depthM: 8.4,
      heightM: 8.6,
      offsetXM: 0.2,
      flatness: 0.46,
      asymmetry: 0.12,
      cohesion: 0.9,
      coreFill: 0.25,
      foliageMode: 'hybrid-cards',
      distributionMode: 'branch-tip-pads',
      terminalPadScale: 1.4,
      terminalPadAspect: 0.76,
      leaderPadScale: 1.18,
      leaderPadCopies: 1,
      terminalPadYMode: 'endpoint-relative',
      domeStrength: 0,
      domeEdgeRatio: 0.42,
      includeLowerPads: false,
      clusters: 105,
      clusterScaleM: 1.72,
      needleDensity: 390,
      alphaTest: 0.3,
    },
    materials: { bark: '#76513a', foliage: '#34492c', foliageTip: '#617149' },
    leaves: {
      type: 'pine', tint: '#c3cfb8', billboard: 'double', angle: 0, count: 3,
      start: 0, size: 2.29, sizeVariance: 0.1, alphaTest: 0.3, roundedNormals: true,
    },
  },
  'stone-pine-mature-single': {
    schema: 'ff-tree-architecture',
    schemaVersion: 1,
    id: 'stone-pine-mature-single',
    label: 'Stone Pine · mature single umbrella',
    seed: 1847,
    architecture: 'stone-pine-whorled',
    species: 'pinus-pinea',
    heightM: 18.5,
    trunk: {
      count: 1,
      spacingM: 0,
      baseRadiusM: 0.48,
      lean: 0.05,
      curve: 0.2,
      clearRatio: 0.43,
    },
    branches: {
      primaryPerTrunk: 12,
      lowerPerTrunk: 1,
      reach: 1,
      rise: 0.1,
      droop: 0.14,
      whorls: 4,
      interiorSprays: 2,
      attachmentScatterM: 1.3,
      weightSag: 0.2,
      forkSpread: 0.34,
      outwardBias: 0,
    },
    crown: {
      widthM: 16.5,
      depthM: 13.8,
      heightM: 7.8,
      offsetXM: 0,
      flatness: 0.56,
      asymmetry: 0.08,
      cohesion: 0.88,
      coreFill: 0.12,
      foliageMode: 'hybrid-cards',
      distributionMode: 'branch-tip-pads',
      terminalPadScale: 1.28,
      terminalPadAspect: 0.68,
      leaderPadScale: 1.2,
      leaderPadCopies: 5,
      terminalPadYMode: 'dome-profile',
      domeStrength: 0.9,
      domeEdgeRatio: 0.4,
      includeLowerPads: false,
      clusters: 340,
      clusterScaleM: 1.42,
      needleDensity: 560,
      alphaTest: 0.2,
    },
    materials: { bark: '#735d45', foliage: '#1e3926', foliageTip: '#385537' },
  },
  'stone-pine-coastal-windswept': {
    schema: 'ff-tree-architecture',
    schemaVersion: 1,
    id: 'stone-pine-coastal-windswept',
    label: 'Stone Pine · coastal windswept',
    seed: 2909,
    architecture: 'stone-pine-whorled',
    species: 'pinus-pinea',
    heightM: 15.5,
    trunk: {
      count: 1,
      spacingM: 0,
      baseRadiusM: 0.46,
      lean: 0.2,
      curve: 0.55,
      clearRatio: 0.38,
    },
    branches: {
      primaryPerTrunk: 11,
      lowerPerTrunk: 2,
      reach: 1.04,
      rise: 0.06,
      droop: 0.2,
      whorls: 3,
      interiorSprays: 2,
      attachmentScatterM: 1.5,
      weightSag: 0.25,
      forkSpread: 0.4,
      outwardBias: 0,
    },
    crown: {
      widthM: 15.8,
      depthM: 10.2,
      heightM: 6.8,
      offsetXM: 3.2,
      flatness: 0.7,
      asymmetry: 0.46,
      cohesion: 0.7,
      coreFill: 0.08,
      foliageMode: 'hybrid-cards',
      distributionMode: 'branch-tip-pads',
      terminalPadScale: 1.24,
      terminalPadAspect: 0.64,
      leaderPadScale: 1.08,
      leaderPadCopies: 3,
      terminalPadYMode: 'dome-profile',
      domeStrength: 0.66,
      domeEdgeRatio: 0.34,
      includeLowerPads: false,
      clusters: 300,
      clusterScaleM: 1.36,
      needleDensity: 530,
      alphaTest: 0.21,
    },
    materials: { bark: '#705740', foliage: '#203b29', foliageTip: '#3a5638' },
  },
  'river-red-gum-mature-fairway': {
    schema: 'tree-architecture-lab', schemaVersion: 2,
    id: 'river-red-gum-mature-fairway', label: 'River Red Gum · mature fairway landmark',
    seed: 26731, architecture: 'eucalypt-adaptive', species: 'eucalyptus-camaldulensis', heightM: 28,
    trunk: {
      count: 1, spacingM: 0, baseRadiusM: 1.05, tipRadiusRatio: 0.2,
      lean: 0.045, curve: 0.28, clearRatio: 0.293,
      leaderPersistence: 0.38, codominantLeaders: 3,
    },
    branches: {
      primaryPerTrunk: 9, lowerPerTrunk: 2, reach: 1.02, rise: 0.16, droop: 0.2,
      whorls: 1, branchRetention: 0.8, interiorSprays: 2, attachmentScatterM: 3, weightSag: 0.31,
      forkSpread: 0.48, outwardBias: 0, hierarchyDepth: 3, continuationBias: 0.68,
      tipRecovery: 0.38, torsion: 0.24, attachmentBandM: [6.4, 15.2],
    },
    crown: {
      widthM: 27, depthM: 24, heightM: 21.5, offsetXM: -0.6, flatness: 0.18,
      shoulderPersistence: 0.9,
      asymmetry: 0.24, cohesion: 0.48, coreFill: 0, foliageMode: 'leaf-spray-cards',
      distributionMode: 'hierarchical-twigs', terminalPadScale: 0.48, terminalPadAspect: 1.16,
      leaderPadScale: 0.72, leaderPadCopies: 1, terminalPadYMode: 'endpoint-relative',
      domeStrength: 0, domeEdgeRatio: 0.42, includeLowerPads: true, clusters: 320,
      clusterScaleM: 1.18, needleDensity: 360, alphaTest: 0.24, coverageScale: 1,
    },
    foliage: { type: 'broadleaf-sprays', leafShape: 'lanceolate-falcate', sprayDroop: 0.72 },
    bark: {
      type: 'willow', tint: '#b8ad9b', flatShading: false, textured: false,
      roughBarkHeight: 0.2, furrowStrength: 0.58, textureScale: { x: 1, y: 1 },
    },
    leaves: {
      type: 'oak', tint: '#526451', billboard: 'double', angle: 0, count: 24,
      start: 0.16, size: 0.54, sizeVariance: 0.25, alphaTest: 0, roundedNormals: true,
    },
    materials: { bark: '#d1c7b2', foliage: '#526451', foliageTip: '#74806a' },
  },
  'spotted-gum-mature-course': {
    schema: 'tree-architecture-lab', schemaVersion: 2,
    id: 'spotted-gum-mature-course', label: 'Spotted Gum · mature course tree',
    seed: 27183, architecture: 'eucalypt-adaptive', species: 'corymbia-maculata', heightM: 26,
    trunk: {
      count: 1, spacingM: 0, baseRadiusM: 0.48, tipRadiusRatio: 0.14,
      lean: 0.025, curve: 0.14, clearRatio: 0.48,
      leaderPersistence: 0.86, codominantLeaders: 2,
    },
    branches: {
      primaryPerTrunk: 11, lowerPerTrunk: 2, reach: 0.92, rise: 0.28, droop: 0.13,
      whorls: 1, branchRetention: 0.84, interiorSprays: 2, attachmentScatterM: 2.8, weightSag: 0.15,
      forkSpread: 0.31, outwardBias: 0, hierarchyDepth: 3, continuationBias: 0.74,
      tipRecovery: 0.32, torsion: 0.18, attachmentBandM: [7.3, 15.8],
    },
    crown: {
      widthM: 14.5, depthM: 12.5, heightM: 18, offsetXM: 0.25, flatness: 0.18,
      shoulderPersistence: 0.82,
      asymmetry: 0.16, cohesion: 0.58, coreFill: 0.06, foliageMode: 'leaf-spray-cards',
      distributionMode: 'hierarchical-twigs', terminalPadScale: 0.74, terminalPadAspect: 0.62,
      leaderPadScale: 0.82, leaderPadCopies: 3, terminalPadYMode: 'endpoint-relative',
      domeStrength: 0.18, domeEdgeRatio: 0.34, includeLowerPads: true, clusters: 440,
      clusterScaleM: 0.92, needleDensity: 330, alphaTest: 0.2, coverageScale: 1,
    },
    foliage: { type: 'broadleaf-sprays', leafShape: 'lanceolate-falcate', sprayDroop: 0.38 },
    bark: {
      type: 'willow', tint: '#bcb29f', flatShading: false, textured: false,
      roughBarkHeight: 0.02, furrowStrength: 0.06, textureScale: { x: 1, y: 1 },
    },
    leaves: {
      type: 'oak', tint: '#34463a', billboard: 'double', angle: 0, count: 24,
      start: 0.16, size: 0.5, sizeVariance: 0.24, alphaTest: 0, roundedNormals: true,
    },
    materials: { bark: '#aaa08f', foliage: '#34463a', foliageTip: '#66705a' },
  },
  'blackbutt-open-grown-broad-draft': {
    schema: 'tree-architecture-lab', schemaVersion: 2,
    id: 'blackbutt-open-grown-broad-draft', label: 'Blackbutt-labelled gum · broad open-grown draft',
    seed: 31841, architecture: 'eucalypt-adaptive', species: 'eucalyptus-pilularis-unverified', heightM: 32,
    trunk: {
      count: 1, spacingM: 0, baseRadiusM: 0.7, tipRadiusRatio: 0.1,
      lean: 0.012, curve: 0.18, clearRatio: 0.35,
      leaderPersistence: 0.44, codominantLeaders: 4,
    },
    branches: {
      primaryPerTrunk: 14, lowerPerTrunk: 2, reach: 0.77, rise: 0.55, droop: 0.12,
      whorls: 1, branchRetention: 0.9, interiorSprays: 0, attachmentScatterM: 1.8,
      weightSag: 0.18, forkSpread: 0.5, outwardBias: 0, hierarchyDepth: 3,
      continuationBias: 0.72, tipRecovery: 0.42, torsion: 0.28,
    },
    crown: {
      widthM: 26.9, depthM: 18.5, heightM: 27.2, offsetXM: -0.25,
      shoulderPersistence: 0.72, asymmetry: 0.38, flatness: 0, cohesion: 0,
      coreFill: 0, foliageMode: 'leaf-spray-cards', distributionMode: 'hierarchical-twigs',
      clusters: 220, clusterScaleM: 0.9, needleDensity: 320, alphaTest: 0.2,
      coverageScale: 1.8,
    },
    foliage: { type: 'broadleaf-sprays', leafShape: 'lanceolate-falcate', sprayDroop: 0.52 },
    bark: {
      type: 'willow', tint: '#a99d8c', flatShading: false, textured: false,
      roughBarkHeight: 0.34, furrowStrength: 0.62, textureScale: { x: 1, y: 1 },
    },
    leaves: {
      type: 'oak', tint: '#566650', billboard: 'double', angle: 0, count: 40,
      start: 0.1, size: 0.38, sizeVariance: 0.28, alphaTest: 0, roundedNormals: true,
    },
    materials: { bark: '#a99d8c', foliage: '#566650', foliageTip: '#83906e' },
    provenance: {
      identificationConfidence: 0.42, architectureConfidence: 0.78, scaleConfidence: 0.2,
      evidenceMode: 'user-supplied-single-view-signature-draft', rightsStatus: 'research-only-source-unknown',
      referenceSha256: '48e94339a67d993df254ce1ac7578413efdeab566fab6c491afeb8d59107d455',
      viewRole: 'signature-front', heightMAuthored: true, groundVisible: true, rearStructureKnown: false,
      evidenceViews: ['signature-front'], unsupportedViews: ['side', 'top', 'right-crown-edge'],
      localReference: '/local-references/gum-blackbutt-broad.jpg',
      referenceTarget: 'Target · broad open-grown gum; Blackbutt identity is a filename/user claim',
    },
  },
  'blackbutt-thin-tall-draft': {
    schema: 'tree-architecture-lab', schemaVersion: 2,
    id: 'blackbutt-thin-tall-draft', label: 'Blackbutt-labelled gum · thin tall vase draft',
    seed: 31843, architecture: 'eucalypt-adaptive', species: 'eucalyptus-pilularis-unverified', heightM: 42,
    trunk: {
      count: 1, spacingM: 0, baseRadiusM: 0.78, tipRadiusRatio: 0.08,
      lean: 0.008, curve: 0.08, clearRatio: 0.377,
      leaderPersistence: 0.7, codominantLeaders: 5,
    },
    branches: {
      primaryPerTrunk: 14, lowerPerTrunk: 1, reach: 0.88, rise: 0.88, droop: 0.05,
      whorls: 1, branchRetention: 0.9, interiorSprays: 0, attachmentScatterM: 1.2,
      weightSag: 0.1, forkSpread: 0.4, outwardBias: 0, hierarchyDepth: 3,
      continuationBias: 0.82, tipRecovery: 0.5, torsion: 0.12,
    },
    crown: {
      widthM: 25.9, depthM: 17, heightM: 25.5, offsetXM: 0.9,
      shoulderPersistence: 0.58, asymmetry: 0.24, flatness: 0, cohesion: 0,
      coreFill: 0, foliageMode: 'leaf-spray-cards', distributionMode: 'hierarchical-twigs',
      clusters: 210, clusterScaleM: 0.9, needleDensity: 300, alphaTest: 0.2,
      coverageScale: 1.5,
    },
    foliage: { type: 'broadleaf-sprays', leafShape: 'lanceolate-falcate', sprayDroop: 0.45 },
    bark: {
      type: 'willow', tint: '#b7aa96', flatShading: false, textured: false,
      roughBarkHeight: 0.42, furrowStrength: 0.66, textureScale: { x: 1, y: 1 },
    },
    leaves: {
      type: 'oak', tint: '#405744', billboard: 'double', angle: 0, count: 44,
      start: 0.11, size: 0.36, sizeVariance: 0.24, alphaTest: 0, roundedNormals: true,
    },
    materials: { bark: '#b7aa96', foliage: '#405744', foliageTip: '#72836a' },
    provenance: {
      identificationConfidence: 0.48, architectureConfidence: 0.86, scaleConfidence: 0.2,
      evidenceMode: 'user-supplied-single-view-signature-draft', rightsStatus: 'research-only-source-unknown',
      referenceSha256: '1a27c051c59dd6c3964625c1b8d58fd8da24d7b192968942b7a8552327542a9d',
      viewRole: 'signature-front', heightMAuthored: true, groundVisible: true, rearStructureKnown: false,
      evidenceViews: ['signature-front'], unsupportedViews: ['side', 'top'],
      localReference: '/local-references/gum-blackbutt-thin-tall.jpg',
      referenceTarget: 'Target · thin tall gum with rough lower stocking and pale ascending axes',
    },
  },
  'spotted-gum-mature-signature-draft': {
    schema: 'tree-architecture-lab', schemaVersion: 2,
    id: 'spotted-gum-mature-signature-draft', label: 'Spotted Gum-labelled · mature broad shoulder draft',
    seed: 31847, architecture: 'eucalypt-adaptive', species: 'corymbia-maculata-unverified', heightM: 35,
    trunk: {
      count: 1, spacingM: 0, baseRadiusM: 0.77, tipRadiusRatio: 0.08,
      lean: 0.004, curve: 0.07, clearRatio: 0.314,
      leaderPersistence: 0.5, codominantLeaders: 2,
    },
    branches: {
      primaryPerTrunk: 14, lowerPerTrunk: 0, reach: 1, rise: 0.08, droop: 0.18,
      whorls: 1, branchRetention: 0.86, interiorSprays: 0, attachmentScatterM: 2,
      weightSag: 0.3, forkSpread: 0.48, outwardBias: 0, hierarchyDepth: 3,
      continuationBias: 0.68, tipRecovery: 0.42, torsion: 0.32,
    },
    crown: {
      widthM: 25.5, depthM: 18.5, heightM: 21.2, offsetXM: 0,
      shoulderPersistence: 0.94, asymmetry: 0.36, flatness: 0, cohesion: 0,
      coreFill: 0, foliageMode: 'leaf-spray-cards', distributionMode: 'hierarchical-twigs',
      clusters: 220, clusterScaleM: 1.1, needleDensity: 300, alphaTest: 0.2,
      coverageScale: 1.6,
    },
    foliage: { type: 'broadleaf-sprays', leafShape: 'lanceolate-falcate', sprayDroop: 0.62 },
    bark: {
      type: 'willow', tint: '#b9b2a4', flatShading: false, textured: false,
      roughBarkHeight: 0.01, furrowStrength: 0.05, textureScale: { x: 1, y: 1 },
    },
    leaves: {
      type: 'oak', tint: '#455445', billboard: 'double', angle: 0, count: 38,
      start: 0.1, size: 0.4, sizeVariance: 0.27, alphaTest: 0, roundedNormals: true,
    },
    materials: { bark: '#b9b2a4', foliage: '#455445', foliageTip: '#75806a' },
    provenance: {
      identificationConfidence: 0.52, architectureConfidence: 0.86, scaleConfidence: 0.2,
      evidenceMode: 'user-supplied-single-view-signature-draft', rightsStatus: 'research-only-source-unknown',
      referenceSha256: 'e901be2f7585c5b1159b9d6406735911c44d1a152ebe686ff9734d162330195b',
      viewRole: 'signature-front', heightMAuthored: true, groundVisible: true, rearStructureKnown: false,
      evidenceViews: ['signature-front'], unsupportedViews: ['side', 'top', 'left-crown-edge'],
      localReference: '/local-references/gum-mature-spotted.jpg',
      referenceTarget: 'Target · mature smooth-barked gum with high broad loaded crown',
    },
  },
  'young-red-spotted-gum-signature-draft': {
    schema: 'tree-architecture-lab', schemaVersion: 2,
    id: 'young-red-spotted-gum-signature-draft', label: 'Young red/spotted-gum-labelled · upright draft',
    seed: 31849, architecture: 'eucalypt-adaptive', species: 'eucalypt-red-spotted-unverified', heightM: 18,
    trunk: {
      count: 1, spacingM: 0, baseRadiusM: 0.3, tipRadiusRatio: 0.04,
      lean: 0.002, curve: 0.035, clearRatio: 0.36,
      leaderPersistence: 0.98, codominantLeaders: 1,
    },
    branches: {
      primaryPerTrunk: 14, lowerPerTrunk: 0, reach: 0.65, rise: 0.78, droop: 0.02,
      whorls: 1, branchRetention: 1, interiorSprays: 0, attachmentScatterM: 0.4,
      weightSag: 0.04, forkSpread: 0.3, outwardBias: 0, hierarchyDepth: 3,
      continuationBias: 0.88, tipRecovery: 0.5, torsion: 0.08,
    },
    crown: {
      widthM: 8.4, depthM: 6.6, heightM: 13.5, offsetXM: 0,
      shoulderPersistence: 0.05, asymmetry: 0.1, flatness: 0, cohesion: 0,
      coreFill: 0, foliageMode: 'leaf-spray-cards', distributionMode: 'hierarchical-twigs',
      clusters: 190, clusterScaleM: 0.7, needleDensity: 320, alphaTest: 0.2,
      coverageScale: 1.8,
    },
    foliage: { type: 'broadleaf-sprays', leafShape: 'lanceolate-falcate', sprayDroop: 0.32 },
    bark: {
      type: 'willow', tint: '#b9b19f', flatShading: false, textured: false,
      roughBarkHeight: 0.05, furrowStrength: 0.12, textureScale: { x: 1, y: 1 },
    },
    leaves: {
      type: 'oak', tint: '#5f704b', billboard: 'double', angle: 0, count: 50,
      start: 0.08, size: 0.28, sizeVariance: 0.2, alphaTest: 0, roundedNormals: true,
    },
    materials: { bark: '#b9b19f', foliage: '#5f704b', foliageTip: '#8a9667' },
    provenance: {
      identificationConfidence: 0.25, architectureConfidence: 0.58, scaleConfidence: 0.12,
      evidenceMode: 'user-supplied-cropped-signature-draft', rightsStatus: 'research-only-source-unknown',
      referenceSha256: '59cd198dc042d16d094dbf4aa036a82b1db12735f2116d6c2d6c0fcc42b00890',
      viewRole: 'cropped-signature-front', heightMAuthored: true, groundVisible: false, rearStructureKnown: false,
      evidenceViews: ['cropped-signature-front'], unsupportedViews: ['apex', 'ground-contact', 'side', 'top', 'crown-edges'],
      localReference: '/local-references/gum-young-red-spotted.jpeg',
      referenceTarget: 'Target · central young upright gum only; adjacent trees are excluded',
    },
  },
  'smooth-barked-apple-open-grown': {
    schema: 'tree-architecture-lab', schemaVersion: 2,
    id: 'smooth-barked-apple-open-grown', label: 'Smooth-barked Apple · mature open-grown',
    seed: 1788, architecture: 'broadleaf-sympodial', species: 'angophora-costata', heightM: 21,
    trunk: { count: 3, spacingM: 0.65, baseRadiusM: 0.66, lean: 0.16, curve: 0.62, clearRatio: 0.09 },
    branches: {
      primaryPerTrunk: 4, lowerPerTrunk: 1, reach: 1.14, rise: 0.08, droop: 0.3,
      whorls: 1, interiorSprays: 2, attachmentScatterM: 3, weightSag: 0.35,
      forkSpread: 0.54, outwardBias: 0.18,
    },
    crown: {
      widthM: 25.5, depthM: 19, heightM: 16.8, offsetXM: -2.2, flatness: 0.3,
      asymmetry: 0.32, cohesion: 0.52, coreFill: 0.08, foliageMode: 'leaf-spray-cards',
      distributionMode: 'hierarchical-twigs', terminalPadScale: 0.86, terminalPadAspect: 0.78,
      leaderPadScale: 0.8, leaderPadCopies: 1, terminalPadYMode: 'endpoint-relative',
      domeStrength: 0, domeEdgeRatio: 0.42, includeLowerPads: true, clusters: 680,
      clusterScaleM: 1.28, needleDensity: 420, alphaTest: 0.24,
    },
    architectureParameters: {
      sharedBase: true, primaryPerTree: 11, attachmentBandM: [1.5, 7.5], branchOrders: 4,
      continuationBias: 0.7, planTorsion: 0.42, terminalRecovery: 0.28,
    },
    foliage: { type: 'broadleaf-sprays', leafShape: 'lanceolate-falcate', sprayDroop: 0.22 },
    materials: { bark: '#b9aaa0', foliage: '#294a31', foliageTip: '#9a633c' },
  },
  'moreton-bay-fig-mature-course': {
    schema: 'tree-architecture-lab', schemaVersion: 2,
    id: 'moreton-bay-fig-mature-course', label: 'Moreton Bay Fig · mature course landmark',
    seed: 1887, architecture: 'banyan-sympodial', species: 'ficus-macrophylla', heightM: 24,
    trunk: { count: 4, spacingM: 0.55, baseRadiusM: 1.18, lean: 0.12, curve: 0.56, clearRatio: 0.12 },
    branches: {
      primaryPerTrunk: 4, lowerPerTrunk: 1, reach: 1.2, rise: 0.1, droop: 0.27,
      whorls: 1, interiorSprays: 2, attachmentScatterM: 2.7, weightSag: 0.38,
      forkSpread: 0.56, outwardBias: 0.18,
    },
    crown: {
      widthM: 31, depthM: 27.5, heightM: 18.5, offsetXM: -0.8, flatness: 0.24,
      asymmetry: 0.2, cohesion: 0.88, coreFill: 0.3, foliageMode: 'broadleaf-twig-sprays',
      distributionMode: 'branch-order-endpoints', terminalPadScale: 1.02, terminalPadAspect: 0.82,
      leaderPadScale: 1.06, leaderPadCopies: 2, terminalPadYMode: 'endpoint-relative',
      domeStrength: 0.54, domeEdgeRatio: 0.34, includeLowerPads: true, clusters: 800,
      clusterScaleM: 1.62, needleDensity: 620, alphaTest: 0.18,
    },
    architectureParameters: {
      sharedBase: true, firstForkHeightM: 2.8, primaryPerTree: 13, branchOrders: 4,
      continuationBias: 0.64, planTorsion: 0.34, midspanSag: 0.36, terminalRecovery: 0.3,
      attachmentBandM: [2.4, 7.8],
    },
    roots: { buttressCount: 9, buttressPlateRadiusM: 6.4 },
    foliage: { type: 'broadleaf-sprays', leafShape: 'elliptic', sprayDroop: 0.12 },
    materials: { bark: '#675f52', foliage: '#183a27', foliageTip: '#386047' },
  },
  'diablo-h18-mature-valley-oak': {
    schema: 'tree-architecture-lab', schemaVersion: 2,
    id: 'diablo-h18-mature-valley-oak', label: 'Diablo H18 · mature oak (probable Valley oak)',
    seed: 181915, architecture: 'oak-open-grown-arching', species: 'quercus-lobata', heightM: 23,
    trunk: { count: 1, spacingM: 0, baseRadiusM: 0.82, lean: 0.035, curve: 0.18, clearRatio: 0.28 },
    branches: {
      primaryPerTrunk: 9, lowerPerTrunk: 2, reach: 1.02, rise: 0.24, droop: 0.26,
      whorls: 1, interiorSprays: 2, attachmentScatterM: 3, weightSag: 0.32,
      forkSpread: 0.44, outwardBias: 0, branchOrders: 4, continuationBias: 0.7,
      tipRecovery: 0.22, torsion: 0.2, attachmentBandM: [5.8, 10],
    },
    crown: {
      widthM: 21, depthM: 17.8, heightM: 17.2, offsetXM: -0.65, flatness: 0.22,
      asymmetry: 0.2, cohesion: 0.42, coreFill: 0, foliageMode: 'broadleaf-twig-sprays',
      distributionMode: 'branch-order-endpoints', terminalPadScale: 0.72, terminalPadAspect: 0.7,
      leaderPadScale: 0.78, leaderPadCopies: 1, terminalPadYMode: 'endpoint-relative',
      domeStrength: 0, domeEdgeRatio: 0.42, includeLowerPads: true, clusters: 680,
      clusterScaleM: 1.05, needleDensity: 480, alphaTest: 0.2,
    },
    foliage: { type: 'broadleaf-sprays', leafShape: 'deciduous-lobed-broadleaf', sprayDroop: 0.18 },
    materials: { bark: '#706a60', foliage: '#3f5134', foliageTip: '#6d7b52' },
  },
  'plains-cottonwood-mature-open': {
    schema: 'tree-architecture-lab', schemaVersion: 2,
    id: 'plains-cottonwood-mature-open', label: 'Plains Cottonwood · mature open course tree',
    seed: 12157, architecture: 'cottonwood-decurrent-tiered', species: 'populus-deltoides', heightM: 24,
    trunk: { count: 1, spacingM: 0, baseRadiusM: 0.58, lean: 0.045, curve: 0.18, clearRatio: 0.18 },
    branches: {
      primaryPerTrunk: 10, lowerPerTrunk: 2, reach: 0.94, rise: 0.32, droop: 0.16,
      whorls: 1, interiorSprays: 2, attachmentScatterM: 3, weightSag: 0.2,
      forkSpread: 0.38, outwardBias: 0, branchOrders: 4, continuationBias: 0.72,
      tipRecovery: 0.31, planTorsion: 0.24, attachmentBandM: [4.3, 13.9],
    },
    crown: {
      widthM: 17.5, depthM: 14.5, heightM: 19, offsetXM: 0.2, flatness: 0.14,
      asymmetry: 0.18, cohesion: 0.61, coreFill: 0, foliageMode: 'broadleaf-twig-sprays',
      distributionMode: 'branch-order-endpoints', terminalPadScale: 0.68, terminalPadAspect: 0.78,
      leaderPadScale: 0.84, leaderPadCopies: 1, terminalPadYMode: 'dome-profile',
      domeStrength: 0.6, domeEdgeRatio: 0.55, includeLowerPads: true, clusters: 680,
      coverageScale: 1.35, clusterScaleM: 0.86, needleDensity: 460, alphaTest: 0.18,
    },
    foliage: { type: 'broadleaf-twig-sprays', leafShape: 'deltoid-serrate', sprayDroop: 0.08 },
    materials: { bark: '#625f58', foliage: '#40583a', foliageTip: '#68765a' },
    leaves: {
      type: 'aspen', tint: '#c7d2b8', billboard: 'double', angle: 0, count: 35,
      start: 0.08, size: 0.1225, sizeVariance: 0.31, alphaTest: 0.18, roundedNormals: true,
    },
  },
  'english-oak-mature-open-course': {
    schema: 'tree-architecture-lab', schemaVersion: 2,
    id: 'english-oak-mature-open-course', label: 'English Oak · mature open-grown course tree',
    seed: 51787, architecture: 'broadleaf-sympodial', formProfile: 'quercus-robur-open-grown',
    species: 'quercus-robur', heightM: 22,
    trunk: { count: 1, spacingM: 0, baseRadiusM: 0.92, lean: 0.035, curve: 0.16, clearRatio: 0.12, codominantLeaders: 4 },
    branches: {
      primaryPerTrunk: 9, lowerPerTrunk: 3, reach: 1.08, rise: 0.3, droop: 0.14,
      whorls: 1, interiorSprays: 2, attachmentScatterM: 4.8, weightSag: 0.27,
      forkSpread: 0.55, outwardBias: 0.16, hierarchyDepth: 4, continuationBias: 0.66,
      tipRecovery: 0.54, torsion: 0.31, attachmentBandM: [2.6, 7.5],
    },
    crown: {
      widthM: 24, depthM: 21, heightM: 18.6, offsetXM: -0.35, flatness: 0.25,
      asymmetry: 0.27, cohesion: 0.69, coreFill: 0.18, foliageMode: 'broadleaf-twig-sprays',
      distributionMode: 'branch-order-endpoints', terminalPadScale: 0.72, terminalPadAspect: 0.88,
      leaderPadScale: 0.68, leaderPadCopies: 1, terminalPadYMode: 'endpoint-relative',
      domeStrength: 0.62, domeEdgeRatio: 0.76, includeLowerPads: true, clusters: 760,
      clusterScaleM: 1.05, needleDensity: 600, alphaTest: 0.28,
    },
    foliage: { type: 'broadleaf-sprays', leafShape: 'deciduous-lobed-broadleaf', sprayDroop: 0.12 },
    materials: { bark: '#625c51', foliage: '#31452c', foliageTip: '#617348' },
  },
  'tpc-sawgrass-17-tree-island-live-oak': {
    schema: 'tree-architecture-lab', schemaVersion: 2,
    id: 'tpc-sawgrass-17-tree-island-live-oak', label: 'TPC Sawgrass 17 · Tree Island live oak',
    seed: 171982, architecture: 'broadleaf-sympodial', formProfile: 'maintained-island-live-oak',
    species: 'quercus-virginiana', heightM: 17.3,
    trunk: { count: 1, spacingM: 0, baseRadiusM: 0.74, lean: 0.025, curve: 0.18, clearRatio: 0.27, codominantLeaders: 3 },
    branches: {
      primaryPerTrunk: 8, lowerPerTrunk: 2, reach: 1.08, rise: 0.29, droop: 0.18,
      whorls: 1, interiorSprays: 2, attachmentScatterM: 2.25, weightSag: 0.34,
      forkSpread: 0.54, outwardBias: 0.06, hierarchyDepth: 4, continuationBias: 0.67,
      tipRecovery: 0.43, torsion: 0.27, attachmentBandM: [4.2, 8.6],
    },
    crown: {
      widthM: 19.2, depthM: 16.8, heightM: 13.4, offsetXM: 0.55, flatness: 0.31,
      asymmetry: 0.19, cohesion: 0.76, coreFill: 0.42, foliageMode: 'broadleaf-twig-sprays',
      distributionMode: 'branch-order-endpoints', terminalPadScale: 0.76, terminalPadAspect: 0.82,
      leaderPadScale: 0.8, leaderPadCopies: 1, terminalPadYMode: 'endpoint-relative',
      domeStrength: 0.38, domeEdgeRatio: 0.48, includeLowerPads: true, clusters: 720,
      clusterScaleM: 0.92, needleDensity: 620, alphaTest: 0.31,
    },
    foliage: { type: 'broadleaf-sprays', leafShape: 'elliptic', sprayDroop: 0.16 },
    materials: { bark: '#55534b', foliage: '#304536', foliageTip: '#66785a' },
    provenance: { identificationConfidence: 0.99, architectureConfidence: 0.58, scaleConfidence: 0.42 },
  },
  'monterey-cypress-coastal-flagged': {
    schema: 'tree-architecture-lab', schemaVersion: 2,
    id: 'monterey-cypress-coastal-flagged', label: 'Monterey Cypress · coastal flagged mature',
    seed: 1117, architecture: 'coastal-cypress-flagged', species: 'hesperocyparis-macrocarpa', heightM: 13.5,
    environment: { leewardAxis: [1, 0, 0], windStrength: 0.82, windwardSuppression: 0.58 },
    trunk: { count: 1, spacingM: 0, baseRadiusM: 0.58, lean: 0.16, curve: 0.43, clearRatio: 0.27 },
    leaders: { count: 3 },
    branches: {
      primaryPerTrunk: 12, lowerPerTrunk: 3, reach: 1.12, rise: 0.03, droop: 0.17,
      whorls: 1, interiorSprays: 1, attachmentScatterM: 2.5, weightSag: 0.21,
      forkSpread: 0.42, outwardBias: 0.78, attachmentBands: [0.28, 0.42, 0.57, 0.7, 0.82],
      continuationBias: 0.68, torsion: 0.27, terminalRecovery: 0.18,
    },
    crown: {
      widthM: 15.8, depthM: 8.6, heightM: 6.4, offsetXM: 2.9, flatness: 0.72,
      asymmetry: 0.63, cohesion: 0.74, coreFill: 0.16, foliageMode: 'cypress-scale-spray-cards',
      distributionMode: 'secondary-tip-shelves', terminalPadScale: 1.02, terminalPadAspect: 0.58,
      leaderPadScale: 0.94, leaderPadCopies: 2, terminalPadYMode: 'endpoint-relative',
      domeStrength: 0.18, domeEdgeRatio: 0.34, includeLowerPads: true, clusters: 620,
      clusterScaleM: 1.08, needleDensity: 520, alphaTest: 0.24,
    },
    foliage: { type: 'cupressaceous-scale-sprays', leafShape: 'scale-sprays' },
    materials: { bark: '#625447', foliage: '#24483a', foliageTip: '#3b6049' },
  },
  'scots-pine-mature-open-course': {
    schema: 'tree-architecture-lab', schemaVersion: 2,
    id: 'scots-pine-mature-open-course', label: 'Scots Pine · mature open course tree',
    seed: 17031, architecture: 'scots-pine-decayed-whorls', species: 'pinus-sylvestris', heightM: 18.5,
    trunk: { count: 1, spacingM: 0, baseRadiusM: 0.49, lean: 0.045, curve: 0.24, clearRatio: 0.36 },
    branches: {
      primaryPerTrunk: 14, lowerPerTrunk: 3, reach: 0.93, rise: 0.16, droop: 0.12,
      whorls: 5, interiorSprays: 2, attachmentScatterM: 0.08, weightSag: 0.15,
      forkSpread: 0.39, outwardBias: 0, continuationBias: 0.72, torsion: 0.29,
      terminalRecovery: 0.24, attachmentBandM: [6.2, 15.8],
    },
    crown: {
      widthM: 13.4, depthM: 10.8, heightM: 11.9, offsetXM: 0.45, flatness: 0.28,
      asymmetry: 0.23, cohesion: 0.46, coreFill: 0, foliageMode: 'needle-shoot-tuft-cards',
      distributionMode: 'terminal-shoot-length', terminalPadScale: 0.76, terminalPadAspect: 0.52,
      leaderPadScale: 0.64, leaderPadCopies: 2, terminalPadYMode: 'endpoint-relative',
      domeStrength: 0.18, domeEdgeRatio: 0.35, includeLowerPads: false, clusters: 560,
      clusterScaleM: 0.72, needleDensity: 560, alphaTest: 0.22,
    },
    architectureParameters: {
      branchOrders: 4, continuationBias: 0.72, planTorsion: 0.29,
      midspanSag: 0.15, terminalRecovery: 0.24,
    },
    foliage: { type: 'paired-short-needle-shoot-tufts', leafShape: 'needle-tufts' },
    materials: { bark: '#8a5c3e', foliage: '#31533c', foliageTip: '#587052' },
  },
  'young-norfolk-pine-upright': {
    schema: 'tree-architecture-lab', schemaVersion: 2,
    id: 'young-norfolk-pine-upright', label: 'Young Norfolk Pine · upright regular whorls',
    seed: 18072, architecture: 'norfolk-pine-whorled', species: 'araucaria-heterophylla', heightM: 12,
    trunk: {
      count: 1, spacingM: 0, baseRadiusM: 0.24, tipRadiusRatio: 0.09,
      lean: 0.006, curve: 0.025, clearRatio: 0.22,
    },
    branches: {
      primaryPerTrunk: 5, lowerPerTrunk: 0, reach: 1, rise: 0.28, droop: 0.015,
      whorls: 14, branchRetention: 1, interiorSprays: 0, attachmentScatterM: 0.08, weightSag: 0.02,
      forkSpread: 0.48, outwardBias: 0, hierarchyDepth: 2, continuationBias: 1,
      tipRecovery: 0.26, torsion: 0,
    },
    crown: {
      widthM: 7.7, depthM: 6.5, heightM: 9.48, offsetXM: 0, flatness: 0,
      asymmetry: 0, cohesion: 0, coreFill: 0, foliageMode: 'needle-shoot-tuft-cards',
      distributionMode: 'terminal-shoot-length', terminalPadScale: 0.52, terminalPadAspect: 0.22,
      leaderPadScale: 0.4, leaderPadCopies: 1, terminalPadYMode: 'endpoint-relative',
      domeStrength: 0, domeEdgeRatio: 0.35, includeLowerPads: false, clusters: 240,
      clusterScaleM: 0.52, needleDensity: 520, alphaTest: 0.28, coverageScale: 1.1,
      shoulderPersistence: 0, combShootRise: 0.578, sprayThicknessM: 0.115,
    },
    architectureParameters: {
      branchOrders: 2, continuationBias: 1, planTorsion: 0,
      midspanSag: 0.02, terminalRecovery: 0.26,
    },
    foliage: { type: 'norfolk-comb-sprays', leafShape: 'dense-awl-scale-shoots' },
    bark: {
      type: 'pine', tint: '#65594b', flatShading: false, textured: true,
      textureScale: { x: 1.2, y: 3.2 },
    },
    leaves: {
      type: 'pine', tint: '#183a24', billboard: 'double', angle: 0, count: 11,
      start: 0.08, size: 0.46, sizeVariance: 0.14, alphaTest: 0.28, roundedNormals: false,
    },
    materials: { bark: '#65594b', foliage: '#183a24', foliageTip: '#496b3e' },
    provenance: {
      identificationConfidence: 0.9,
      architectureConfidence: 0.82,
      scaleConfidence: 0.35,
      evidenceMode: 'user-supplied-single-view-signature-draft',
      rightsStatus: 'research-only-user-supplied',
      referenceSha256: 'ae2bde7bfeb83fea239a3eb9112a1c3d3bce48f8734253aab60198cdbba9c519',
      viewRole: 'signature-front',
      heightMAuthored: true,
      groundVisible: true,
      rearStructureKnown: false,
      evidenceViews: ['signature-front'],
      unsupportedViews: ['side', 'top'],
      localReference: '/local-references/walk-young-norfolk-pine.jpg',
      referenceCrop: { scale: 1.2, focus: [0.5, 0.48] },
      referenceTarget: 'Target · user-supplied young Norfolk Pine signature view',
    },
  },
  'norfolk-pine-mature-open-tiers': {
    schema: 'tree-architecture-lab', schemaVersion: 2,
    id: 'norfolk-pine-mature-open-tiers', label: 'Norfolk Pine · mature open tiers',
    seed: 28172, architecture: 'norfolk-pine-whorled', species: 'araucaria-heterophylla', heightM: 24,
    trunk: {
      count: 1, spacingM: 0, baseRadiusM: 0.58, tipRadiusRatio: 0.27,
      lean: -0.018, curve: 0.018, clearRatio: 0.16,
    },
    branches: {
      primaryPerTrunk: 6, lowerPerTrunk: 0, reach: 1.04, rise: 0.06, droop: 0.25,
      whorls: 16, branchRetention: 0.76, interiorSprays: 2, attachmentScatterM: 0.22,
      weightSag: 0.24, forkSpread: 0.38, outwardBias: 0, hierarchyDepth: 3,
      continuationBias: 1, tipRecovery: 0.48, torsion: 0,
    },
    crown: {
      widthM: 13.2, depthM: 10.8, heightM: 20.2, offsetXM: 0, flatness: 0,
      shoulderPersistence: 0.95,
      asymmetry: 0.42, cohesion: 0, coreFill: 0, foliageMode: 'needle-shoot-tuft-cards',
      distributionMode: 'terminal-shoot-length', terminalPadScale: 0.72, terminalPadAspect: 0.2,
      leaderPadScale: 0.42, leaderPadCopies: 1, terminalPadYMode: 'endpoint-relative',
      domeStrength: 0, domeEdgeRatio: 0.35, includeLowerPads: false, clusters: 260,
      clusterScaleM: 0.95, needleDensity: 560, alphaTest: 0.28, coverageScale: 1.25,
      combShootRise: 0.28, sprayThicknessM: 0.26,
    },
    architectureParameters: {
      branchOrders: 3, continuationBias: 1, planTorsion: 0,
      midspanSag: 0.24, terminalRecovery: 0.48,
    },
    foliage: { type: 'norfolk-comb-sprays', leafShape: 'dense-awl-scale-shoots' },
    bark: {
      type: 'pine', tint: '#4e4841', flatShading: false, textured: true,
      textureScale: { x: 1.05, y: 3.8 },
    },
    leaves: {
      type: 'pine', tint: '#315a42', billboard: 'double', angle: 0, count: 9,
      start: 0.28, size: 1.16, sizeVariance: 0.22, alphaTest: 0.3, roundedNormals: false,
    },
    materials: { bark: '#4e4841', foliage: '#315a42', foliageTip: '#82936c' },
    provenance: {
      identificationConfidence: 0.9,
      architectureConfidence: 0.7,
      scaleConfidence: 0.2,
      evidenceMode: 'user-supplied-cropped-signature-draft',
      rightsStatus: 'research-only-user-supplied',
      referenceSha256: 'aaa62980df1f6fbe8477a735bbac5075be89a55c7ed15f7bcd9a37fc3b5607bb',
      foliageReferenceSha256: 'd30cd7dd29368f0137c23285d64685ac9ee6ef6747d4ede59d95946656cc043f',
      viewRole: 'cropped-signature-front',
      heightMAuthored: true,
      groundVisible: false,
      lowerStructureBasis: 'authored-unverified',
      rearStructureKnown: false,
      evidenceViews: ['cropped-signature-front', 'foliage-detail'],
      unsupportedViews: ['ground-contact', 'full-crown-base', 'side', 'top'],
      localReference: '/local-references/walk-norfolk-pine-cropped-top.jpg',
      referenceCrop: { scale: 1.2, focus: [0.48, 0.47] },
      referenceTarget: 'Target · user-supplied mature Norfolk Pine crop; lower bole is outside the photograph',
    },
  },
};

export function cloneRecipe(recipe) {
  const cloned = structuredClone(recipe);
  const keys = recipe?.[EZ_TREE_EXPLICIT_CONTROLS];
  return keys ? attachExplicitControlKeys(cloned, keys) : cloned;
}

export function normaliseRecipe(input) {
  const explicitKeys = explicitControlKeys(input);
  const recipe = cloneRecipe(input);
  const legacyEucalyptArchitecture = recipe.architecture;
  if (recipe.architecture === 'young-norfolk-pine-whorled') {
    recipe.architecture = 'norfolk-pine-whorled';
  }
  if (['eucalypt-sympodial', 'eucalypt-irregular-ascending'].includes(recipe.architecture)) {
    recipe.architecture = 'eucalypt-adaptive';
  }
  recipe.seed = Math.round(clamp(recipe.seed, 1, 2147483646));
  recipe.heightM = clamp(recipe.heightM, 3, 45);
  recipe.trunk.count = Math.round(clamp(recipe.trunk.count, 1, 6));
  recipe.trunk.spacingM = clamp(recipe.trunk.spacingM, 0, 8);
  recipe.trunk.baseRadiusM = clamp(recipe.trunk.baseRadiusM, 0.08, 1.5);
  if (['norfolk-pine-whorled', 'eucalypt-adaptive'].includes(recipe.architecture)) {
    recipe.trunk.tipRadiusRatio = clamp(recipe.trunk.tipRadiusRatio ?? 0.09, 0.05, 0.32);
  }
  if (recipe.architecture === 'eucalypt-adaptive') {
    const spottedLegacy = legacyEucalyptArchitecture === 'eucalypt-irregular-ascending';
    recipe.trunk.leaderPersistence = clamp(
      recipe.trunk.leaderPersistence ?? (spottedLegacy ? 0.82 : 0.42),
      0,
      1,
    );
    recipe.trunk.codominantLeaders = Math.round(clamp(
      recipe.trunk.codominantLeaders ?? (spottedLegacy ? 2 : 3),
      1,
      5,
    ));
  }
  recipe.trunk.lean = clamp(recipe.trunk.lean, -0.45, 0.45);
  recipe.trunk.curve = clamp(recipe.trunk.curve, 0, 0.8);
  recipe.trunk.clearRatio = clamp(recipe.trunk.clearRatio, 0.05, 0.82);
  recipe.branches.primaryPerTrunk = Math.round(clamp(recipe.branches.primaryPerTrunk, 2, 18));
  recipe.branches.lowerPerTrunk = Math.round(clamp(recipe.branches.lowerPerTrunk, 0, 6));
  recipe.branches.reach = clamp(recipe.branches.reach, 0.25, 1.5);
  recipe.branches.rise = clamp(recipe.branches.rise, -0.2, 0.6);
  recipe.branches.droop = clamp(recipe.branches.droop, 0, 0.5);
  recipe.branches.whorls = Math.round(clamp(
    recipe.branches.whorls ?? 3,
    1,
    recipe.architecture === 'norfolk-pine-whorled' ? 18 : 5,
  ));
  if (['norfolk-pine-whorled', 'eucalypt-adaptive'].includes(recipe.architecture)) {
    recipe.branches.branchRetention = clamp(recipe.branches.branchRetention ?? 1, 0.35, 1);
  }
  recipe.branches.interiorSprays = Math.round(clamp(recipe.branches.interiorSprays ?? 0, 0, 2));
  recipe.branches.attachmentScatterM = clamp(recipe.branches.attachmentScatterM ?? 0, 0, 6);
  recipe.branches.weightSag = clamp(recipe.branches.weightSag ?? 0, 0, 0.45);
  recipe.branches.forkSpread = clamp(recipe.branches.forkSpread ?? 0.28, 0.08, 0.65);
  recipe.branches.outwardBias = clamp(recipe.branches.outwardBias ?? 0.5, 0, 0.9);
  if (recipe.architecture !== 'stone-pine-whorled') {
    recipe.architectureParameters = { ...(recipe.architectureParameters ?? {}) };
    const branchOrders = Math.round(clamp(
      recipe.architectureParameters.branchOrders
        ?? recipe.branches.hierarchyDepth
        ?? recipe.branches.branchOrders
        ?? 3,
      2,
      5,
    ));
    const planTorsion = clamp(
      recipe.architectureParameters.planTorsion
        ?? recipe.branches.planTorsion
        ?? recipe.branches.torsion
        ?? 0.25,
      0,
      0.8,
    );
    const terminalRecovery = clamp(
      recipe.architectureParameters.terminalRecovery
        ?? recipe.branches.tipRecovery
        ?? recipe.branches.terminalRecovery
        ?? 0.28,
      0,
      0.8,
    );
    const midspanSag = clamp(
      recipe.architectureParameters.midspanSag
        ?? recipe.branches.midspanSag
        ?? recipe.branches.weightSag,
      0,
      0.45,
    );
    Object.assign(recipe.branches, {
      branchOrders,
      hierarchyDepth: branchOrders,
      planTorsion,
      torsion: planTorsion,
      tipRecovery: terminalRecovery,
      terminalRecovery,
      weightSag: midspanSag,
      midspanSag,
    });
    Object.assign(recipe.architectureParameters, {
      branchOrders,
      planTorsion,
      terminalRecovery,
      midspanSag,
    });
  }
  recipe.crown.widthM = clamp(recipe.crown.widthM, 1, 55);
  recipe.crown.depthM = clamp(recipe.crown.depthM, 1, 50);
  recipe.crown.heightM = clamp(recipe.crown.heightM, 1, recipe.heightM * 0.95);
  if (['norfolk-pine-whorled', 'eucalypt-adaptive'].includes(recipe.architecture)) {
    recipe.crown.shoulderPersistence = clamp(recipe.crown.shoulderPersistence ?? 0, 0, 1);
  }
  if (recipe.architecture === 'norfolk-pine-whorled') {
    recipe.crown.combShootRise = clamp(
      recipe.crown.combShootRise ?? (0.48 + recipe.branches.rise * 0.35),
      0.05,
      0.9,
    );
    recipe.crown.sprayThicknessM = clamp(recipe.crown.sprayThicknessM ?? 0.115, 0.04, 0.3);
  }
  recipe.crown.offsetXM = clamp(recipe.crown.offsetXM, -12, 12);
  recipe.crown.flatness = clamp(recipe.crown.flatness, 0, 1);
  recipe.crown.asymmetry = clamp(recipe.crown.asymmetry, 0, 0.8);
  recipe.crown.cohesion = clamp(recipe.crown.cohesion ?? 0.5, 0, 1);
  recipe.crown.coreFill = clamp(recipe.crown.coreFill ?? 0, 0, 1);
  const foliageModes = [
    'hybrid-cards', 'volume-clusters', 'leaf-spray-cards', 'broadleaf-twig-sprays',
    'cypress-scale-spray-cards', 'needle-shoot-tuft-cards',
  ];
  recipe.crown.foliageMode = foliageModes.includes(recipe.crown.foliageMode)
    ? recipe.crown.foliageMode
    : 'volume-clusters';
  const distributionModes = [
    'branch-tip-pads', 'envelope-cards', 'hierarchical-twigs', 'branch-order-endpoints',
    'secondary-tip-shelves', 'terminal-shoot-length',
  ];
  recipe.crown.distributionMode = distributionModes.includes(recipe.crown.distributionMode)
    ? recipe.crown.distributionMode
    : 'envelope-cards';
  recipe.crown.terminalPadScale = clamp(recipe.crown.terminalPadScale ?? 0.58, 0.2, 1.5);
  recipe.crown.terminalPadAspect = clamp(recipe.crown.terminalPadAspect ?? 0.86, 0.25, 1.4);
  recipe.crown.leaderPadScale = clamp(recipe.crown.leaderPadScale ?? 1, 0.5, 1.5);
  recipe.crown.leaderPadCopies = Math.round(clamp(recipe.crown.leaderPadCopies ?? 1, 1, 6));
  recipe.crown.terminalPadYMode = ['endpoint-relative', 'dome-profile'].includes(recipe.crown.terminalPadYMode)
    ? recipe.crown.terminalPadYMode
    : 'crown-clamped';
  recipe.crown.domeStrength = clamp(recipe.crown.domeStrength ?? 0, 0, 1);
  recipe.crown.domeEdgeRatio = clamp(recipe.crown.domeEdgeRatio ?? 0.42, 0.18, 0.72);
  recipe.crown.includeLowerPads = recipe.crown.includeLowerPads !== false;
  recipe.crown.clusters = Math.round(clamp(recipe.crown.clusters, 8, 800));
  recipe.crown.coverageScale = clamp(recipe.crown.coverageScale ?? 1, 0.35, 2.5);
  recipe.crown.clusterScaleM = clamp(recipe.crown.clusterScaleM, 0.3, 4);
  recipe.crown.needleDensity = Math.round(clamp(recipe.crown.needleDensity ?? 390, 120, 1200));
  recipe.crown.alphaTest = clamp(recipe.crown.alphaTest ?? 0.3, 0.05, 0.8);
  const inferredTextures = inferTextureTypes(recipe);
  const legacyMaterials = { ...(recipe.materials ?? {}) };
  const bark = { ...(recipe.bark ?? {}) };
  const leaves = { ...(recipe.leaves ?? {}) };
  const leafDefaults = legacyLeafDefaults(recipe);
  recipe.bark = {
    type: BARK_TEXTURE_TYPES.includes(bark.type) ? bark.type : inferredTextures.bark,
    tint: normaliseTint(bark.tint, normaliseTint(legacyMaterials.bark)),
    flatShading: bark.flatShading === true,
    textured: bark.textured !== false,
    textureScale: {
      x: clamp(bark.textureScale?.x ?? 1, 0.5, 5),
      y: clamp(bark.textureScale?.y ?? 1, 0.5, 5),
    },
    ...(recipe.architecture === 'eucalypt-adaptive' ? {
      roughBarkHeight: clamp(bark.roughBarkHeight ?? 0.18, 0, 1),
      furrowStrength: clamp(bark.furrowStrength ?? 0.24, 0, 1),
    } : {}),
  };
  recipe.leaves = {
    type: LEAF_TEXTURE_TYPES.includes(leaves.type) ? leaves.type : inferredTextures.leaves,
    tint: normaliseTint(leaves.tint, normaliseTint(legacyMaterials.foliage)),
    billboard: ['single', 'double'].includes(leaves.billboard) ? leaves.billboard : 'double',
    angle: clamp(leaves.angle ?? 0, 0, 100),
    count: Math.round(clamp(leaves.count ?? leafDefaults.count, 0, 100)),
    start: clamp(leaves.start ?? leafDefaults.start, 0, 1),
    size: clamp(leaves.size ?? leafDefaults.size, 0, 10),
    sizeVariance: clamp(leaves.sizeVariance ?? leafDefaults.sizeVariance, 0, 1),
    alphaTest: clamp(leaves.alphaTest ?? recipe.crown.alphaTest, 0, 1),
    roundedNormals: leaves.roundedNormals !== false,
  };
  recipe.materials = {
    ...legacyMaterials,
    bark: recipe.bark.tint,
    foliage: recipe.leaves.tint,
    foliageTip: normaliseTint(legacyMaterials.foliageTip, recipe.leaves.tint),
  };
  if (recipe.architecture === 'eucalypt-adaptive') {
    recipe.foliage = {
      ...(recipe.foliage ?? {}),
      sprayDroop: clamp(recipe.foliage?.sprayDroop ?? 0.45, 0, 1),
    };
  }
  recipe.crown.alphaTest = clamp(recipe.leaves.alphaTest, 0.05, 0.8);
  return attachExplicitControlKeys(recipe, explicitKeys);
}

function iterationRecipe(presetId, changes) {
  const recipe = cloneRecipe(SIGNATURE_PRESETS[presetId]);
  if (!Object.hasOwn(changes, 'architecture')) recipe.architecture = 'multi-trunk-umbrella';
  if (!Object.hasOwn(changes, 'crown.coreFill')) recipe.crown.coreFill = 0;
  if (!Object.hasOwn(changes, 'crown.foliageMode')) recipe.crown.foliageMode = 'volume-clusters';
  if (!Object.hasOwn(changes, 'crown.distributionMode')) recipe.crown.distributionMode = 'envelope-cards';
  if (!Object.hasOwn(changes, 'crown.needleDensity')) recipe.crown.needleDensity = 390;
  if (!Object.hasOwn(changes, 'crown.alphaTest')) recipe.crown.alphaTest = 0.3;
  if (!Object.hasOwn(changes, 'branches.interiorSprays')) recipe.branches.interiorSprays = 0;
  if (!Object.hasOwn(changes, 'branches.attachmentScatterM')) recipe.branches.attachmentScatterM = 0;
  if (!Object.hasOwn(changes, 'branches.weightSag')) recipe.branches.weightSag = 0;
  if (!Object.hasOwn(changes, 'crown.leaderPadCopies')) recipe.crown.leaderPadCopies = 1;
  if (!Object.hasOwn(changes, 'crown.domeStrength')) recipe.crown.domeStrength = 0;
  if (!Object.hasOwn(changes, 'crown.domeEdgeRatio')) recipe.crown.domeEdgeRatio = 0.42;
  for (const [path, value] of Object.entries(changes)) {
    const [group, field] = path.split('.');
    if (field) recipe[group][field] = value;
    else recipe[group] = value;
  }
  return normaliseRecipe(recipe);
}

export const BUILT_IN_ITERATIONS = [
  {
    iterationId: 'bonnie-doon-h4-v1', assetId: 'bonnie-doon-h4-twin-umbrella', revision: 1,
    createdAt: '2026-07-16T02:40:00.000Z',
    note: 'Baseline twin trunks with a generic rounded crown.',
    recipe: iterationRecipe('bonnie-doon-h4-twin-umbrella', {
      'trunk.clearRatio': 0.38, 'crown.widthM': 12.6, 'crown.depthM': 7.2,
      'crown.heightM': 8.2, 'crown.offsetXM': 0, 'crown.asymmetry': 0.12,
      'crown.cohesion': 0.35, 'crown.clusters': 44, 'crown.clusterScaleM': 1.35,
    }),
  },
  {
    iterationId: 'bonnie-doon-h4-v2', assetId: 'bonnie-doon-h4-twin-umbrella', revision: 2,
    createdAt: '2026-07-16T02:55:00.000Z',
    note: 'Raised branch line and pushed the crown toward the long reference side.',
    recipe: iterationRecipe('bonnie-doon-h4-twin-umbrella', {
      'crown.widthM': 15.8, 'crown.depthM': 8.4, 'crown.heightM': 7.3,
      'crown.offsetXM': -1.15, 'crown.flatness': 0.62, 'crown.asymmetry': 0.36,
      'crown.clusters': 54, 'crown.clusterScaleM': 1.48, 'crown.cohesion': 0.44,
    }),
  },
  {
    iterationId: 'bonnie-doon-h4-v3', assetId: 'bonnie-doon-h4-twin-umbrella', revision: 3,
    createdAt: '2026-07-16T03:10:00.000Z',
    note: 'Tightened canopy gaps while retaining the H4 asymmetric umbrella silhouette.',
    recipe: iterationRecipe('bonnie-doon-h4-twin-umbrella', {
      'crown.widthM': 15.8, 'crown.depthM': 8.4, 'crown.heightM': 7.3,
      'crown.offsetXM': -1.15, 'crown.flatness': 0.62, 'crown.asymmetry': 0.36,
      'crown.cohesion': 0.52, 'crown.clusters': 68, 'crown.clusterScaleM': 1.6,
    }),
  },
  {
    iterationId: 'bonnie-doon-h12-v1', assetId: 'bonnie-doon-h12-triple-umbrella', revision: 1,
    createdAt: '2026-07-16T02:43:00.000Z',
    note: 'Baseline three trunks rendered with a loose generic crown.',
    recipe: iterationRecipe('bonnie-doon-h12-triple-umbrella', {
      'trunk.spacingM': 2.8, 'trunk.clearRatio': 0.41, 'crown.widthM': 13.2,
      'crown.depthM': 8.0, 'crown.heightM': 8.1, 'crown.cohesion': 0.35,
      'crown.clusters': 50, 'crown.clusterScaleM': 1.4,
    }),
  },
  {
    iterationId: 'bonnie-doon-h12-v2', assetId: 'bonnie-doon-h12-triple-umbrella', revision: 2,
    createdAt: '2026-07-16T03:00:00.000Z',
    note: 'Closed trunk spacing, raised the first branches and formed one shared envelope.',
    recipe: iterationRecipe('bonnie-doon-h12-triple-umbrella', {
      'trunk.spacingM': 2.1, 'crown.widthM': 15.0, 'crown.depthM': 9.0,
      'crown.heightM': 9.0, 'crown.offsetXM': 0.3, 'crown.asymmetry': 0.16,
      'crown.cohesion': 0.62, 'crown.clusters': 70, 'crown.clusterScaleM': 1.62,
    }),
  },
  {
    iterationId: 'bonnie-doon-h12-v3', assetId: 'bonnie-doon-h12-triple-umbrella', revision: 3,
    createdAt: '2026-07-16T03:16:00.000Z',
    note: 'Fused the crown mass and retained a controlled irregular outer silhouette.',
    recipe: iterationRecipe('bonnie-doon-h12-triple-umbrella', {
      'trunk.spacingM': 1.9, 'crown.widthM': 16.4, 'crown.depthM': 9.7,
      'crown.heightM': 9.4, 'crown.offsetXM': 0.4, 'crown.flatness': 0.48,
      'crown.asymmetry': 0.2, 'crown.cohesion': 0.78, 'crown.clusters': 90,
      'crown.clusterScaleM': 1.78,
    }),
  },
  {
    iterationId: 'bonnie-doon-h4-v4', assetId: 'bonnie-doon-h4-twin-umbrella', revision: 4,
    createdAt: '2026-07-16T03:54:00.000Z',
    note: 'Flattened and narrowed crown depth after live comparison with the H4 reference.',
    recipe: iterationRecipe('bonnie-doon-h4-twin-umbrella', { 'crown.coreFill': 0 }),
  },
  {
    iterationId: 'bonnie-doon-h12-v4', assetId: 'bonnie-doon-h12-triple-umbrella', revision: 4,
    createdAt: '2026-07-16T03:56:00.000Z',
    note: 'Narrowed the crown-to-height ratio and fused the detached outer lobe after live comparison.',
    recipe: iterationRecipe('bonnie-doon-h12-triple-umbrella', { 'crown.coreFill': 0 }),
  },
  {
    iterationId: 'bonnie-doon-h4-v5', assetId: 'bonnie-doon-h4-twin-umbrella', revision: 5,
    createdAt: '2026-07-16T04:02:00.000Z',
    note: 'Added a light connected crown core beneath the directional outer clusters.',
    recipe: iterationRecipe('bonnie-doon-h4-twin-umbrella', {
      'crown.coreFill': 0.38, 'crown.foliageMode': 'volume-clusters',
    }),
  },
  {
    iterationId: 'bonnie-doon-h12-v5', assetId: 'bonnie-doon-h12-triple-umbrella', revision: 5,
    createdAt: '2026-07-16T04:04:00.000Z',
    note: 'Added a dense two-lobe crown core so the canopy reads as one continuous landmark mass.',
    recipe: iterationRecipe('bonnie-doon-h12-triple-umbrella', {
      'crown.coreFill': 0.68, 'crown.foliageMode': 'volume-clusters',
    }),
  },
  {
    iterationId: 'bonnie-doon-h4-v6', assetId: 'bonnie-doon-h4-twin-umbrella', revision: 6,
    createdAt: '2026-07-16T04:10:00.000Z',
    note: 'Replaced solid outer blobs with alpha-card foliage over a recessed smooth crown core.',
    recipe: iterationRecipe('bonnie-doon-h4-twin-umbrella', {
      'crown.coreFill': 0.15,
      'crown.foliageMode': 'hybrid-cards',
      'crown.distributionMode': 'envelope-cards',
    }),
  },
  {
    iterationId: 'bonnie-doon-h12-v6', assetId: 'bonnie-doon-h12-triple-umbrella', revision: 6,
    createdAt: '2026-07-16T04:12:00.000Z',
    note: 'Replaced solid outer blobs with dense fine foliage cards while retaining the fused canopy mass.',
    recipe: iterationRecipe('bonnie-doon-h12-triple-umbrella', {
      'crown.coreFill': 0.25,
      'crown.foliageMode': 'hybrid-cards',
      'crown.distributionMode': 'envelope-cards',
    }),
  },
  {
    iterationId: 'bonnie-doon-h4-v7', assetId: 'bonnie-doon-h4-twin-umbrella', revision: 7,
    createdAt: '2026-07-16T05:20:00.000Z',
    generatorVersion: 4,
    note: 'Foliage-only spike: removed the solid crown core and rebuilt its mass from overlapping needle cards.',
    recipe: iterationRecipe('bonnie-doon-h4-twin-umbrella', {
      'crown.coreFill': 0.15,
      'crown.foliageMode': 'hybrid-cards',
      'crown.distributionMode': 'envelope-cards',
    }),
  },
  {
    iterationId: 'bonnie-doon-h12-v7', assetId: 'bonnie-doon-h12-triple-umbrella', revision: 7,
    createdAt: '2026-07-16T05:22:00.000Z',
    generatorVersion: 4,
    note: 'Foliage-only spike: replaced the fused solid core with dense overlapping needle-card clusters.',
    recipe: iterationRecipe('bonnie-doon-h12-triple-umbrella', {
      'crown.coreFill': 0.25,
      'crown.foliageMode': 'hybrid-cards',
      'crown.distributionMode': 'envelope-cards',
    }),
  },
  {
    iterationId: 'bonnie-doon-h4-v8', assetId: 'bonnie-doon-h4-twin-umbrella', revision: 8,
    createdAt: '2026-07-16T05:45:00.000Z',
    generatorVersion: 5,
    note: 'Foliage-only correction: attached discrete needle pads to real leader and branch endpoints.',
    recipe: iterationRecipe('bonnie-doon-h4-twin-umbrella', {
      'crown.coreFill': 0.15,
      'crown.foliageMode': 'hybrid-cards',
      'crown.distributionMode': 'branch-tip-pads',
      'crown.terminalPadScale': 0.58,
      'crown.terminalPadAspect': 0.86,
      'crown.terminalPadYMode': 'crown-clamped',
      'crown.includeLowerPads': true,
    }),
  },
  {
    iterationId: 'bonnie-doon-h12-v8', assetId: 'bonnie-doon-h12-triple-umbrella', revision: 8,
    createdAt: '2026-07-16T05:47:00.000Z',
    generatorVersion: 5,
    note: 'Foliage-only correction: terminal needle pads now follow the existing branch scaffold.',
    recipe: iterationRecipe('bonnie-doon-h12-triple-umbrella', {
      'crown.coreFill': 0.25,
      'crown.foliageMode': 'hybrid-cards',
      'crown.distributionMode': 'branch-tip-pads',
      'crown.terminalPadScale': 0.58,
      'crown.terminalPadAspect': 0.86,
      'crown.terminalPadYMode': 'crown-clamped',
      'crown.includeLowerPads': true,
    }),
  },
  {
    iterationId: 'bonnie-doon-h4-v9', assetId: 'bonnie-doon-h4-twin-umbrella', revision: 9,
    createdAt: '2026-07-16T06:02:00.000Z',
    generatorVersion: 5,
    note: 'Foliage-only refinement: enlarged overlapping terminal pads so limbs enter dense umbrella foliage.',
    recipe: iterationRecipe('bonnie-doon-h4-twin-umbrella', {
      'crown.coreFill': 0.15,
      'crown.foliageMode': 'hybrid-cards',
      'crown.distributionMode': 'branch-tip-pads',
      'crown.terminalPadScale': 1.05,
      'crown.terminalPadAspect': 0.86,
      'crown.terminalPadYMode': 'crown-clamped',
      'crown.includeLowerPads': true,
    }),
  },
  {
    iterationId: 'bonnie-doon-h12-v9', assetId: 'bonnie-doon-h12-triple-umbrella', revision: 9,
    createdAt: '2026-07-16T06:04:00.000Z',
    generatorVersion: 5,
    note: 'Foliage-only refinement: enlarged branch-tip pads into a dense shared stone-pine crown.',
    recipe: iterationRecipe('bonnie-doon-h12-triple-umbrella', {
      'crown.coreFill': 0.25,
      'crown.foliageMode': 'hybrid-cards',
      'crown.distributionMode': 'branch-tip-pads',
      'crown.terminalPadScale': 1.08,
      'crown.terminalPadAspect': 0.86,
      'crown.terminalPadYMode': 'crown-clamped',
      'crown.includeLowerPads': true,
    }),
  },
  {
    iterationId: 'bonnie-doon-h4-v10', assetId: 'bonnie-doon-h4-twin-umbrella', revision: 10,
    createdAt: '2026-07-16T06:18:00.000Z',
    generatorVersion: 5,
    note: 'Foliage-only correction: kept pads on their true branch endpoints and flattened their vertical profile.',
    recipe: iterationRecipe('bonnie-doon-h4-twin-umbrella', {
      'crown.coreFill': 0.15,
      'crown.foliageMode': 'hybrid-cards',
      'crown.distributionMode': 'branch-tip-pads',
      'crown.terminalPadScale': 1.05,
      'crown.terminalPadAspect': 0.66,
      'crown.terminalPadYMode': 'endpoint-relative',
      'crown.includeLowerPads': true,
    }),
  },
  {
    iterationId: 'bonnie-doon-h12-v10', assetId: 'bonnie-doon-h12-triple-umbrella', revision: 10,
    createdAt: '2026-07-16T06:20:00.000Z',
    generatorVersion: 5,
    note: 'Foliage-only correction: removed crown-base interpolation and formed flatter endpoint-attached pads.',
    recipe: iterationRecipe('bonnie-doon-h12-triple-umbrella', {
      'crown.coreFill': 0.25,
      'crown.foliageMode': 'hybrid-cards',
      'crown.distributionMode': 'branch-tip-pads',
      'crown.terminalPadScale': 1.08,
      'crown.terminalPadAspect': 0.7,
      'crown.terminalPadYMode': 'endpoint-relative',
      'crown.includeLowerPads': true,
    }),
  },
  {
    iterationId: 'bonnie-doon-h4-v11', assetId: 'bonnie-doon-h4-twin-umbrella', revision: 11,
    createdAt: '2026-07-16T06:34:00.000Z',
    generatorVersion: 5,
    note: 'Foliage-only cleanup: removed foliage from lower bare branches and slightly joined the primary pads.',
    recipe: iterationRecipe('bonnie-doon-h4-twin-umbrella', {
      architecture: 'multi-trunk-umbrella',
      'crown.coreFill': 0.15,
      'crown.foliageMode': 'hybrid-cards',
      'crown.distributionMode': 'branch-tip-pads',
      'crown.terminalPadScale': 1.12,
      'crown.terminalPadAspect': 0.66,
      'crown.terminalPadYMode': 'endpoint-relative',
      'crown.includeLowerPads': false,
    }),
  },
  {
    iterationId: 'bonnie-doon-h12-v11', assetId: 'bonnie-doon-h12-triple-umbrella', revision: 11,
    createdAt: '2026-07-16T06:36:00.000Z',
    generatorVersion: 5,
    note: 'Foliage-only cleanup: removed the low tuft and increased overlap across the three primary crowns.',
    recipe: iterationRecipe('bonnie-doon-h12-triple-umbrella', {
      architecture: 'multi-trunk-umbrella',
      'crown.coreFill': 0.25,
      'crown.foliageMode': 'hybrid-cards',
      'crown.distributionMode': 'branch-tip-pads',
      'crown.terminalPadScale': 1.22,
      'crown.terminalPadAspect': 0.7,
      'crown.terminalPadYMode': 'endpoint-relative',
      'crown.includeLowerPads': false,
    }),
  },
  {
    iterationId: 'bonnie-doon-h4-v12', assetId: 'bonnie-doon-h4-twin-umbrella', revision: 12,
    createdAt: '2026-07-16T07:05:00.000Z',
    generatorVersion: 6,
    note: 'Stone Pine spike: annual whorls, codominant forked axes, outward group growth and terminal needles.',
    recipe: iterationRecipe('bonnie-doon-h4-twin-umbrella', {
      architecture: 'stone-pine-whorled',
      'crown.coreFill': 0.15,
      'crown.foliageMode': 'hybrid-cards',
      'crown.distributionMode': 'branch-tip-pads',
      'crown.terminalPadScale': 1.12,
      'crown.terminalPadAspect': 0.66,
      'crown.leaderPadScale': 1,
      'crown.terminalPadYMode': 'endpoint-relative',
      'crown.includeLowerPads': false,
    }),
  },
  {
    iterationId: 'bonnie-doon-h12-v12', assetId: 'bonnie-doon-h12-triple-umbrella', revision: 12,
    createdAt: '2026-07-16T07:07:00.000Z',
    generatorVersion: 6,
    note: 'Stone Pine spike: three whorled crowns suppress inward growth and fuse through outward terminal sprays.',
    recipe: iterationRecipe('bonnie-doon-h12-triple-umbrella', {
      architecture: 'stone-pine-whorled',
      'crown.coreFill': 0.25,
      'crown.foliageMode': 'hybrid-cards',
      'crown.distributionMode': 'branch-tip-pads',
      'crown.terminalPadScale': 1.22,
      'crown.terminalPadAspect': 0.7,
      'crown.leaderPadScale': 1,
      'crown.terminalPadYMode': 'endpoint-relative',
      'crown.includeLowerPads': false,
    }),
  },
  {
    iterationId: 'bonnie-doon-h4-v13', assetId: 'bonnie-doon-h4-twin-umbrella', revision: 13,
    createdAt: '2026-07-16T07:24:00.000Z',
    generatorVersion: 6,
    note: 'Stone Pine density tune: enlarged terminal sprays and leader caps to join the photographed umbrella.',
    recipe: iterationRecipe('bonnie-doon-h4-twin-umbrella', {
      architecture: 'stone-pine-whorled',
      'branches.primaryPerTrunk': 7,
      'branches.reach': 0.92,
      'branches.forkSpread': 0.32,
      'branches.outwardBias': 0.58,
      'crown.widthM': 15.2,
      'crown.depthM': 7.5,
      'crown.heightM': 6.5,
      'crown.offsetXM': -1.4,
      'crown.flatness': 0.72,
      'crown.asymmetry': 0.42,
      'crown.cohesion': 0.63,
      'crown.coreFill': 0.15,
      'crown.foliageMode': 'hybrid-cards',
      'crown.distributionMode': 'branch-tip-pads',
      'crown.terminalPadScale': 1.38,
      'crown.terminalPadAspect': 0.72,
      'crown.leaderPadScale': 1.14,
      'crown.terminalPadYMode': 'endpoint-relative',
      'crown.includeLowerPads': false,
      'crown.clusters': 78,
      'crown.clusterScaleM': 1.55,
    }),
  },
  {
    iterationId: 'bonnie-doon-h12-v13', assetId: 'bonnie-doon-h12-triple-umbrella', revision: 13,
    createdAt: '2026-07-16T07:26:00.000Z',
    generatorVersion: 6,
    note: 'Stone Pine density tune: fused the three whorled crowns with larger endpoint-bound needle sprays.',
    recipe: cloneRecipe(SIGNATURE_PRESETS['bonnie-doon-h12-triple-umbrella']),
  },
  {
    iterationId: 'bonnie-doon-h4-v14', assetId: 'bonnie-doon-h4-twin-umbrella', revision: 14,
    createdAt: '2026-07-16T08:10:00.000Z',
    generatorVersion: 7,
    note: 'Aerial-calibrated Stone Pine crown: broader footprint, rounder branch dispersal and denser terminal needle sprays.',
    recipe: iterationRecipe('bonnie-doon-h4-twin-umbrella', {
      architecture: 'stone-pine-whorled',
      'branches.primaryPerTrunk': 10,
      'branches.reach': 1.02,
      'branches.whorls': 3,
      'branches.interiorSprays': 2,
      'branches.forkSpread': 0.36,
      'branches.outwardBias': 0.44,
      'crown.widthM': 20.4,
      'crown.depthM': 14.6,
      'crown.heightM': 7.2,
      'crown.offsetXM': -1,
      'crown.flatness': 0.68,
      'crown.asymmetry': 0.32,
      'crown.cohesion': 0.78,
      'crown.coreFill': 0.15,
      'crown.foliageMode': 'hybrid-cards',
      'crown.distributionMode': 'branch-tip-pads',
      'crown.terminalPadScale': 1.32,
      'crown.terminalPadAspect': 0.68,
      'crown.leaderPadScale': 1.18,
      'crown.leaderPadCopies': 4,
      'crown.terminalPadYMode': 'endpoint-relative',
      'crown.includeLowerPads': false,
      'crown.clusters': 400,
      'crown.clusterScaleM': 1.46,
      'crown.needleDensity': 540,
      'crown.alphaTest': 0.2,
      'materials.foliage': '#405b32',
      'materials.foliageTip': '#718151',
    }),
  },
  {
    iterationId: 'bonnie-doon-h4-v15', assetId: 'bonnie-doon-h4-twin-umbrella', revision: 15,
    createdAt: '2026-07-16T08:42:00.000Z',
    generatorVersion: 8,
    note: 'Stone Pine silhouette tune: darker needles and a radial crown profile that forms the mature convex umbrella arc.',
    recipe: cloneRecipe(SIGNATURE_PRESETS['bonnie-doon-h4-twin-umbrella']),
  },
];

export function recipeSummary(recipe) {
  const norfolkPine = ['norfolk-pine-whorled', 'young-norfolk-pine-whorled'].includes(recipe.architecture);
  const eucalypt = ['eucalypt-adaptive', 'eucalypt-sympodial', 'eucalypt-irregular-ascending'].includes(recipe.architecture);
  const crownBaseM = norfolkPine || eucalypt
    ? Math.max(recipe.heightM * 0.12, recipe.heightM - recipe.crown.heightM)
    : recipe.heightM * recipe.trunk.clearRatio;
  const attachmentScatterM = recipe.branches.attachmentScatterM ?? 0;
  const firstBranchM = eucalypt ? recipe.heightM * recipe.trunk.clearRatio : crownBaseM;
  return {
    trunks: recipe.trunk.count,
    heightM: recipe.heightM,
    crownWidthM: recipe.crown.widthM,
    crownDepthM: recipe.crown.depthM,
    crownBaseM: Number(crownBaseM.toFixed(2)),
    firstBranchMinM: Number((firstBranchM - attachmentScatterM * 0.35).toFixed(2)),
    firstBranchMaxM: Number((firstBranchM + attachmentScatterM * 0.55).toFixed(2)),
    crownBasePercent: Math.round(crownBaseM / recipe.heightM * 100),
    primaryBranches: norfolkPine
      ? recipe.branches.whorls * recipe.branches.primaryPerTrunk
      : recipe.trunk.count * recipe.branches.primaryPerTrunk,
    lowerBranches: recipe.trunk.count * recipe.branches.lowerPerTrunk,
  };
}
