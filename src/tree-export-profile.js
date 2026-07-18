import { cloneRecipe, normaliseRecipe } from './signature-tree-recipes.js';

export const TREE_EXPORT_PROFILES = Object.freeze({
  DETAILED: 'detailed',
  COURSE_LOD1: 'course-lod1',
});

// The Eucalyptus builder spends most of its geometry budget on explicit leaf
// faces. This transform preserves every trunk, branch, carrier and seed while
// exchanging leaf count for moderately larger leaves. The 1.5x cap keeps the
// leaf cards from becoming readable paddles in the full-tree LOD preview.
const COURSE_LOD1_LEAF_COUNT_SCALE = 0.235;
const COURSE_LOD1_LEAF_SIZE_SCALE = 1.5;
const COURSE_LOD1_MINIMUM_LEAVES = 8;

export function supportsTreeExportProfile(recipe, profile) {
  if (profile === TREE_EXPORT_PROFILES.DETAILED) return true;
  return profile === TREE_EXPORT_PROFILES.COURSE_LOD1
    && normaliseRecipe(recipe).architecture === 'eucalypt-adaptive';
}

export function deriveTreeExportRecipe(sourceRecipe, profile = TREE_EXPORT_PROFILES.DETAILED) {
  const source = normaliseRecipe(sourceRecipe);
  if (profile === TREE_EXPORT_PROFILES.DETAILED) return cloneRecipe(source);
  if (!supportsTreeExportProfile(source, profile)) {
    throw new RangeError(`${profile} is not available for ${source.architecture}.`);
  }

  const derived = cloneRecipe(source);
  const sourceLeafCount = source.leaves.count;
  const leafCount = sourceLeafCount === 0
    ? 0
    : Math.max(COURSE_LOD1_MINIMUM_LEAVES, Math.round(sourceLeafCount * COURSE_LOD1_LEAF_COUNT_SCALE));
  const leafSize = Math.min(10, source.leaves.size * COURSE_LOD1_LEAF_SIZE_SCALE);

  derived.leaves.count = leafCount;
  derived.leaves.size = leafSize;
  derived.lod = {
    profile: TREE_EXPORT_PROFILES.COURSE_LOD1,
    level: 1,
    purpose: 'distant-course-runtime',
    sourceRecipeId: source.id,
    strategy: 'preserve-scaffold-reduce-leaf-units-enlarge-leaves',
    sourceLeaves: {
      count: sourceLeafCount,
      size: source.leaves.size,
    },
    effectiveLeaves: {
      count: leafCount,
      size: leafSize,
      countScale: sourceLeafCount > 0 ? leafCount / sourceLeafCount : 0,
      sizeScale: source.leaves.size > 0 ? leafSize / source.leaves.size : 1,
    },
  };
  return normaliseRecipe(derived);
}

export function treeExportFileSuffix(profile) {
  return profile === TREE_EXPORT_PROFILES.COURSE_LOD1 ? '.lod1' : '';
}
