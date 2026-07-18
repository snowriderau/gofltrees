import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  applyRoundedFoliageNormals,
  createTreeBarkMaterial,
  createTreeFoliageMaterial,
  ezTreeTextureControlPaths,
  resolveEzTreeLeafControls,
  variedLeafSize,
} from './tree-textures.js';

function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function subSeed(seed, label) {
  let hash = (seed ^ 0x811c9dc5) >>> 0;
  for (let index = 0; index < label.length; index += 1) {
    hash ^= label.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

function cylinderBetween(start, end, radiusStart, radiusEnd, radialSegments = 7) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = Math.max(direction.length(), 0.001);
  const geometry = new THREE.CylinderGeometry(radiusEnd, radiusStart, length, radialSegments, 1, false);
  const midpoint = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    direction.normalize(),
  ));
  geometry.translate(midpoint.x, midpoint.y, midpoint.z);
  return geometry;
}

function cubicPoint(start, controlA, controlB, end, t) {
  const curve = new THREE.CubicBezierCurve3(start, controlA, controlB, end);
  return curve.getPoint(t);
}

function addLoadedLimb(geometries, start, end, radius, options = {}) {
  const {
    lift = 0.12,
    sag = 0.18,
    recovery = 0.18,
    torsion = 0,
    segments = 5,
    taper = 0.72,
  } = options;
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = direction.length();
  if (radius > 0.045 && options.collar !== false) {
    const collar = new THREE.SphereGeometry(radius * 1.06, 7, 5);
    collar.scale(1, 0.9, 1);
    collar.translate(start.x, start.y, start.z);
    geometries.push(collar);
  }
  const perpendicular = new THREE.Vector3(-direction.z, 0, direction.x).normalize();
  const controlA = start.clone()
    .addScaledVector(direction, 0.26)
    .add(new THREE.Vector3(0, length * lift, 0))
    .addScaledVector(perpendicular, length * torsion);
  const controlB = start.clone()
    .addScaledVector(direction, 0.74)
    // Load acts on the unsupported middle/outer span. Keeping this control
    // point below the endpoint produces a genuine rising terminal tangent;
    // recovery must deepen that tangent, not cancel the sag.
    .add(new THREE.Vector3(0, -length * sag - length * recovery * 0.12, 0))
    .addScaledVector(perpendicular, -length * torsion * 0.42);
  let previous = start;
  for (let segment = 1; segment <= segments; segment += 1) {
    const t = segment / segments;
    const next = cubicPoint(start, controlA, controlB, end, t);
    const startRadius = radius * (1 - ((segment - 1) / segments) * taper);
    const endRadius = Math.max(radius * 0.13, radius * (1 - (segment / segments) * taper));
    geometries.push(cylinderBetween(previous, next, startRadius, endRadius));
    previous = next;
  }
}

