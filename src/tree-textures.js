import * as THREE from 'three';

const BARK_BY_SPECIES = Object.freeze({
  'pinus-pinea': 'pine',
  'pinus-sylvestris': 'pine',
  'cupressus-macrocarpa': 'pine',
  'eucalyptus-camaldulensis': 'willow',
  'corymbia-maculata': 'birch',
  'angophora-costata': 'birch',
  'ficus-macrophylla': 'oak',
  'populus-deltoides': 'willow',
});

const LEAF_BY_SPECIES = Object.freeze({
  'pinus-pinea': 'pine',
  'pinus-sylvestris': 'pine',
  'cupressus-macrocarpa': 'pine',
  'populus-deltoides': 'aspen',
  'fraxinus-pennsylvanica': 'ash',
});

const EXPLICIT_CONTROL_MARKER = Symbol.for('tree-lab.ez-tree-explicit-controls');
const BARK_TYPES = new Set(['birch', 'oak', 'pine', 'willow']);
const LEAF_TYPES = new Set(['ash', 'aspen', 'oak', 'pine']);

function finite(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

function colorValue(value, fallback) {
  try {
    return new THREE.Color(value ?? fallback);
  } catch {
    return new THREE.Color(fallback);
  }
}

function explicitControl(recipe, group, key) {
  const marker = recipe?.[EXPLICIT_CONTROL_MARKER]?.[group];
  if (marker) {
    if (typeof marker.has === 'function') return marker.has(key);
    if (Array.isArray(marker)) return marker.includes(key);
    return marker[key] === true;
  }
  return Object.hasOwn(recipe?.[group] ?? {}, key);
}

function browserTexture(url, { color = false, repeat = null } = {}) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  const texture = new THREE.TextureLoader().load(
    url,
    undefined,
    undefined,
    () => {
      texture.userData.loadFailed = true;
      console.warn(`Tree texture could not be loaded: ${url}`);
    },
  );
  texture.name = url;
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat.x, repeat.y);
  }
  return texture;
}

function barkTypeFor(recipe) {
  const requested = recipe.bark?.type;
  return BARK_TYPES.has(requested) ? requested : (BARK_BY_SPECIES[recipe.species] ?? 'oak');
}

function leafTypeFor(recipe) {
  if (LEAF_TYPES.has(recipe.leaves?.type)) return recipe.leaves.type;
  if (LEAF_BY_SPECIES[recipe.species]) return LEAF_BY_SPECIES[recipe.species];
  return String(recipe.species ?? '').startsWith('quercus-') ? 'oak' : 'ash';
}

export function resolveTreeMaterialControls(recipe) {
  const bark = recipe.bark ?? {};
  const leaves = recipe.leaves ?? {};
  const barkType = barkTypeFor(recipe);
  const leafType = leafTypeFor(recipe);
  const textureScale = bark.textureScale ?? {};
  return {
    bark: {
      type: barkType,
      tint: colorValue(bark.tint, recipe.materials?.bark ?? '#765d45'),
      tintIsExplicit: explicitControl(recipe, 'bark', 'tint'),
      flatShading: bark.flatShading === true,
      // Old V1 recipes had no texture contract. Preserve their generated
      // colours unless a recipe opts into the EZ-Tree textured surface.
      textured: bark.textured === true,
      textureScale: {
        x: Math.max(0.0001, finite(textureScale.x, 1)),
        y: Math.max(0.0001, finite(textureScale.y, 1)),
      },
      urls: {
        color: `/textures/ez-tree/bark/${barkType}_color_1k.jpg`,
        ao: `/textures/ez-tree/bark/${barkType}_ao_1k.jpg`,
        normal: `/textures/ez-tree/bark/${barkType}_normal_1k.jpg`,
        roughness: `/textures/ez-tree/bark/${barkType}_roughness_1k.jpg`,
      },
    },
    leaves: {
      type: leafType,
      tint: colorValue(leaves.tint, recipe.materials?.foliage ?? '#365528'),
      tintIsExplicit: explicitControl(recipe, 'leaves', 'tint'),
      billboard: leaves.billboard === 'single' ? 'single' : 'double',
      billboardIsExplicit: explicitControl(recipe, 'leaves', 'billboard'),
      alphaTest: THREE.MathUtils.clamp(
        finite(leaves.alphaTest, recipe.crown?.alphaTest ?? 0.5),
        0,
        1,
      ),
      roundedNormals: leaves.roundedNormals === true,
      roundedNormalsIsExplicit: explicitControl(recipe, 'leaves', 'roundedNormals'),
      url: `/textures/ez-tree/leaves/${leafType}_color.png`,
    },
  };
}

export function resolveEzTreeLeafControls(recipe, defaults = {}) {
  const leaves = recipe.leaves ?? {};
  const explicit = (key) => explicitControl(recipe, 'leaves', key);
  return {
    count: Math.max(0, Math.trunc(finite(leaves.count, defaults.count ?? 1))),
    countIsExplicit: explicit('count'),
    start: THREE.MathUtils.clamp(finite(leaves.start, defaults.start ?? 0), 0, 0.999999),
    startIsExplicit: explicit('start'),
    size: Math.max(0.0001, finite(leaves.size, defaults.size ?? 1)),
    sizeIsExplicit: explicit('size'),
    sizeVariance: THREE.MathUtils.clamp(
      finite(leaves.sizeVariance, defaults.sizeVariance ?? 0),
      0,
      0.999,
    ),
    sizeVarianceIsExplicit: explicit('sizeVariance'),
    angleRadians: THREE.MathUtils.degToRad(finite(leaves.angle, defaults.angle ?? 0)),
    angleIsExplicit: explicit('angle'),
  };
}

