import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  applyRoundedFoliageNormals,
  createTreeBarkMaterial,
  createTreeFoliageMaterial,
  ezTreeTextureControlPaths,
  resolveEzTreeLeafControls,
  variedLeafSize,
} from '../tree-textures.js';

const PROFILES = {
  'broadleaf-sympodial': {
    name: 'smooth-barked-apple',
    species: 'angophora-costata',
    leaders: 3,
    orders: 4,
    forkHeightM: 1.35,
    primaryCount: 11,
    coverageBase: 1.9,
    sprayAllocation: 1.22,
    // Course-view LOD packets: each explicit blade represents a small
    // overlapping Angophora leaf group, so it remains legible at gameplay distance.
    leafRangeM: [0.18, 0.34],
    leafAspect: 0.38,
    sprayMultiplier: 1.28,
    rootMode: 'flared',
    leaderTargets: [
      [-0.2, 0.57, 0.11], [0.01, 0.66, -0.09], [0.2, 0.61, 0.14],
    ],
    lobes: [
      [-0.43, 0.27, 0.12, 0.58], [0.38, 0.32, -0.18, 0.54],
      [-0.34, 0.48, -0.2, 0.51], [0.29, 0.5, 0.22, 0.5],
      [-0.2, 0.66, 0.2, 0.47], [0.16, 0.69, -0.22, 0.46],
      [-0.04, 0.85, 0.08, 0.43], [0.4, 0.62, 0.02, 0.45],
      [-0.44, 0.59, -0.03, 0.44], [0.04, 0.47, -0.08, 0.5],
      [-0.12, 0.72, 0.04, 0.46],
    ],
  },
  'banyan-sympodial': {
    name: 'moreton-bay-fig',
    species: 'ficus-macrophylla',
    leaders: 5,
    orders: 4,
    forkHeightM: 2.8,
    primaryCount: 13,
    coverageBase: 1.52,
    sprayAllocation: 1.52,
    leafRangeM: [0.2, 0.4],
    leafAspect: 0.55,
    sprayMultiplier: 1.08,
    rootMode: 'buttress',
    leaderTargets: [
      [-0.29, 0.67, 0.15], [-0.15, 0.82, -0.17], [-0.07, 0.88, 0.1],
      [0.23, 0.76, -0.13], [0.32, 0.61, 0.18],
    ],
    lobes: [
      [-0.49, 0.34, 0.09, 0.59], [0.48, 0.36, -0.1, 0.58],
      [-0.42, 0.5, -0.25, 0.52], [-0.18, 0.54, 0.27, 0.5],
      [0.15, 0.53, -0.28, 0.5], [0.41, 0.52, 0.24, 0.53],
      [-0.31, 0.7, 0.16, 0.46], [-0.05, 0.74, -0.18, 0.48],
      [0.25, 0.72, 0.18, 0.48], [-0.14, 0.87, 0.08, 0.42],
      [0.19, 0.86, -0.08, 0.42],
    ],
  },
};

export function supportsAustralianBroadleafArchitecture(architecture) {
  return Object.hasOwn(PROFILES, architecture);
}