function buttressFinGeometry(angle, height, reach, trunkRadius, thickness) {
  const radial = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
  const tangent = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
  const inner = radial.clone().multiplyScalar(trunkRadius * 0.22);
  const outer = radial.clone().multiplyScalar(reach);
  const vertices = [];
  for (const side of [-1, 1]) {
    const offset = tangent.clone().multiplyScalar(thickness * side);
    const top = inner.clone().add(offset); top.y = height;
    const base = inner.clone().add(offset); base.y = 0.03;
    const toe = outer.clone().add(offset.clone().multiplyScalar(0.35)); toe.y = 0.03;
    vertices.push(top.x, top.y, top.z, base.x, base.y, base.z, toe.x, toe.y, toe.z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex([
    0, 1, 2, 3, 5, 4,
    0, 3, 4, 0, 4, 1,
    1, 4, 5, 1, 5, 2,
    2, 5, 3, 2, 3, 0,
  ]);
  geometry.computeVertexNormals();
  return geometry;
}

const FAMILY_PROFILES = {
  'eucalypt-sympodial': {
    orders: 3, continuation: 0.68, lift: 0.14, sag: 0.25, recovery: 0.34,
    torsion: 0.25, taper: 0.66, radialBias: 1, foliageAspect: 1.18, rootMode: 'flare', leaders: 3, coverage: 1.55,
  },
  'eucalypt-irregular-ascending': {
    orders: 3, continuation: 0.74, lift: 0.22, sag: 0.14, recovery: 0.32,
    torsion: 0.18, taper: 0.68, radialBias: 0.78, foliageAspect: 1.08, rootMode: 'flare', leaders: 3, coverage: 1.62,
  },
  'broadleaf-sympodial': {
    orders: 4, continuation: 0.68, lift: 0.12, sag: 0.29, recovery: 0.28,
    torsion: 0.42, taper: 0.64, radialBias: 1.08, foliageAspect: 0.82, rootMode: 'flare', leaders: 3, coverage: 1.9,
  },
  'banyan-sympodial': {
    orders: 4, continuation: 0.64, lift: 0.08, sag: 0.34, recovery: 0.3,
    torsion: 0.34, taper: 0.58, radialBias: 1.2, foliageAspect: 0.78, rootMode: 'buttress', leaders: 5, coverage: 2.25,
  },
  'oak-open-grown-arching': {
    orders: 4, continuation: 0.7, lift: 0.18, sag: 0.3, recovery: 0.22,
    torsion: 0.2, taper: 0.6, radialBias: 1.04, foliageAspect: 0.76, rootMode: 'flare', leaders: 4, coverage: 1.9,
  },
  'cottonwood-decurrent-tiered': {
    orders: 4, continuation: 0.74, lift: 0.28, sag: 0.18, recovery: 0.31,
    torsion: 0.22, taper: 0.66, radialBias: 0.8, foliageAspect: 0.88, rootMode: 'flare', leaders: 5, coverage: 1.72,
  },
  'coastal-cypress-flagged': {
    orders: 3, continuation: 0.68, lift: 0.08, sag: 0.2, recovery: 0.18,
    torsion: 0.27, taper: 0.65, radialBias: 1, foliageAspect: 0.58, rootMode: 'flare', leaders: 3, coverage: 1.9,
  },
  'scots-pine-decayed-whorls': {
    orders: 4, continuation: 0.72, lift: 0.15, sag: 0.14, recovery: 0.24,
    torsion: 0.29, taper: 0.68, radialBias: 0.9, foliageAspect: 0.56, rootMode: 'flare', leaders: 2, coverage: 1.3,
  },
};

export function supportsRecursiveArchitecture(architecture) {
  return Object.hasOwn(FAMILY_PROFILES, architecture);
}

function profileFor(recipe) {
  const base = FAMILY_PROFILES[recipe.architecture];
  const parameters = recipe.architectureParameters ?? {};
  return {
    ...base,
    orders: parameters.branchOrders ?? recipe.branches.branchOrders ?? recipe.branches.hierarchyDepth ?? base.orders,
    continuation: parameters.continuationBias ?? recipe.branches.continuationBias ?? base.continuation,
    torsion: parameters.planTorsion ?? recipe.branches.planTorsion ?? recipe.branches.torsion ?? base.torsion,
    recovery: parameters.terminalRecovery ?? recipe.branches.terminalRecovery ?? recipe.branches.tipRecovery ?? base.recovery,
    sag: parameters.midspanSag ?? recipe.branches.midspanSag ?? Math.max(base.sag, recipe.branches.weightSag),
  };
}

function trunkBases(recipe) {
  if (recipe.trunk.count === 1) return [new THREE.Vector3(0, 0, 0)];
  const sharedBase = recipe.architectureParameters?.sharedBase || recipe.architecture === 'banyan-sympodial';
  return Array.from({ length: recipe.trunk.count }, (_, index) => {
    const angle = (index / recipe.trunk.count) * Math.PI * 2;
    const radius = sharedBase ? recipe.trunk.spacingM * 0.38 : recipe.trunk.spacingM * 0.5;
    return new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
  });
}

function irregularSectorAngles(count, random, gapStrength = 0.45) {
  const weights = Array.from({ length: count }, () => 0.55 + random() * (0.9 + gapStrength));
  if (count > 4) weights[Math.floor(random() * count)] *= 1.7 + gapStrength;
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const rotation = random() * Math.PI * 2;
  let accumulated = 0;
  return weights.map((weight) => {
    const angle = rotation + (accumulated / total) * Math.PI * 2;
    accumulated += weight;
    return angle;
  });
}

// A tree crown is not the union of terminal branch endpoints. Mature crowns
// read as a handful of overlapping volumes, with intentional sky windows
// between them. These normalized templates are family invariants; seeds move
// samples inside the lobes without changing the species silhouette wholesale.
function crownLobes(recipe) {
  const broad = [
    [-0.31, 0.55, -0.12, 0.28, 0.31, 0.3],
    [0.02, 0.66, 0.08, 0.32, 0.32, 0.32],
    [0.33, 0.56, -0.08, 0.27, 0.29, 0.28],
    [-0.16, 0.79, 0.12, 0.28, 0.25, 0.27],
    [0.19, 0.83, -0.12, 0.29, 0.23, 0.27],
    [-0.43, 0.4, 0.1, 0.22, 0.24, 0.24],
    [0.45, 0.41, 0.08, 0.22, 0.23, 0.23],
  ];
  if (recipe.architecture === 'banyan-sympodial') {
    return [
      [-0.37, 0.48, -0.12, 0.3, 0.3, 0.31], [0, 0.5, 0.1, 0.35, 0.33, 0.34],
      [0.37, 0.49, -0.08, 0.3, 0.3, 0.31], [-0.22, 0.7, 0.13, 0.33, 0.3, 0.31],
      [0.22, 0.72, -0.13, 0.33, 0.3, 0.31], [0, 0.86, 0.02, 0.3, 0.21, 0.29],
      [-0.5, 0.35, 0.08, 0.19, 0.2, 0.22], [0.5, 0.36, -0.06, 0.19, 0.2, 0.22],
    ];
  }
  if (recipe.architecture === 'eucalypt-sympodial') {
    return [
      [-0.34, 0.38, 0.08, 0.24, 0.24, 0.25], [0.07, 0.42, -0.12, 0.28, 0.25, 0.27],
      [0.38, 0.48, 0.08, 0.22, 0.24, 0.24], [-0.25, 0.67, -0.12, 0.25, 0.25, 0.27],
      [0.17, 0.69, 0.13, 0.28, 0.27, 0.28], [-0.03, 0.87, -0.04, 0.27, 0.2, 0.26],
      [-0.48, 0.57, 0.11, 0.18, 0.2, 0.21], [0.48, 0.63, -0.08, 0.18, 0.2, 0.21],
    ];
  }
  if (recipe.architecture === 'eucalypt-irregular-ascending') {
    return [
      [-0.28, 0.39, 0.08, 0.24, 0.22, 0.25], [0.24, 0.43, -0.08, 0.24, 0.23, 0.25],
      [-0.14, 0.61, -0.12, 0.28, 0.24, 0.28], [0.24, 0.65, 0.12, 0.25, 0.24, 0.27],
      [-0.08, 0.82, 0.08, 0.27, 0.22, 0.27], [0.18, 0.91, -0.08, 0.2, 0.14, 0.22],
    ];
  }
  if (recipe.architecture === 'cottonwood-decurrent-tiered') {
    return [
      [-0.3, 0.34, 0.08, 0.24, 0.22, 0.25], [0.28, 0.39, -0.09, 0.24, 0.23, 0.25],
      [-0.24, 0.57, -0.1, 0.27, 0.24, 0.28], [0.24, 0.6, 0.1, 0.28, 0.25, 0.28],
      [-0.13, 0.76, 0.08, 0.28, 0.23, 0.27], [0.18, 0.79, -0.09, 0.25, 0.22, 0.25],
      [0, 0.92, 0, 0.23, 0.14, 0.22],
    ];
  }
  if (recipe.architecture === 'coastal-cypress-flagged') {
    return [
      [-0.28, 0.43, 0.08, 0.2, 0.22, 0.25], [0.02, 0.48, -0.1, 0.28, 0.24, 0.29],
      [0.34, 0.47, 0.06, 0.31, 0.23, 0.29], [-0.12, 0.69, 0.08, 0.25, 0.24, 0.27],
      [0.2, 0.72, -0.08, 0.32, 0.24, 0.3], [0.45, 0.68, 0.07, 0.22, 0.2, 0.23],
      [0.08, 0.88, 0, 0.29, 0.18, 0.27],
    ];
  }
  if (recipe.architecture === 'scots-pine-decayed-whorls') {
    return [
      [-0.31, 0.28, 0.08, 0.19, 0.14, 0.2], [0.3, 0.34, -0.09, 0.2, 0.15, 0.2],
      [-0.27, 0.51, -0.1, 0.22, 0.15, 0.23], [0.26, 0.57, 0.1, 0.23, 0.16, 0.23],
      [-0.17, 0.72, 0.08, 0.23, 0.16, 0.23], [0.18, 0.77, -0.08, 0.22, 0.16, 0.22],
      [0, 0.91, 0, 0.2, 0.13, 0.2],
    ];
  }
  return broad;
}

function sampleCrownLobe(lobe, recipe, random) {
  const [nx, ny, nz, rx, ry, rz] = lobe;
  const crownBottom = Math.max(recipe.heightM - recipe.crown.heightM, recipe.heightM * 0.08);
  // Higher coreFill biases samples into the lobe interior. With zero fill the
  // volume is still occupied, but more light reaches its edge.
  const coreFill = recipe.crown.coreFill ?? 0;
  const radius = Math.pow(random(), 0.42 + coreFill * 0.52);
  const theta = random() * Math.PI * 2;
  const z = random() * 2 - 1;
  const ring = Math.sqrt(Math.max(0, 1 - z * z));
  const normalizedY = THREE.MathUtils.clamp(ny + z * radius * ry, 0.025, 0.985);
  return new THREE.Vector3(
    recipe.crown.offsetXM + (nx + Math.cos(theta) * ring * radius * rx) * recipe.crown.widthM * 0.76,
    crownBottom + normalizedY * recipe.crown.heightM,
    (nz + Math.sin(theta) * ring * radius * rz) * recipe.crown.depthM * 0.76,
  );
}

function makeLeafTexture(recipe) {
  // Node-based recipe validation probes geometry without a rendering DOM.
  // Browser builds still receive the authored procedural leaf texture.
  if (typeof document === 'undefined') return null;
  const random = seeded(recipe.seed ^ 0xb04d1eaf);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  const foliage = recipe.foliage ?? {};
  const leafShape = foliage.leafShape ?? foliage.type ?? recipe.crown.foliageType ?? 'elliptic';
  const count = Math.min(900, Math.max(260, (recipe.crown.needleDensity ?? 360) * 1.35));
  for (let index = 0; index < count; index += 1) {
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random()) * 108;
    const x = 128 + Math.cos(angle) * radius;
    const y = 128 + Math.sin(angle) * radius * 0.86;
    const isTip = random() > 0.76;
    context.fillStyle = isTip ? recipe.materials.foliageTip : recipe.materials.foliage;
    context.globalAlpha = 0.68 + Math.max(0, 1 - radius / 110) * 0.3;
    context.save();
    context.translate(x, y);
    context.rotate(random() * Math.PI * 2);
    const needleLeaf = /needle|scale-spray|cupress/.test(leafShape);
    const longLeaf = needleLeaf || /lanceolate|falcate/.test(leafShape);
    const deltoid = /deltoid/.test(leafShape);
    const lobed = /lobed/.test(leafShape);
    const length = needleLeaf ? 5 + random() * 8 : (longLeaf ? 7 + random() * 10 : 4 + random() * 5.5);
    const width = needleLeaf ? 0.55 + random() * 0.75 : (longLeaf ? 0.85 + random() * 1.35 : 2.1 + random() * 2.6);
    context.beginPath();
    if (deltoid) {
      context.moveTo(0, -length);
      context.lineTo(width * 1.45, length * 0.45);
      context.lineTo(0, length * 0.8);
      context.lineTo(-width * 1.45, length * 0.45);
      context.closePath();
    } else if (lobed) {
      for (let point = 0; point < 12; point += 1) {
        const a = (point / 12) * Math.PI * 2;
        const r = point % 2 ? 0.62 : 1;
        const px = Math.cos(a) * width * r;
        const py = Math.sin(a) * length * r;
        if (point === 0) context.moveTo(px, py); else context.lineTo(px, py);
      }
      context.closePath();
    } else {
      context.ellipse(0, 0, width, length, 0, 0, Math.PI * 2);
    }
    context.fill();
    context.restore();
  }
  context.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return texture;
}

function addFoliageCard(geometries, center, scale, aspect, angle, horizontal, shade) {
  const geometry = new THREE.PlaneGeometry(2, 2);
  const rotation = horizontal
    ? new THREE.Euler(-Math.PI / 2 + 0.08, angle, 0)
    : new THREE.Euler((shade - 0.5) * 0.22, angle, (shade - 0.5) * 0.14);
  geometry.applyMatrix4(new THREE.Matrix4().compose(
    center,
    new THREE.Quaternion().setFromEuler(rotation),
    new THREE.Vector3(scale, scale * aspect, 1),
  ));
  geometries.push(geometry);
}

function addLeafSpray(geometries, center, scale, aspect, recipe, random) {
  const leafShape = recipe.foliage?.leafShape ?? recipe.foliage?.type ?? '';
  const scaleConifer = /scale-spray|cupress/.test(leafShape);
  const needleConifer = /needle/.test(leafShape);
  const conifer = scaleConifer || needleConifer;
  const longLeaf = conifer || /lanceolate|falcate/.test(leafShape);
  const speciesLeafCount = recipe.species === 'corymbia-maculata'
    ? 42
    : (recipe.species === 'eucalyptus-camaldulensis' ? 36 : 32);
  const legacyLeafCount = needleConifer ? 36 : (scaleConifer ? 30 : speciesLeafCount);
  const leafControls = resolveEzTreeLeafControls(recipe, {
    count: legacyLeafCount,
    start: 0,
    size: scale * 0.145,
    sizeVariance: 0,
    angle: 0,
  });
  const leafCount = leafControls.countIsExplicit ? leafControls.count : legacyLeafCount;
  const speciesLeafScale = recipe.species === 'corymbia-maculata'
    ? 1.58
    : (recipe.species === 'eucalyptus-camaldulensis' ? 1.44 : 1);
  const positions = [];
  const indices = [];
  const colors = [];
  const uvs = [];
  const baseColor = new THREE.Color(recipe.materials.foliage);
  const tipColor = new THREE.Color(recipe.materials.foliageTip);
  const up = new THREE.Vector3(0, 1, 0);

  for (let index = 0; index < leafCount; index += 1) {
    const theta = random() * Math.PI * 2;
    const z = random() * 2 - 1;
    const ring = Math.sqrt(Math.max(0, 1 - z * z));
    const radius = leafControls.start + Math.pow(random(), 0.52) * (1 - leafControls.start);
    const leafCenter = center.clone().add(new THREE.Vector3(
      Math.cos(theta) * ring * radius * scale * 0.82,
      z * radius * scale * aspect * 0.7,
      Math.sin(theta) * ring * radius * scale * 0.82,
    ));
    const normal = new THREE.Vector3(
      random() * 2 - 1,
      0.3 + random() * 0.7,
      random() * 2 - 1,
    ).normalize();
    let longAxis = new THREE.Vector3().crossVectors(normal, up);
    if (longAxis.lengthSq() < 0.02) longAxis.set(1, 0, 0);
    longAxis.normalize();
    if (longLeaf && !conifer) longAxis.y -= 0.28 + random() * 0.34;
    longAxis.applyAxisAngle(normal, leafControls.angleRadians + random() * Math.PI * 2).normalize();
    const wideAxis = new THREE.Vector3().crossVectors(normal, longAxis).normalize();
    const legacyHalfLength = scale * speciesLeafScale * (needleConifer ? 0.14 : (scaleConifer ? 0.16 : (longLeaf ? 0.16 : 0.145)))
      * (0.72 + random() * 0.5);
    const halfLength = variedLeafSize(legacyHalfLength, leafControls, random);
    const halfWidth = halfLength * (needleConifer ? 0.055 : (scaleConifer ? 0.2 : (longLeaf ? 0.24 : 0.48)));
    const vertexOffset = positions.length / 3;
    const points = [
      leafCenter.clone().addScaledVector(longAxis, halfLength),
      leafCenter.clone().addScaledVector(wideAxis, halfWidth),
      leafCenter.clone().addScaledVector(longAxis, -halfLength),
      leafCenter.clone().addScaledVector(wideAxis, -halfWidth),
    ];
    for (const point of points) positions.push(point.x, point.y, point.z);
    indices.push(
      vertexOffset, vertexOffset + 1, vertexOffset + 2,
      vertexOffset, vertexOffset + 2, vertexOffset + 3,
    );
    uvs.push(0.5, 1, 1, 0.5, 0.5, 0, 0, 0.5);
    const color = baseColor.clone().lerp(tipColor, random() * 0.42);
    for (let vertex = 0; vertex < 4; vertex += 1) colors.push(color.r, color.g, color.b);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometries.push(geometry);
}

function addRootSystem(recipe, profile, random, barkGeometries) {
  const count = profile.rootMode === 'buttress'
    ? recipe.roots?.buttressCount ?? 9
    : 4;
  const reach = profile.rootMode === 'buttress'
    ? recipe.roots?.buttressPlateRadiusM ?? recipe.trunk.baseRadiusM * 5.2
    : recipe.trunk.baseRadiusM * 1.05;
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2 + (random() - 0.5) * 0.3;
    const length = reach * (0.58 + random() * 0.58);
    const start = new THREE.Vector3(
      Math.cos(angle) * recipe.trunk.baseRadiusM * 0.28,
      profile.rootMode === 'buttress' ? recipe.trunk.baseRadiusM * (1.4 + random()) : 0.1,
      Math.sin(angle) * recipe.trunk.baseRadiusM * 0.28,
    );
    const end = new THREE.Vector3(Math.cos(angle) * length, 0.05, Math.sin(angle) * length);
    if (profile.rootMode === 'buttress') {
      const finHeight = recipe.trunk.baseRadiusM * (1.55 + random() * 1.25);
      barkGeometries.push(buttressFinGeometry(
        angle,
        finHeight,
        length * 0.72,
        recipe.trunk.baseRadiusM,
        recipe.trunk.baseRadiusM * (0.08 + random() * 0.08),
      ));
      const toeStart = new THREE.Vector3(
        Math.cos(angle) * length * 0.62,
        0.08,
        Math.sin(angle) * length * 0.62,
      );
      addLoadedLimb(barkGeometries, toeStart, end, recipe.trunk.baseRadiusM * 0.12, {
        lift: 0, sag: 0.01, recovery: 0, torsion: 0, segments: 2, taper: 0.9, collar: false,
      });
      continue;
    }
    addLoadedLimb(barkGeometries, start, end, recipe.trunk.baseRadiusM * (profile.rootMode === 'buttress' ? 0.22 + random() * 0.18 : 0.12), {
      lift: 0, sag: 0.03, recovery: 0, torsion: (random() - 0.5) * 0.08, segments: 3, taper: 0.9,
    });
  }
}

function barkColorAt(recipe, yRatio, mottle) {
  const species = recipe.species ?? '';
  const authored = new THREE.Color(recipe.materials.bark);
  let low = authored.clone().multiplyScalar(0.64);
  let high = authored.clone().lerp(new THREE.Color('#d2c8b5'), 0.28);

  if (/eucalyptus-camaldulensis/.test(species)) {
    low = new THREE.Color('#51483f');
    high = new THREE.Color('#d8d0bf');
    if (yRatio < 0.2) return low.clone().lerp(new THREE.Color('#746555'), mottle * 0.4);
    return high.clone().lerp(new THREE.Color('#9e9a8c'), mottle * 0.46);
  }
  if (/corymbia-maculata/.test(species)) {
    low = new THREE.Color('#857b70');
    high = new THREE.Color('#c3b9a4');
    return high.clone().lerp(mottle > 0.62 ? new THREE.Color('#9f7967') : low, mottle * 0.5);
  }
  if (/angophora-costata/.test(species)) {
    low = new THREE.Color('#8d7161');
    high = new THREE.Color('#c5b4a7');
    return high.clone().lerp(new THREE.Color('#a25f43'), mottle * 0.56);
  }
  if (/ficus-macrophylla/.test(species)) {
    low = new THREE.Color('#514e48');
    high = new THREE.Color('#77746b');
  } else if (/quercus/.test(species)) {
    low = new THREE.Color('#3f3b35');
    high = new THREE.Color('#716b5f');
  } else if (/populus-deltoides/.test(species)) {
    low = new THREE.Color('#3e3b37');
    high = new THREE.Color('#69655d');
  } else if (/macrocarpa/.test(species)) {
    low = new THREE.Color('#443a32');
    high = new THREE.Color('#776251');
  } else if (/pinus-sylvestris/.test(species)) {
    low = new THREE.Color('#51463e');
    high = new THREE.Color('#b46838');
    const orangeRise = THREE.MathUtils.smoothstep(yRatio, 0.28, 0.72);
    return low.clone().lerp(high, orangeRise).lerp(new THREE.Color('#704630'), mottle * 0.22);
  }
  return low.clone().lerp(high, THREE.MathUtils.clamp(yRatio * 0.62 + mottle * 0.38, 0, 1));
}

function applyBarkVertexColors(geometry, recipe) {
  // Bark is currently vertex-coloured; normalize attributes so primitive
  // cylinders, collars and custom buttress fins can merge into one draw call.
  geometry.deleteAttribute('uv');
  const positions = geometry.getAttribute('position');
  const colors = new Float32Array(positions.count * 3);
  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index);
    const y = positions.getY(index);
    const z = positions.getZ(index);
    const mottle = (Math.sin(x * 9.17 + y * 2.31 + z * 7.73 + recipe.seed * 0.013) + 1) * 0.5;
    const color = barkColorAt(recipe, THREE.MathUtils.clamp(y / recipe.heightM, 0, 1), mottle);
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

export function buildRecursiveTree(recipe) {
  const profile = profileFor(recipe);
  const rootRandom = seeded(subSeed(recipe.seed, 'roots'));
  const foliageRandom = seeded(subSeed(recipe.seed, 'foliage'));
  const barkGeometries = [];
  const foliageGeometries = [];
  const foliageAnchors = [];
  const trunkTops = [];
  const bases = trunkBases(recipe);
  const crownBase = Math.max(recipe.heightM - recipe.crown.heightM, recipe.heightM * 0.08);
  const authoredAttachmentBand = recipe.architectureParameters?.attachmentBandM
    ?? recipe.branches.attachmentBandM;
  const attachmentStart = recipe.heightM * recipe.trunk.clearRatio;
  const attachmentBand = authoredAttachmentBand
    ? [attachmentStart, Math.max(attachmentStart + 0.8, authoredAttachmentBand[1])]
    : [attachmentStart, recipe.heightM * Math.min(0.62, recipe.trunk.clearRatio + 0.3)];

  addRootSystem(recipe, profile, rootRandom, barkGeometries);

  const trunkPaths = [];
  for (let trunkIndex = 0; trunkIndex < bases.length; trunkIndex += 1) {
    const trunkRandom = seeded(subSeed(recipe.seed, `trunk-${trunkIndex}`));
    const base = bases[trunkIndex];
    const radialAngle = bases.length === 1 ? trunkRandom() * Math.PI * 2 : (trunkIndex / bases.length) * Math.PI * 2;
    const tallAxis = ['eucalypt-irregular-ascending', 'cottonwood-decurrent-tiered', 'scots-pine-decayed-whorls'].includes(recipe.architecture);
    const spottedGum = recipe.architecture === 'eucalypt-irregular-ascending';
    const broadForkRatio = Math.min(0.62, Math.max(recipe.trunk.clearRatio + 0.22, 0.38));
    const top = new THREE.Vector3(
      base.x + Math.cos(radialAngle) * recipe.heightM * recipe.trunk.lean * (0.45 + trunkRandom() * 0.55),
      recipe.heightM * (spottedGum
        ? 0.7 + trunkRandom() * 0.1
        : (tallAxis ? 0.84 + trunkRandom() * 0.1 : broadForkRatio + trunkRandom() * 0.07)),
      base.z + Math.sin(radialAngle) * recipe.heightM * recipe.trunk.lean * (0.45 + trunkRandom() * 0.55),
    );
    const mid = new THREE.Vector3(
      base.x + (trunkRandom() - 0.5) * recipe.trunk.curve * 2.4,
      top.y * 0.5,
      base.z + (trunkRandom() - 0.5) * recipe.trunk.curve * 2.4,
    );
    let previous = base;
    const points = [base];
    for (let segment = 1; segment <= 10; segment += 1) {
      const t = segment / 10;
      const next = new THREE.QuadraticBezierCurve3(base, mid, top).getPoint(t);
      barkGeometries.push(cylinderBetween(
        previous,
        next,
        recipe.trunk.baseRadiusM * (1 - ((segment - 1) / 10) * 0.82),
        recipe.trunk.baseRadiusM * (1 - (segment / 10) * 0.82),
        9,
      ));
      previous = next;
      points.push(next);
    }
    trunkTops.push(top);
    trunkPaths.push({ base, top, curve: new THREE.QuadraticBezierCurve3(base, mid, top), points });
  }

  const primaryTotal = recipe.architectureParameters?.primaryPerTree
    ?? recipe.branches.primaryPerTrunk * Math.max(1, Math.min(2, recipe.trunk.count));
  const primaryCount = Math.min(18, Math.max(5, primaryTotal));
  const primaryAngles = Array.from({ length: primaryCount }, (_, index) => {
    const eventRandom = seeded(subSeed(recipe.seed, `primary-angle-${index}`));
    return index * Math.PI * (3 - Math.sqrt(5)) + (eventRandom() - 0.5) * (0.55 + recipe.crown.asymmetry);
  });

  function growChildren(start, direction, radius, length, order, sectorAngle, subtreeId, branchRandom) {
    if (order >= profile.orders || radius < 0.018 || length < 0.7) {
      foliageAnchors.push({ point: start.clone(), strength: 0.72 + branchRandom() * 0.4, order, subtreeId });
      return;
    }
    const childCount = order < 2 && branchRandom() > 0.68 ? 3 : 2;
    for (let childIndex = 0; childIndex < childCount; childIndex += 1) {
      const continuation = childIndex === 0 ? profile.continuation : 1 - profile.continuation;
      const forkSign = childIndex % 2 ? 1 : -1;
      const yaw = forkSign * recipe.branches.forkSpread * (0.58 + branchRandom() * 0.65) * (1.15 - continuation * 0.25);
      const nextAngle = sectorAngle + yaw + (branchRandom() - 0.5) * profile.torsion;
      const childLength = length * (0.55 + continuation * 0.16 + branchRandom() * 0.08);
      const upward = Math.max(-0.12, direction.y * 0.58 + recipe.branches.rise * 0.36 + (branchRandom() - 0.4) * 0.18);
      const planar = Math.sqrt(Math.max(0.15, 1 - upward * upward));
      const childDirection = new THREE.Vector3(Math.cos(nextAngle) * planar, upward, Math.sin(nextAngle) * planar).normalize();
      const end = start.clone().addScaledVector(childDirection, childLength);
      end.x = THREE.MathUtils.clamp(end.x, recipe.crown.offsetXM - recipe.crown.widthM * 0.52, recipe.crown.offsetXM + recipe.crown.widthM * 0.52);
      end.z = THREE.MathUtils.clamp(end.z, -recipe.crown.depthM * 0.52, recipe.crown.depthM * 0.52);
      end.y = THREE.MathUtils.clamp(end.y, crownBase * 0.7, recipe.heightM * (0.96 + branchRandom() * 0.035));
      const childRadius = radius * (childIndex === 0 ? 0.68 : 0.54) * (0.92 + branchRandom() * 0.1);
      addLoadedLimb(barkGeometries, start, end, childRadius, {
        lift: profile.lift * (1 - order * 0.12),
        sag: (profile.sag + recipe.branches.droop * 0.72) * (1 + order * 0.08),
        recovery: profile.recovery,
        torsion: (branchRandom() - 0.5) * profile.torsion,
        segments: order < 2 ? 7 : 4,
        taper: profile.taper,
      });
      if (order >= 2) {
        foliageAnchors.push({
          point: start.clone().lerp(end, 0.66),
          strength: 0.5 + branchRandom() * 0.28,
          order,
          subtreeId,
        });
      }
      if (order >= profile.orders - 2 || branchRandom() < 0.28) {
        foliageAnchors.push({ point: end.clone(), strength: 0.65 + branchRandom() * 0.45, order, subtreeId });
      }
      growChildren(end, childDirection, childRadius, childLength, order + 1, nextAngle, subtreeId, branchRandom);
    }
  }

  // Old open-grown trees build their upper crown from a few unequal ascending
  // axes. These are genuine load paths, not foliage columns placed above a
  // lateral-only scaffold.
  const leaderCount = recipe.trunk.codominantLeaders
    ?? recipe.leaders?.count
    ?? recipe.architectureParameters?.codominantLeaderCount
    ?? recipe.branches.dominantAxisCount
    ?? profile.leaders;
  const leaderAngles = Array.from({ length: leaderCount }, (_, index) => {
    const eventRandom = seeded(subSeed(recipe.seed, `leader-angle-${index}`));
    return index * Math.PI * (3 - Math.sqrt(5)) + (eventRandom() - 0.5) * 0.62;
  });
  const leaderPaths = [];
  for (let index = 0; index < leaderCount; index += 1) {
    const leaderRandom = seeded(subSeed(recipe.seed, `leader-${index}`));
    const path = trunkPaths[index % trunkPaths.length];
    const riverRedGum = recipe.architecture === 'eucalypt-sympodial';
    const spottedGum = recipe.architecture === 'eucalypt-irregular-ascending';
    const startY = riverRedGum
      ? recipe.heightM * (0.25 + index * 0.026)
      : (spottedGum
        ? recipe.heightM * (0.32 + index * 0.035)
        : THREE.MathUtils.lerp(attachmentBand[0], attachmentBand[1], 0.16 + leaderRandom() * 0.38));
    const start = path.curve.getPoint(THREE.MathUtils.clamp(startY / path.top.y, 0.12, 0.74));
    let angle = leaderAngles[index] + (leaderRandom() - 0.5) * 0.42;
    const leanRadius = recipe.crown.widthM * (riverRedGum
      ? 0.11 + leaderRandom() * 0.12
      : 0.08 + leaderRandom() * 0.17);
    const end = new THREE.Vector3(
      recipe.crown.offsetXM * (0.35 + leaderRandom() * 0.4) + Math.cos(angle) * leanRadius,
      recipe.heightM * (riverRedGum
        ? 0.63 + leaderRandom() * 0.19
        : (spottedGum ? 0.72 + leaderRandom() * 0.18 : 0.78 + leaderRandom() * 0.18)),
      Math.sin(angle) * leanRadius * (recipe.crown.depthM / recipe.crown.widthM),
    );
    if (riverRedGum) {
      const targets = [
        [-0.22, 0.77, -0.08],
        [0.18, 0.84, 0.07],
        [0.015, 0.91, 0.14],
      ];
      const [tx, ty, tz] = targets[index % targets.length];
      end.set(
        recipe.crown.offsetXM + recipe.crown.widthM * tx,
        recipe.heightM * ty,
        recipe.crown.depthM * tz,
      );
      angle = Math.atan2(end.z - start.z, end.x - start.x);
    } else if (spottedGum) {
      const targets = [
        [-0.18, 0.8, -0.07],
        [0.15, 0.88, 0.08],
        [0.025, 0.94, 0.15],
      ];
      const [tx, ty, tz] = targets[index % targets.length];
      end.set(
        recipe.crown.offsetXM + recipe.crown.widthM * tx,
        recipe.heightM * ty,
        recipe.crown.depthM * tz,
      );
      angle = Math.atan2(end.z - start.z, end.x - start.x);
    }
    const radius = recipe.trunk.baseRadiusM * (0.3 + leaderRandom() * 0.12);
    addLoadedLimb(barkGeometries, start, end, radius, {
      lift: riverRedGum ? 0.18 : 0.24 + profile.lift * 0.42,
      sag: profile.sag * 0.18,
      recovery: 0.42,
      torsion: (leaderRandom() - 0.5) * profile.torsion * (riverRedGum ? 2.4 : 1),
      segments: riverRedGum ? 9 : 7,
      taper: 0.72,
    });
    const direction = new THREE.Vector3().subVectors(end, start).normalize();
    leaderPaths.push({ start: start.clone(), end: end.clone(), angle });
    const subtreeId = `leader-${index}`;
    foliageAnchors.push({ point: end.clone(), strength: 0.9 + leaderRandom() * 0.18, order: 0, subtreeId });
    growChildren(
      end,
      direction,
      radius * 0.62,
      recipe.crown.widthM * (0.19 + leaderRandom() * 0.07),
      1,
      angle,
      subtreeId,
      leaderRandom,
    );
  }

  for (let index = 0; index < primaryCount; index += 1) {
    const primaryRandom = seeded(subSeed(recipe.seed, `primary-${index}`));
    let bandT = index / Math.max(primaryCount - 1, 1);
    let eventAngle = null;
    if (recipe.architecture === 'scots-pine-decayed-whorls') {
      const whorlCount = Math.max(3, recipe.branches.whorls);
      const whorl = index % whorlCount;
      const local = Math.floor(index / whorlCount);
      const localCount = Math.ceil(primaryCount / whorlCount);
      bandT = whorl / Math.max(whorlCount - 1, 1);
      eventAngle = (local / localCount) * Math.PI * 2 + whorl * 0.61;
    } else if (recipe.architecture === 'coastal-cypress-flagged' && recipe.branches.attachmentBands) {
      const bands = recipe.branches.attachmentBands;
      bandT = bands[index % bands.length];
      eventAngle = (Math.floor(index / bands.length) / Math.ceil(primaryCount / bands.length)) * Math.PI * 2;
    }
    const path = trunkPaths[index % trunkPaths.length];
    const eventY = THREE.MathUtils.lerp(attachmentBand[0], attachmentBand[1], bandT)
      + (primaryRandom() - 0.5) * recipe.branches.attachmentScatterM;
    const lowerScaffoldFraction = recipe.architectureParameters?.lowerScaffoldFraction
      ?? recipe.branches.lowerScaffoldFraction
      ?? (recipe.branches.lowerPerTrunk / primaryCount);
    const leaderParent = bandT > lowerScaffoldFraction ? leaderPaths[index % leaderPaths.length] : null;
    const trunkT = THREE.MathUtils.clamp(eventY / path.top.y, 0.08, 0.9);
    const start = leaderParent
      ? leaderParent.start.clone().lerp(leaderParent.end, 0.18 + bandT * 0.48)
      : path.curve.getPoint(trunkT);
    let baseAngle = leaderParent
      ? leaderParent.angle + (index % 2 ? 1 : -1) * recipe.branches.forkSpread * (0.64 + primaryRandom() * 0.72)
      : (eventAngle ?? primaryAngles[index]) + (primaryRandom() - 0.5) * 0.48;
    if (recipe.architecture === 'coastal-cypress-flagged') {
      const windBias = recipe.environment?.windStrength ?? recipe.branches.outwardBias;
      const blendedX = Math.cos(baseAngle) * (1 - windBias * 0.62) + windBias * 0.62;
      const blendedZ = Math.sin(baseAngle) * (1 - windBias * 0.62);
      baseAngle = Math.atan2(blendedZ, blendedX);
    }
    const verticalTier = recipe.architecture === 'cottonwood-decurrent-tiered' ? bandT : 0.45;
    let radial = recipe.crown.widthM * 0.5 * recipe.branches.reach
      * profile.radialBias * (0.46 + primaryRandom() * 0.3) * (1 - verticalTier * 0.2);
    if (leaderParent) radial *= 0.54 + primaryRandom() * 0.16;
    if (recipe.architecture === 'coastal-cypress-flagged') {
      radial *= 0.68 + Math.max(0, Math.cos(baseAngle)) * 0.58;
    }
    const depthScale = recipe.crown.depthM / recipe.crown.widthM;
    const rise = recipe.branches.rise * radial * (0.72 + primaryRandom() * 0.45);
    const end = new THREE.Vector3(
      start.x + Math.cos(baseAngle) * radial + recipe.crown.offsetXM * (0.2 + bandT * 0.4),
      THREE.MathUtils.clamp(start.y + rise, crownBase * 0.62, recipe.heightM * 0.92),
      start.z + Math.sin(baseAngle) * radial * depthScale,
    );
    const radius = recipe.trunk.baseRadiusM * (0.3 - bandT * 0.08) * (0.82 + primaryRandom() * 0.28);
    addLoadedLimb(barkGeometries, start, end, radius, {
      lift: profile.lift + recipe.branches.rise * 0.25,
      sag: profile.sag + recipe.branches.weightSag * 0.4 + recipe.branches.droop * 0.78,
      recovery: profile.recovery,
      torsion: (primaryRandom() - 0.5) * profile.torsion,
      segments: 6,
      taper: profile.taper,
    });
    const direction = new THREE.Vector3().subVectors(end, start).normalize();
    growChildren(end, direction, radius * 0.68, radial * 0.52, 1, baseAngle, `primary-${index}`, primaryRandom);
  }

  if (foliageAnchors.length === 0) {
    foliageAnchors.push({ point: trunkTops[0].clone(), strength: 1, order: 0, subtreeId: 'fallback' });
  }

  const lobes = crownLobes(recipe);
  const eucalyptAnchors = ['eucalypt-sympodial', 'eucalypt-irregular-ascending'].includes(recipe.architecture)
    ? foliageAnchors.filter((anchor) => anchor.point.y > crownBase * 0.82)
    : [];
  const eucalyptGroupMap = new Map();
  for (const anchor of eucalyptAnchors) {
    const key = anchor.subtreeId ?? 'unassigned';
    if (!eucalyptGroupMap.has(key)) eucalyptGroupMap.set(key, []);
    eucalyptGroupMap.get(key).push(anchor);
  }
  const eucalyptGroups = [...eucalyptGroupMap.values()].filter((group) => group.length > 0);
  const clusterCount = recipe.crown.clusters;
  for (let index = 0; index < clusterCount; index += 1) {
    const lobe = lobes[index % lobes.length];
    let center;
    if (eucalyptGroups.length) {
      const group = eucalyptGroups[index % eucalyptGroups.length];
      const layer = Math.floor(index / eucalyptGroups.length);
      const anchor = group[layer % group.length];
      const partner = group[Math.floor(foliageRandom() * group.length)];
      const riverRedGum = recipe.architecture === 'eucalypt-sympodial';
      const spread = recipe.crown.clusterScaleM * (0.5 + foliageRandom() * (riverRedGum ? 0.82 : 0.72));
      center = anchor.point.clone();
      if (group.length > 1) center.lerp(partner.point, 0.08 + foliageRandom() * 0.36);
      center.add(new THREE.Vector3(
        (foliageRandom() - 0.5) * spread * 1.5,
        (foliageRandom() - (riverRedGum ? 0.72 : 0.58)) * spread * (riverRedGum ? 1.5 : 1.05),
        (foliageRandom() - 0.5) * spread * 1.25,
      ));
      center.x = THREE.MathUtils.clamp(
        center.x,
        recipe.crown.offsetXM - recipe.crown.widthM * 0.5,
        recipe.crown.offsetXM + recipe.crown.widthM * 0.5,
      );
      center.z = THREE.MathUtils.clamp(center.z, -recipe.crown.depthM * 0.5, recipe.crown.depthM * 0.5);
    } else {
      center = sampleCrownLobe(lobe, recipe, foliageRandom);
    }
    const scale = recipe.crown.clusterScaleM
      * (0.72 + recipe.crown.terminalPadScale * 0.35)
      * (recipe.crown.coverageScale ?? 1)
      * (0.86 + foliageRandom() * 0.3);
    const aspect = Math.max(0.5, ((recipe.crown.terminalPadAspect ?? profile.foliageAspect) + profile.foliageAspect) * 0.5);
    addLeafSpray(foliageGeometries, center, scale, aspect, recipe, foliageRandom);
  }

  barkGeometries.forEach((geometry) => applyBarkVertexColors(geometry, recipe));
  const barkGeometry = mergeGeometries(barkGeometries, false);
  const foliageGeometry = mergeGeometries(foliageGeometries, false);
  barkGeometries.forEach((geometry) => geometry.dispose());
  foliageGeometries.forEach((geometry) => geometry.dispose());
  barkGeometry.computeBoundingSphere();
  foliageGeometry.computeBoundingSphere();
  applyRoundedFoliageNormals(foliageGeometry, recipe);

  const barkMaterial = createTreeBarkMaterial(recipe, {
    vertexColors: true,
    roughness: 0.96,
  });
  const foliageMaterial = createTreeFoliageMaterial(recipe, {
    vertexColors: true,
    roughness: 0.92,
    // Crossed botanical cards otherwise turn nearly black when their plane
    // normal points away from the key light. A small foliage-coloured ambient
    // term keeps every spray readable without making it unlit.
    emissive: recipe.materials.foliage,
    emissiveIntensity: 0.24,
  });

  const group = new THREE.Group();
  group.name = recipe.id;
  const bark = new THREE.Mesh(barkGeometry, barkMaterial);
  bark.name = `${recipe.id}-recursive-wood`;
  bark.castShadow = true;
  bark.receiveShadow = true;
  const foliage = new THREE.Mesh(foliageGeometry, foliageMaterial);
  foliage.name = `${recipe.id}-broadleaf-sprays`;
  // Thousands of intersecting alpha-tested cards produce rectangular shadow
  // acne in WebGL. The crown still receives the ground/wood shadows; disabling
  // per-card casting removes those false black blades.
  foliage.castShadow = false;
  group.add(bark, foliage);
  group.userData = {
    treeArchitecture: recipe,
    activeControls: ezTreeTextureControlPaths(recipe),
  };

  const triangles = [barkGeometry, foliageGeometry].reduce((total, geometry) => {
    const count = geometry.index ? geometry.index.count : geometry.getAttribute('position').count;
    return total + count / 3;
  }, 0);
  return {
    group,
    recipe,
    triangles: Math.round(triangles),
    drawCalls: 2,
    trunkTops,
    foliageAnchors,
  };
}