export function variedLeafSize(baseSize, controls, random) {
  const base = controls.sizeIsExplicit ? controls.size : baseSize;
  if (!controls.sizeVarianceIsExplicit) return base;
  return base * (1 + (random() * 2 - 1) * controls.sizeVariance);
}

export function createTreeBarkMaterial(recipe, {
  vertexColors = false,
  roughness = 0.94,
} = {}) {
  const controls = resolveTreeMaterialControls(recipe).bark;
  const material = new THREE.MeshStandardMaterial({
    // Family generators already bake the resolved tint into their vertex
    // colours. Multiplying by it again would square/darken that tint.
    color: vertexColors ? 0xffffff : controls.tint,
    vertexColors,
    flatShading: controls.flatShading,
    roughness,
    metalness: 0,
  });
  if (controls.textured) {
    material.map = browserTexture(controls.urls.color, {
      color: true,
      repeat: controls.textureScale,
    });
    material.aoMap = browserTexture(controls.urls.ao, { repeat: controls.textureScale });
    if (material.aoMap) material.aoMap.channel = 0;
    material.normalMap = browserTexture(controls.urls.normal, { repeat: controls.textureScale });
    material.roughnessMap = browserTexture(controls.urls.roughness, { repeat: controls.textureScale });
  }
  material.userData.treeTextureControls = {
    type: controls.type,
    textured: controls.textured,
    textureScale: controls.textureScale,
  };
  bindOwnedTextureDisposal(material);
  return material;
}

export function createTreeFoliageMaterial(recipe, {
  vertexColors = false,
  roughness = 0.92,
  emissive = null,
  emissiveIntensity = 0,
  useAlphaTexture = true,
} = {}) {
  const controls = resolveTreeMaterialControls(recipe).leaves;
  const texture = useAlphaTexture ? browserTexture(controls.url, { color: true }) : null;
  if (texture) {
    texture.premultiplyAlpha = true;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
  }
  const material = new THREE.MeshStandardMaterial({
    color: vertexColors ? 0xffffff : controls.tint,
    vertexColors,
    map: texture,
    side: controls.billboard === 'single' ? THREE.FrontSide : THREE.DoubleSide,
    alphaTest: texture ? controls.alphaTest : 0,
    transparent: false,
    roughness,
    metalness: 0,
    ...(emissive ? {
      emissive: colorValue(emissive, '#000000'),
      emissiveIntensity,
    } : {}),
  });
  material.alphaToCoverage = Boolean(texture);
  material.userData.treeTextureControls = {
    type: controls.type,
    billboard: controls.billboard,
    alphaTest: controls.alphaTest,
    roundedNormals: controls.roundedNormals,
  };
  bindOwnedTextureDisposal(material);
  return material;
}

function bindOwnedTextureDisposal(material) {
  material.addEventListener('dispose', () => {
    const textures = new Set([
      material.map,
      material.aoMap,
      material.normalMap,
      material.roughnessMap,
      material.alphaMap,
    ].filter(Boolean));
    for (const texture of textures) texture.dispose();
  });
}

export function applyRoundedFoliageNormals(geometry, recipe) {
  if (!geometry || !resolveTreeMaterialControls(recipe).leaves.roundedNormals) return geometry;
  const position = geometry.getAttribute('position');
  const clusterAttribute = geometry.getAttribute('aCluster');
  const clusters = clusterAttribute?.itemSize === 3 ? clusterAttribute : null;
  if (!position) return geometry;
  if (!clusters) geometry.computeBoundingSphere();
  const sphereCenter = geometry.boundingSphere?.center;
  const normals = new Float32Array(position.count * 3);
  for (let index = 0; index < position.count; index += 1) {
    let x = position.getX(index) - (clusters?.getX(index) ?? sphereCenter?.x ?? 0);
    let y = position.getY(index) - (clusters?.getY(index) ?? sphereCenter?.y ?? 0);
    let z = position.getZ(index) - (clusters?.getZ(index) ?? sphereCenter?.z ?? 0);
    const length = Math.hypot(x, y, z) || 1;
    x /= length;
    y /= length;
    z /= length;
    normals[index * 3] = x;
    normals[index * 3 + 1] = y;
    normals[index * 3 + 2] = z;
  }
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geometry;
}

export function ezTreeTextureControlPaths(recipe) {
  const explicitGeometryLeaves = new Set(['angle', 'count', 'start', 'size', 'sizeVariance']);
  const result = [
    'bark.type', 'bark.tint', 'bark.flatShading', 'bark.textured',
    'bark.textureScale.x', 'bark.textureScale.y',
    'leaves.type', 'leaves.billboard', 'leaves.angle', 'leaves.count',
    'leaves.start', 'leaves.size', 'leaves.sizeVariance', 'leaves.tint',
    'leaves.alphaTest', 'leaves.roundedNormals',
  ];
  return result.filter((path) => {
    const [group, key, child] = path.split('.');
    if (group === 'leaves' && explicitGeometryLeaves.has(key)
      && !explicitControl(recipe, group, key)) return false;
    const value = child ? recipe[group]?.[key]?.[child] : recipe[group]?.[key];
    return value !== undefined;
  });
}