function hashSeed(seed, label) {
  let hash = (Number(seed) ^ 0x811c9dc5) >>> 0;
  for (let index = 0; index < label.length; index += 1) {
    hash ^= label.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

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

function numeric(recipe, paths, fallback) {
  for (const path of paths) {
    let result = recipe;
    for (const key of path.split('.')) result = result?.[key];
    if (Number.isFinite(result)) return result;
  }
  return fallback;
}

function barkColour(profile, recipe, localPosition, heightRatio, salt) {
  const wave = (Math.sin(localPosition.x * 7.31 + localPosition.y * 3.17 + localPosition.z * 9.07 + salt) + 1) * 0.5;
  if (profile.name === 'smooth-barked-apple') {
    const cream = new THREE.Color('#d4c6b1');
    const grey = new THREE.Color(recipe.materials?.bark ?? '#b9aaa0');
    const salmon = new THREE.Color(recipe.materials?.barkFresh ?? '#bd786b');
    const foot = new THREE.Color('#71645b');
    const smooth = grey.clone().lerp(cream, wave * 0.58);
    if (wave > 0.72) smooth.lerp(salmon, (wave - 0.72) * 1.8);
    return heightRatio < 0.08 ? foot.lerp(smooth, heightRatio / 0.08) : smooth;
  }
  const furrow = new THREE.Color('#48453f');
  const ridge = new THREE.Color(recipe.materials?.bark ?? '#675f52');
  const light = new THREE.Color('#837d70');
  const fissure = Math.pow(Math.max(0, Math.sin(Math.atan2(localPosition.z, localPosition.x) * 8 + localPosition.y * 2.1)), 6);
  return ridge.clone().lerp(light, wave * 0.32).lerp(furrow, fissure * 0.44);
}

function colourGeometry(geometry, profile, recipe, heightRatio, salt) {
  geometry.deleteAttribute('uv');
  const positions = geometry.getAttribute('position');
  const colours = new Float32Array(positions.count * 3);
  for (let index = 0; index < positions.count; index += 1) {
    const point = new THREE.Vector3(positions.getX(index), positions.getY(index), positions.getZ(index));
    const colour = barkColour(profile, recipe, point, heightRatio, salt);
    colours[index * 3] = colour.r;
    colours[index * 3 + 1] = colour.g;
    colours[index * 3 + 2] = colour.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geometry;
}

function cylinderBetween(start, end, radiusStart, radiusEnd, profile, recipe, salt, sides = 9) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = Math.max(0.001, direction.length());
  const geometry = new THREE.CylinderGeometry(radiusEnd, radiusStart, length, sides, 2, false);
  colourGeometry(geometry, profile, recipe, (start.y + end.y) * 0.5 / recipe.heightM, salt);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()));
  const midpoint = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  geometry.translate(midpoint.x, midpoint.y, midpoint.z);
  return geometry;
}

function addCollar(wood, point, radius, profile, recipe, salt) {
  const geometry = new THREE.SphereGeometry(radius * 0.65, 8, 6);
  colourGeometry(geometry, profile, recipe, point.y / recipe.heightM, salt);
  geometry.scale(1, 0.68, 1);
  geometry.translate(point.x, point.y, point.z);
  wood.push(geometry);
}

function taperedTube(points, radius, profile, recipe, salt, sides = 9, endRatio = 0.11) {
  const positions = [];
  const indices = [];
  const up = new THREE.Vector3(0, 1, 0);
  let previousSide = null;
  for (let ring = 0; ring < points.length; ring += 1) {
    const before = points[Math.max(0, ring - 1)];
    const after = points[Math.min(points.length - 1, ring + 1)];
    const tangent = new THREE.Vector3().subVectors(after, before).normalize();
    let side = new THREE.Vector3().crossVectors(tangent, up);
    if (side.lengthSq() < 0.002) side = previousSide?.clone() ?? new THREE.Vector3(1, 0, 0);
    side.normalize();
    if (previousSide && side.dot(previousSide) < 0) side.negate();
    previousSide = side.clone();
    const binormal = new THREE.Vector3().crossVectors(tangent, side).normalize();
    const t = ring / Math.max(1, points.length - 1);
    const ringRadius = radius * Math.pow(THREE.MathUtils.lerp(1, endRatio, t), 0.78);
    for (let radial = 0; radial < sides; radial += 1) {
      const angle = radial / sides * Math.PI * 2;
      const point = points[ring].clone()
        .addScaledVector(side, Math.cos(angle) * ringRadius)
        .addScaledVector(binormal, Math.sin(angle) * ringRadius);
      positions.push(point.x, point.y, point.z);
      if (ring > 0) {
        const current = ring * sides + radial;
        const previous = (ring - 1) * sides + radial;
        const currentNext = ring * sides + (radial + 1) % sides;
        const previousNext = (ring - 1) * sides + (radial + 1) % sides;
        indices.push(previous, current, previousNext, previousNext, current, currentNext);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  colourGeometry(geometry, profile, recipe, points[0].y / recipe.heightM, salt);
  return geometry;
}

function addLoadedPath(wood, start, end, radius, profile, recipe, options, salt) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = direction.length();
  const perpendicular = new THREE.Vector3(-direction.z, 0, direction.x);
  if (perpendicular.lengthSq() > 0.001) perpendicular.normalize();
  const controlA = start.clone().addScaledVector(direction, 0.25)
    .add(new THREE.Vector3(0, length * options.lift, 0))
    .addScaledVector(perpendicular, length * options.side);
  const controlB = start.clone().addScaledVector(direction, 0.72)
    .add(new THREE.Vector3(0, -length * options.load - length * options.recovery * 0.16, 0))
    .addScaledVector(perpendicular, -length * options.side * 0.48);
  const curve = new THREE.CubicBezierCurve3(start, controlA, controlB, end);
  const points = Array.from({ length: options.segments + 1 }, (_, index) => curve.getPoint(index / options.segments));
  if (radius > recipe.trunk.baseRadiusM * 0.42) addCollar(wood, start, radius, profile, recipe, salt);
  wood.push(taperedTube(points, radius, profile, recipe, salt, 9, options.endRatio ?? 0.11));
  return points;
}

function buttressGeometry(angle, height, reach, width, profile, recipe, salt) {
  const radial = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
  const tangent = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
  const vertices = [];
  const stations = [
    { radius: 0.18, y: height, half: width * 0.18 },
    { radius: reach * 0.1, y: height * 0.67, half: width * 0.42 },
    { radius: reach * 0.27, y: height * 0.27, half: width * 0.5 },
    { radius: reach * 0.58, y: 0.12, half: width * 0.3 },
    { radius: reach * 0.62, y: 0.025, half: width * 0.18 },
  ];
  for (const station of stations) {
    for (const side of [-1, 1]) {
      const point = radial.clone().multiplyScalar(station.radius).addScaledVector(tangent, station.half * side);
      vertices.push(point.x, station.y, point.z);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  const indices = [];
  for (let station = 0; station < stations.length - 1; station += 1) {
    const a = station * 2;
    const b = a + 2;
    indices.push(a, b, a + 1, a + 1, b, b + 1);
  }
  for (let station = 0; station < stations.length - 1; station += 1) {
    const a = station * 2;
    const b = a + 2;
    indices.push(a, b + 1, b, a, a + 1, b + 1);
  }
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  colourGeometry(geometry, profile, recipe, 0.03, salt);
  return geometry;
}

function addRootSystem(wood, profile, recipe) {
  const count = profile.rootMode === 'buttress'
    ? Math.round(numeric(recipe, ['roots.buttressCount'], 9))
    : 6;
  const reach = profile.rootMode === 'buttress'
    ? numeric(recipe, ['roots.buttressPlateRadiusM'], 6.4)
    : recipe.trunk.baseRadiusM * 2.6;
  for (let index = 0; index < count; index += 1) {
    const random = seeded(hashSeed(recipe.seed, `${profile.name}-root-${index}`));
    const angle = index * Math.PI * 2 / count + (random() - 0.5) * 0.42;
    const localReach = reach * (0.58 + random() * 0.48);
    if (profile.rootMode === 'buttress') {
      wood.push(buttressGeometry(
        angle,
        numeric(recipe, ['roots.buttressHeightM'], 2.65) * (0.68 + random() * 0.44),
        localReach,
        recipe.trunk.baseRadiusM * (0.46 + random() * 0.34),
        profile, recipe, 200 + index,
      ));
    }
    const start = new THREE.Vector3(Math.cos(angle) * recipe.trunk.baseRadiusM * 0.2, recipe.trunk.baseRadiusM * 0.28, Math.sin(angle) * recipe.trunk.baseRadiusM * 0.2);
    const end = new THREE.Vector3(Math.cos(angle) * localReach, 0.035, Math.sin(angle) * localReach);
    addLoadedPath(wood, start, end, recipe.trunk.baseRadiusM * (profile.rootMode === 'buttress' ? 0.24 : 0.14), profile, recipe, {
      lift: 0, load: 0.02, recovery: 0, side: (random() - 0.5) * 0.05, segments: 5,
      endRatio: profile.rootMode === 'buttress' ? 0.28 : 0.18,
    }, 260 + index * 10);
  }
}

function branchDirection(direction, yaw, pitch, torsion) {
  const angle = Math.atan2(direction.z, direction.x) + yaw + torsion;
  const y = THREE.MathUtils.clamp(direction.y + pitch, -0.42, 0.72);
  const planar = Math.sqrt(Math.max(0.08, 1 - y * y));
  return new THREE.Vector3(Math.cos(angle) * planar, y, Math.sin(angle) * planar).normalize();
}

function addLeaf(positions, indices, colours, uvs, center, direction, length, aspect, roll, recipe, profile, random) {
  let normal = new THREE.Vector3(-direction.z, 0.34, direction.x).normalize();
  normal.applyAxisAngle(direction, roll);
  let side = new THREE.Vector3().crossVectors(normal, direction);
  if (side.lengthSq() < 0.001) side.set(1, 0, 0);
  side.normalize();
  const forward = new THREE.Vector3().crossVectors(side, normal).normalize();
  const offset = positions.length / 3;
  const halfWidth = length * aspect;
  const points = [
    center.clone().addScaledVector(forward, length * 0.58),
    center.clone().addScaledVector(side, halfWidth),
    center.clone().addScaledVector(forward, -length * 0.44),
    center.clone().addScaledVector(side, -halfWidth),
  ];
  for (const point of points) positions.push(point.x, point.y, point.z);
  indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
  uvs.push(0.5, 1, 1, 0.5, 0.5, 0, 0, 0.5);
  const base = new THREE.Color(recipe.materials?.foliage ?? '#294a31');
  const tip = new THREE.Color(profile.name === 'smooth-barked-apple' ? '#536947' : (recipe.materials?.foliageTip ?? '#4d6540'));
  let mix = random() * 0.35;
  const newGrowth = profile.name === 'smooth-barked-apple' && random() < numeric(recipe, ['foliage.newGrowthRatio'], 0.08);
  const colour = newGrowth
    ? base.lerp(new THREE.Color(recipe.materials?.foliageTip ?? '#9a633c'), 0.72 + random() * 0.24)
    : base.lerp(tip, mix);
  for (let vertex = 0; vertex < 4; vertex += 1) colours.push(colour.r, colour.g, colour.b);
}

function buildFoliageGeometry(wood, supports, profile, recipe, sprayCount) {
  const positions = [];
  const indices = [];
  const colours = [];
  const uvs = [];
  const leafBudget = numeric(recipe, ['crown.needleDensity'], profile.name === 'moreton-bay-fig' ? 620 : 420);
  const legacyLeavesPerSpray = Math.round(THREE.MathUtils.clamp(
    leafBudget / (profile.name === 'smooth-barked-apple' ? 14 : 11),
    profile.name === 'smooth-barked-apple' ? 24 : 30,
    profile.name === 'smooth-barked-apple' ? 36 : 58,
  ));
  const leafControls = resolveEzTreeLeafControls(recipe, {
    count: legacyLeavesPerSpray,
    start: 0.1,
    size: profile.leafRangeM[0],
    sizeVariance: 0,
    angle: 0,
  });
  const leavesPerSpray = leafControls.countIsExplicit ? leafControls.count : legacyLeavesPerSpray;
  const sprayScale = recipe.crown.clusterScaleM * profile.sprayMultiplier;
  const crownBottom = Math.max(recipe.heightM - recipe.crown.heightM, profile.forkHeightM);

  for (let sprayIndex = 0; sprayIndex < sprayCount; sprayIndex += 1) {
    const random = seeded(hashSeed(recipe.seed, `${profile.name}-spray-${sprayIndex}`));
    const support = supports[sprayIndex % supports.length];
    const maxStart = Math.max(0, support.points.length - 3);
    const startIndex = Math.min(maxStart, Math.floor(random() * (maxStart + 1)));
    const first = support.points[startIndex];
    const last = support.points[Math.min(support.points.length - 1, startIndex + 2)];
    const parentDirection = new THREE.Vector3().subVectors(last, first).normalize();
    const attachment = first.clone().lerp(last, 0.12 + random() * 0.78);
    const fork = random() < 0.5 ? -1 : 1;
    const bearer = branchDirection(parentDirection, fork * (0.32 + random() * 0.78), -0.12 + random() * 0.28, (random() - 0.5) * 0.48);
    const bearerLength = sprayScale * (profile.name === 'moreton-bay-fig' ? 1.35 + random() * 1.65 : 1.1 + random() * 1.55);
    const bearerEnd = attachment.clone().addScaledVector(bearer, bearerLength);
    bearerEnd.x = THREE.MathUtils.clamp(bearerEnd.x, recipe.crown.offsetXM - recipe.crown.widthM * 0.515, recipe.crown.offsetXM + recipe.crown.widthM * 0.515);
    bearerEnd.z = THREE.MathUtils.clamp(bearerEnd.z, -recipe.crown.depthM * 0.515, recipe.crown.depthM * 0.515);
    bearerEnd.y = THREE.MathUtils.clamp(bearerEnd.y, crownBottom * 0.7, recipe.heightM * 0.995);
    wood.push(cylinderBetween(attachment, bearerEnd, 0.014, 0.004, profile, recipe, 8000 + sprayIndex, 5));
    const forkOrigin = attachment.clone().lerp(bearerEnd, 0.42 + random() * 0.13);
    const lateralLength = bearerLength * (0.36 + random() * 0.18);
    const lateralDirections = [
      branchDirection(bearer, 0.48 + random() * 0.38, 0.04 + random() * 0.2, (random() - 0.5) * 0.26),
      branchDirection(bearer, -0.48 - random() * 0.38, -0.04 + random() * 0.18, (random() - 0.5) * 0.26),
    ];
    const lateralEnds = lateralDirections.map((direction, lateralIndex) => {
      const end = forkOrigin.clone().addScaledVector(direction, lateralLength * (0.84 + random() * 0.24));
      end.x = THREE.MathUtils.clamp(end.x, recipe.crown.offsetXM - recipe.crown.widthM * 0.52, recipe.crown.offsetXM + recipe.crown.widthM * 0.52);
      end.z = THREE.MathUtils.clamp(end.z, -recipe.crown.depthM * 0.52, recipe.crown.depthM * 0.52);
      end.y = THREE.MathUtils.clamp(end.y, crownBottom * 0.68, recipe.heightM * 0.998);
      wood.push(cylinderBetween(forkOrigin, end, 0.009, 0.003, profile, recipe, 12000 + sprayIndex * 2 + lateralIndex, 5));
      return end;
    });
    const leafPaths = [
      { start: attachment, end: bearerEnd, direction: bearer },
      { start: forkOrigin, end: lateralEnds[0], direction: lateralDirections[0] },
      { start: forkOrigin, end: lateralEnds[1], direction: lateralDirections[1] },
    ];
    for (let leafIndex = 0; leafIndex < leavesPerSpray; leafIndex += 1) {
      const leafPath = leafPaths[leafIndex % leafPaths.length];
      const localIndex = Math.floor(leafIndex / leafPaths.length);
      const localCount = Math.ceil(leavesPerSpray / leafPaths.length);
      const t = localIndex / Math.max(1, localCount - 1);
      const radial = new THREE.Vector3(-leafPath.direction.z, 0.18 + random() * 0.2, leafPath.direction.x).normalize();
      const center = leafPath.start.clone().lerp(
        leafPath.end,
        leafControls.start + t * (1 - leafControls.start),
      )
        .addScaledVector(radial, (leafIndex % 2 ? 1 : -1) * bearerLength * (0.035 + random() * 0.065));
      center.y += (random() - 0.55) * bearerLength * 0.07;
      const [minimumLeaf, maximumLeaf] = profile.leafRangeM;
      const length = variedLeafSize(minimumLeaf + random() * (maximumLeaf - minimumLeaf), leafControls, random);
      addLeaf(positions, indices, colours, uvs, center, leafPath.direction, length, profile.leafAspect, leafControls.angleRadians + (random() - 0.5) * Math.PI * 1.8, recipe, profile, random);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function buildAustralianBroadleafTree(recipe) {
  const profile = PROFILES[recipe?.architecture];
  if (!profile || recipe.species !== profile.species) {
    throw new Error('buildAustralianBroadleafTree requires a supported matching Australian broadleaf recipe');
  }
  const wood = [];
  const supports = [];
  const foliageAnchors = [];
  const coverage = THREE.MathUtils.clamp(numeric(recipe, ['crown.coverageScale'], 1), 0.35, 2.5);
  const orders = Math.round(THREE.MathUtils.clamp(numeric(recipe, ['architectureParameters.branchOrders', 'branches.branchOrders', 'branches.hierarchyDepth'], profile.orders), 3, 5));
  const continuation = numeric(recipe, ['architectureParameters.continuationBias', 'branches.continuationBias'], profile.name === 'moreton-bay-fig' ? 0.64 : 0.7);
  const torsion = numeric(recipe, ['architectureParameters.planTorsion', 'branches.planTorsion', 'branches.torsion'], profile.name === 'moreton-bay-fig' ? 0.34 : 0.42);
  const recovery = numeric(recipe, ['architectureParameters.terminalRecovery', 'branches.terminalRecovery', 'branches.tipRecovery'], profile.name === 'moreton-bay-fig' ? 0.3 : 0.28);
  const load = numeric(recipe, ['architectureParameters.midspanSag', 'branches.midspanSag', 'branches.weightSag'], recipe.branches.weightSag) + recipe.branches.droop * 0.35;
  const crownBottom = Math.max(recipe.heightM - recipe.crown.heightM, profile.forkHeightM);
  const depthRatio = recipe.crown.depthM / recipe.crown.widthM;

  addRootSystem(wood, profile, recipe);

  const base = new THREE.Vector3(0, 0, 0);
  const fork = new THREE.Vector3(recipe.crown.offsetXM * 0.08, profile.forkHeightM, 0);
  const boleRandom = seeded(hashSeed(recipe.seed, `${profile.name}-bole`));
  const boleControlA = new THREE.Vector3((boleRandom() - 0.5) * recipe.trunk.curve, fork.y * 0.32, (boleRandom() - 0.5) * recipe.trunk.curve);
  const boleControlB = new THREE.Vector3(fork.x - recipe.trunk.curve * 0.18, fork.y * 0.74, recipe.trunk.curve * 0.12);
  const boleCurve = new THREE.CubicBezierCurve3(base, boleControlA, boleControlB, fork);
  const bolePoints = Array.from({ length: 7 }, (_, index) => boleCurve.getPoint(index / 6));
  wood.push(taperedTube(bolePoints, recipe.trunk.baseRadiusM * 1.32, profile, recipe, 100, 12, 0.62));

  const leaderCount = Math.min(profile.leaderTargets.length, Math.max(2, Math.round(numeric(recipe, ['architectureParameters.codominantLeaderCount', 'trunk.count'], profile.leaders))));
  const leaderPaths = [];
  for (let index = 0; index < leaderCount; index += 1) {
    const random = seeded(hashSeed(recipe.seed, `${profile.name}-leader-${index}`));
    const [nx, ny, nz] = profile.leaderTargets[index];
    const start = fork.clone().add(new THREE.Vector3((random() - 0.5) * recipe.trunk.spacingM, random() * 0.28, (random() - 0.5) * recipe.trunk.spacingM));
    const end = new THREE.Vector3(
      recipe.crown.offsetXM + nx * recipe.crown.widthM * (0.72 + random() * 0.12),
      recipe.heightM * (ny + (random() - 0.5) * 0.035),
      nz * recipe.crown.depthM,
    );
    const path = addLoadedPath(wood, start, end, recipe.trunk.baseRadiusM * (0.55 - index * 0.035), profile, recipe, {
      lift: 0.15 + recipe.branches.rise * 0.28,
      load: load * (profile.name === 'moreton-bay-fig' ? 0.42 : 0.28),
      recovery,
      side: (random() - 0.5) * torsion * 0.32,
      segments: 9,
    }, 400 + index * 20);
    leaderPaths.push(path);
  }

  function retain(path, copies, id, startRatio = 0.22) {
    const outer = path.slice(Math.max(0, Math.floor(path.length * startRatio)));
    for (let copy = 0; copy < copies; copy += 1) supports.push({ points: outer, id: `${id}-${copy}` });
  }

  leaderPaths.forEach((path, index) => {
    retain(path, profile.name === 'moreton-bay-fig' ? 5 : 3, `leader-${index}`, 0.34);
  });

  function grow(start, initialDirection, radius, length, order, familyId) {
    if (order >= orders || radius < 0.015 || length < 0.72) return;
    const retentionRandom = seeded(hashSeed(recipe.seed, `${profile.name}-${familyId}-o${order}-retention`));
    const thirdChance = THREE.MathUtils.clamp(
      (profile.name === 'moreton-bay-fig' ? 0.31 : 0.18)
        + (coverage * profile.coverageBase - 0.7) * 0.52
        + recipe.branches.interiorSprays * 0.035,
      0,
      0.88,
    );
    const childCount = order < orders - 1 && retentionRandom() < thirdChance ? 3 : 2;
    for (let child = 0; child < childCount; child += 1) {
      const random = seeded(hashSeed(recipe.seed, `${profile.name}-${familyId}-o${order}-c${child}`));
      const continuing = child === 0;
      const sign = child === 1 ? 1 : (child === 2 ? -1 : (random() < 0.5 ? -1 : 1));
      const forkMultiplier = profile.name === 'smooth-barked-apple'
        ? (continuing ? 0.3 : 1.42)
        : (continuing ? 0.42 : 0.78);
      const yaw = sign * recipe.branches.forkSpread * forkMultiplier * (0.76 + random() * 0.42);
      const pitch = recipe.branches.rise * (continuing ? 0.24 : 0.1) + (random() - 0.43) * 0.17;
      const direction = branchDirection(initialDirection, yaw, pitch, (random() - 0.5) * torsion);
      const childLength = length * (continuing ? 0.63 + continuation * 0.1 : 0.51 + (1 - continuation) * 0.16) * (0.92 + random() * 0.13);
      const end = start.clone().addScaledVector(direction, childLength);
      end.x = THREE.MathUtils.clamp(end.x, recipe.crown.offsetXM - recipe.crown.widthM * 0.5, recipe.crown.offsetXM + recipe.crown.widthM * 0.5);
      end.z = THREE.MathUtils.clamp(end.z, -recipe.crown.depthM * 0.5, recipe.crown.depthM * 0.5);
      end.y = THREE.MathUtils.clamp(end.y, crownBottom * 0.65, recipe.heightM * 0.985);
      const childRadius = radius * (continuing ? 0.68 : 0.54) * (0.94 + random() * 0.08);
      const path = addLoadedPath(wood, start, end, childRadius, profile, recipe, {
        lift: 0.1 + recipe.branches.rise * 0.18,
        load: load * (0.58 + order * 0.1),
        recovery,
        side: (random() - 0.5) * torsion * 0.34,
        segments: order < 2 ? 6 : 4,
      }, 1000 + familyId * 90 + order * 10 + child);
      if (order >= orders - 2) {
        retain(path, 1, `terminal-${familyId}-${order}-${child}`, 0);
        foliageAnchors.push({ point: end.clone(), direction, order, subtreeId: `${profile.name}-lobe-${familyId}` });
      } else if (order === 1) {
        retain(path, profile.name === 'moreton-bay-fig' ? 3 : 2, `secondary-${familyId}-${child}`, 0.08);
      }
      grow(end, direction, childRadius, childLength, order + 1, familyId * 3 + child + 1);
    }
  }

  if (profile.name === 'smooth-barked-apple') {
    leaderPaths.forEach((path, index) => {
      const end = path.at(-1);
      const direction = new THREE.Vector3().subVectors(end, path.at(-2)).normalize();
      grow(
        end,
        direction,
        recipe.trunk.baseRadiusM * (0.22 - index * 0.018),
        recipe.crown.widthM * (0.15 + index * 0.012),
        1,
        60 + index,
      );
    });
  }

  const primaryCount = Math.min(profile.lobes.length, Math.max(7, Math.round(numeric(recipe, ['architectureParameters.primaryPerTree'], profile.primaryCount))));
  const primaryEndpoints = [];
  for (let index = 0; index < primaryCount; index += 1) {
    const random = seeded(hashSeed(recipe.seed, `${profile.name}-primary-${index}`));
    const [nx, ny, nz, mass] = profile.lobes[index];
    const leader = leaderPaths[index % leaderPaths.length];
    const attachT = THREE.MathUtils.clamp(0.12 + (index % 4) * 0.1 + (random() - 0.5) * recipe.branches.attachmentScatterM / recipe.heightM, 0.08, 0.62);
    const start = leader[Math.min(leader.length - 2, Math.max(1, Math.floor(attachT * leader.length)))].clone();
    const target = new THREE.Vector3(
      recipe.crown.offsetXM + nx * recipe.crown.widthM * recipe.branches.reach * (0.92 + random() * 0.1),
      crownBottom + ny * (recipe.heightM - crownBottom) + (random() - 0.5) * recipe.heightM * 0.025,
      nz * recipe.crown.depthM * (0.94 + random() * 0.08),
    );
    target.x = THREE.MathUtils.clamp(target.x, recipe.crown.offsetXM - recipe.crown.widthM * 0.5, recipe.crown.offsetXM + recipe.crown.widthM * 0.5);
    target.z = THREE.MathUtils.clamp(target.z, -recipe.crown.depthM * 0.5, recipe.crown.depthM * 0.5);
    const radius = recipe.trunk.baseRadiusM * mass * (0.88 + random() * 0.13);
    const path = addLoadedPath(wood, start, target, radius, profile, recipe, {
      lift: (index < 2 ? 0.19 : 0.13) + recipe.branches.rise * 0.24,
      load: load * (index < 2 ? 1.05 : 0.72),
      recovery,
      side: (random() - 0.5) * torsion * 0.48,
      segments: 8,
    }, 600 + index * 20);
    retain(path, profile.name === 'moreton-bay-fig' ? 7 : 5, `primary-${index}`, 0.16);
    const direction = new THREE.Vector3().subVectors(path.at(-1), path.at(-2)).normalize();
    primaryEndpoints.push(target.clone());
    grow(target, direction, radius * 0.65, recipe.crown.widthM * recipe.branches.reach * (0.095 + mass * 0.075), 1, index + 1);
  }

  if (!supports.length) throw new Error(`${profile.name} produced no foliage support paths`);
  const requestedSprays = Math.round(THREE.MathUtils.clamp(recipe.crown.clusters, 120, 800));
  const innerRetention = 0.78 + (recipe.crown.coreFill ?? 0) * 0.34 + (recipe.crown.cohesion ?? 0.5) * 0.12;
  const sprayCount = Math.round(requestedSprays * coverage * profile.sprayAllocation * innerRetention);
  const foliageGeometry = buildFoliageGeometry(wood, supports, profile, recipe, sprayCount);
  applyRoundedFoliageNormals(foliageGeometry, recipe);
  const barkGeometry = mergeGeometries(wood, false);
  wood.forEach((geometry) => geometry.dispose());
  barkGeometry.computeBoundingSphere();

  const barkMaterial = createTreeBarkMaterial(recipe, {
    vertexColors: true,
    roughness: profile.name === 'smooth-barked-apple' ? 0.82 : 0.96,
  });
  const foliageMaterial = createTreeFoliageMaterial(recipe, {
    vertexColors: true,
    roughness: profile.name === 'moreton-bay-fig' ? 0.58 : 0.84,
    emissive: recipe.materials?.foliage ?? '#294a31',
    emissiveIntensity: 0.18,
  });
  const group = new THREE.Group();
  group.name = recipe.id;
  const bark = new THREE.Mesh(barkGeometry, barkMaterial);
  bark.name = `${recipe.id}-${profile.name}-wood`;
  bark.castShadow = true;
  bark.receiveShadow = true;
  const foliage = new THREE.Mesh(foliageGeometry, foliageMaterial);
  foliage.name = `${recipe.id}-${profile.name}-leaves`;
  foliage.castShadow = false;
  group.add(bark, foliage);
  const coverageStats = {
    mode: 'terminal-retention-and-path-allocation',
    coverageScale: coverage,
    retainedTerminalPaths: supports.length,
    sprayCount,
    leafPrimitiveLengthM: profile.leafRangeM,
    spraySizeControl: 'crown.clusterScaleM',
  };
  group.userData = {
    treeArchitecture: recipe,
    familyBuilder: 'australian-broadleaf-tree',
    form: profile.name,
    foliageCoverage: coverageStats,
    consumedControls: [
      'heightM', 'trunk.count', 'trunk.spacingM', 'trunk.baseRadiusM', 'trunk.curve',
      'branches.reach', 'branches.rise', 'branches.droop', 'branches.interiorSprays',
      'branches.attachmentScatterM', 'branches.weightSag', 'branches.forkSpread',
      'architectureParameters.primaryPerTree', 'architectureParameters.branchOrders',
      'architectureParameters.continuationBias', 'architectureParameters.planTorsion',
      'architectureParameters.midspanSag', 'architectureParameters.terminalRecovery',
      'crown.widthM', 'crown.depthM', 'crown.heightM', 'crown.offsetXM', 'crown.cohesion',
      'crown.coreFill', 'crown.clusters', 'crown.clusterScaleM', 'crown.needleDensity',
      'crown.coverageScale', 'roots.buttressCount', 'roots.buttressPlateRadiusM',
      ...ezTreeTextureControlPaths(recipe),
    ],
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
    trunkTops: [...leaderPaths.map((path) => path.at(-1)), ...primaryEndpoints],
    foliageAnchors,
    foliageStats: coverageStats,
  };
}
