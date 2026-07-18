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

// Dedicated mature-oak builder. The oak silhouette is authored as a graph of
// load-bearing paths: fused bole -> unequal codominants -> arching scaffolds ->
// branch-bound foliage lobes. It deliberately does not share the generic
// persistent-leader/radial-primary assumptions used by the broad family spike.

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

const FORM_PROFILES = {
  'quercus-lobata': {
    key: 'diablo-valley-oak',
    forkRatio: 0.255,
    defaultLeaders: 3,
    leaderSpread: 0.84,
    upperReach: 0.22,
    lowerReach: 1.08,
    crownRise: 0.94,
    crownShoulder: 0.65,
    openness: 0.28,
    foliageScale: 1.03,
    foliageDensity: 1.02,
    leafAspect: 0.72,
    lowScaffoldShare: 0.3,
    sag: 0.11,
    recovery: 0.18,
    targetXScale: 0.86,
    targetZScale: 1.05,
    bearerCoverFraction: 0.12,
    leaderRadiusScale: 1,
    branchRadiusScale: 1,
    palette: ['#38342e', '#5c554a', '#777064'],
  },
  'quercus-robur': {
    key: 'english-open-grown',
    forkRatio: 0.175,
    defaultLeaders: 4,
    leaderSpread: 0.88,
    upperReach: 0.25,
    lowerReach: 1.02,
    crownRise: 0.98,
    crownShoulder: 0.76,
    openness: 0.1,
    foliageScale: 1.12,
    foliageDensity: 1.18,
    leafAspect: 0.84,
    lowScaffoldShare: 0.36,
    sag: 0.08,
    recovery: 0.19,
    targetXScale: 0.78,
    targetZScale: 0.9,
    bearerCoverFraction: 0.34,
    leaderRadiusScale: 1,
    branchRadiusScale: 1,
    palette: ['#37332d', '#575044', '#70695c'],
  },
  'quercus-virginiana': {
    key: 'maintained-island-live-oak',
    forkRatio: 0.285,
    defaultLeaders: 3,
    leaderSpread: 0.84,
    upperReach: 0.2,
    lowerReach: 1.14,
    crownRise: 0.9,
    crownShoulder: 0.7,
    openness: 0.08,
    foliageScale: 1.14,
    foliageDensity: 1.2,
    leafAspect: 0.68,
    lowScaffoldShare: 0.24,
    sag: 0.12,
    recovery: 0.22,
    targetXScale: 0.8,
    targetZScale: 0.96,
    bearerCoverFraction: 1,
    leaderRadiusScale: 0.78,
    branchRadiusScale: 0.8,
    palette: ['#292a26', '#4b4941', '#656258'],
  },
};

function profileFor(recipe) {
  const speciesProfile = FORM_PROFILES[recipe.species] ?? FORM_PROFILES['quercus-robur'];
  const maintained = recipe.formProfile === 'maintained-island-live-oak';
  return {
    ...speciesProfile,
    key: maintained ? 'maintained-island-live-oak' : speciesProfile.key,
    forkRatio: speciesProfile.forkRatio * 0.45 + recipe.trunk.clearRatio * 0.55,
  };
}

export function supportsOakRecipe(recipe) {
  return Boolean(FORM_PROFILES[recipe?.species])
    || recipe?.architecture === 'oak-open-grown-arching'
    || /^quercus-/.test(recipe?.formProfile ?? '');
}

function cylinderBetween(start, end, radiusStart, radiusEnd, radialSegments = 8) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = Math.max(direction.length(), 0.001);
  const geometry = new THREE.CylinderGeometry(radiusEnd, radiusStart, length, radialSegments, 1, false);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    direction.normalize(),
  ));
  geometry.translate(
    (start.x + end.x) * 0.5,
    (start.y + end.y) * 0.5,
    (start.z + end.z) * 0.5,
  );
  return geometry;
}

function makePath(points) {
  return new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5);
}

function prefixPath(curve, endT, samples = 7) {
  return makePath(Array.from(
    { length: samples },
    (_, index) => curve.getPoint(endT * index / (samples - 1)),
  ));
}

function addTaperedPath(geometries, curve, radiusStart, radiusEnd, segments, collar = true) {
  if (collar && radiusStart > 0.08) {
    const collarGeometry = new THREE.SphereGeometry(radiusStart * 0.9, 8, 6);
    const start = curve.getPoint(0);
    collarGeometry.scale(1.08, 0.78, 1.08);
    collarGeometry.translate(start.x, start.y, start.z);
    geometries.push(collarGeometry);
  }
  let previous = curve.getPoint(0);
  for (let segment = 1; segment <= segments; segment += 1) {
    const t0 = (segment - 1) / segments;
    const t1 = segment / segments;
    const next = curve.getPoint(t1);
    const startRadius = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t0, 0.82));
    const endRadius = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t1, 0.82));
    geometries.push(cylinderBetween(previous, next, startRadius, Math.max(0.012, endRadius)));
    previous = next;
  }
}

function curveFrame(direction) {
  const flat = new THREE.Vector3(direction.x, 0, direction.z);
  if (flat.lengthSq() < 0.0001) flat.set(1, 0, 0);
  flat.normalize();
  return {
    forward: flat,
    side: new THREE.Vector3(-flat.z, 0, flat.x),
  };
}

function blendAzimuth(a, b, amount) {
  const x = Math.cos(a) * (1 - amount) + Math.cos(b) * amount;
  const z = Math.sin(a) * (1 - amount) + Math.sin(b) * amount;
  return Math.atan2(z, x);
}

// A loaded oak limb is not an endpoint rotated downward. Its first third rises
// into a shoulder, its unsupported outer span sags, and the terminal tangent
// recovers. Separate plan offsets prevent a front-correct curve becoming a
// straight stick in side view.
function loadedOakPath(start, azimuth, reach, options) {
  const {
    rise,
    sag,
    recovery,
    torsion,
    endLift = 0,
  } = options;
  const forward = new THREE.Vector3(Math.cos(azimuth), 0, Math.sin(azimuth));
  const side = new THREE.Vector3(-forward.z, 0, forward.x);
  const target = start.clone()
    .addScaledVector(forward, reach)
    .addScaledVector(side, reach * torsion * -0.18)
    .add(new THREE.Vector3(0, reach * (-sag * 0.34 + recovery * 0.22 + endLift), 0));
  return loadedOakPathTo(start, target, {
    rise,
    sag: sag * 0.86,
    recovery,
    torsion,
  });
}

export function loadedOakPathTo(start, target, options) {
  const { rise, sag, recovery, torsion } = options;
  const horizontal = new THREE.Vector3(target.x - start.x, 0, target.z - start.z);
  const reach = Math.max(0.8, horizontal.length());
  const forward = horizontal.normalize();
  const side = new THREE.Vector3(-forward.z, 0, forward.x);
  const lineY = (t) => THREE.MathUtils.lerp(start.y, target.y, t);
  const shoulder = start.clone().lerp(target, 0.3)
    .addScaledVector(side, reach * torsion * 0.58);
  shoulder.y = lineY(0.3) + reach * (0.055 + rise * 0.14);
  const loaded = start.clone().lerp(target, 0.73)
    .addScaledVector(side, reach * torsion * -0.16);
  loaded.y = Math.min(
    lineY(0.73) - reach * sag * 0.56,
    target.y - reach * (0.028 + recovery * 0.09),
  );
  // One cubic supplies a continuous tangent through shoulder, loaded
  // midspan and recovered tip. The final control is guaranteed below the
  // terminal, so recovery is curvature rather than an angled last segment.
  return new THREE.CubicBezierCurve3(start.clone(), shoulder, loaded, target.clone());
}

function ascendingAxisPath(start, target, torsion, crook = 0) {
  const direction = new THREE.Vector3().subVectors(target, start);
  const { forward, side } = curveFrame(direction);
  return makePath([
    start.clone(),
    start.clone().lerp(target, 0.21)
      .addScaledVector(side, direction.length() * (torsion * 0.3 + crook * 0.18)),
    start.clone().lerp(target, 0.48)
      .addScaledVector(side, direction.length() * (-torsion * 0.21 + crook * 0.1))
      .addScaledVector(forward, direction.length() * crook * 0.055),
    start.clone().lerp(target, 0.76)
      .addScaledVector(side, direction.length() * (torsion * 0.12 - crook * 0.16))
      .add(new THREE.Vector3(0, direction.length() * (0.025 + Math.abs(crook) * 0.025), 0)),
    target.clone(),
  ]);
}

function addRootFlare(recipe, barkGeometries) {
  const random = seeded(subSeed(recipe.seed, 'oak-root-plate'));
  const baseRadius = recipe.trunk.baseRadiusM;
  const flare = new THREE.SphereGeometry(baseRadius * 1.44, 10, 7);
  flare.scale(1, 0.68, 1);
  flare.translate(0, baseRadius * 0.43, 0);
  barkGeometries.push(flare);
  for (let index = 0; index < 5; index += 1) {
    const angle = index * Math.PI * 2 / 5 + (random() - 0.5) * 0.42;
    const start = new THREE.Vector3(
      Math.cos(angle) * baseRadius * 0.38,
      baseRadius * (0.24 + random() * 0.2),
      Math.sin(angle) * baseRadius * 0.38,
    );
    const reach = baseRadius * (1.55 + random() * 0.7);
    const end = new THREE.Vector3(Math.cos(angle) * reach, 0.035, Math.sin(angle) * reach);
    const path = makePath([
      start,
      start.clone().lerp(end, 0.46).add(new THREE.Vector3(0, baseRadius * 0.05, 0)),
      end,
    ]);
    addTaperedPath(barkGeometries, path, baseRadius * 0.2, baseRadius * 0.035, 3, false);
  }
}

function oakBarkColor(profile, recipe, position) {
  const low = new THREE.Color(profile.palette[0]);
  const middle = new THREE.Color(profile.palette[1]).lerp(new THREE.Color(recipe.materials.bark), 0.45);
  const outer = new THREE.Color(profile.palette[2]);
  const yRatio = THREE.MathUtils.clamp(position.y / recipe.heightM, 0, 1);
  const furrow = (Math.sin(position.x * 12.7 + position.z * 10.3 + position.y * 3.1)
    + Math.sin(position.x * 5.4 - position.z * 7.9 + position.y * 6.7)) * 0.25 + 0.5;
  const base = yRatio < 0.34
    ? low.clone().lerp(middle, yRatio / 0.34 * 0.62)
    : middle.clone().lerp(outer, (yRatio - 0.34) * 0.78);
  return base.multiplyScalar(0.78 + furrow * 0.3);
}

function applyBarkColors(geometry, profile, recipe) {
  geometry.deleteAttribute('uv');
  const positions = geometry.getAttribute('position');
  const colors = new Float32Array(positions.count * 3);
  const point = new THREE.Vector3();
  for (let index = 0; index < positions.count; index += 1) {
    point.fromBufferAttribute(positions, index);
    const color = oakBarkColor(profile, recipe, point);
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function addLeafQuad(buffers, center, normal, longAxis, halfLength, halfWidth, color) {
  const wideAxis = new THREE.Vector3().crossVectors(normal, longAxis).normalize();
  const vertexOffset = buffers.positions.length / 3;
  const points = [
    center.clone().addScaledVector(longAxis, halfLength),
    center.clone().addScaledVector(wideAxis, halfWidth),
    center.clone().addScaledVector(longAxis, -halfLength),
    center.clone().addScaledVector(wideAxis, -halfWidth),
  ];
  for (const point of points) {
    buffers.positions.push(point.x, point.y, point.z);
    buffers.colors.push(color.r, color.g, color.b);
  }
  buffers.indices.push(
    vertexOffset, vertexOffset + 1, vertexOffset + 2,
    vertexOffset, vertexOffset + 2, vertexOffset + 3,
  );
  buffers.uvs.push(0.5, 1, 1, 0.5, 0.5, 0, 0, 0.5);
}

function addBroadleafSpray(buffers, center, radius, profile, recipe, random, shade, leafControls) {
  const baseColor = new THREE.Color(recipe.materials.foliage);
  const tipColor = new THREE.Color(recipe.materials.foliageTip);
  const legacyLeafCount = recipe.species === 'quercus-virginiana' ? 24 : 22;
  const leafCount = leafControls.countIsExplicit ? leafControls.count : legacyLeafCount;
  for (let index = 0; index < leafCount; index += 1) {
    const theta = random() * Math.PI * 2;
    const z = random() * 2 - 1;
    const ring = Math.sqrt(Math.max(0, 1 - z * z));
    const radial = Math.pow(random(), 0.46);
    const leafCenter = center.clone().add(new THREE.Vector3(
      Math.cos(theta) * ring * radial * radius,
      z * radial * radius * profile.leafAspect,
      Math.sin(theta) * ring * radial * radius * 0.9,
    ));
    const normal = new THREE.Vector3(
      random() * 1.15 - 0.575,
      0.42 + random() * 0.58,
      random() * 1.15 - 0.575,
    ).normalize();
    let longAxis = new THREE.Vector3().crossVectors(normal, new THREE.Vector3(0, 1, 0));
    if (longAxis.lengthSq() < 0.01) longAxis.set(1, 0, 0);
    longAxis.normalize().applyAxisAngle(normal, leafControls.angleRadians + random() * Math.PI * 2);
    const leafLength = variedLeafSize(radius * (0.14 + random() * 0.075), leafControls, random);
    const speciesWidth = recipe.species === 'quercus-virginiana' ? 0.42 : 0.58;
    const leafWidth = leafLength * speciesWidth * (0.82 + random() * 0.25);
    const color = baseColor.clone()
      .lerp(tipColor, 0.08 + random() * 0.38)
      .multiplyScalar(0.68 + shade * 0.38);
    addLeafQuad(buffers, leafCenter, normal, longAxis, leafLength, leafWidth, color);
  }
}

function foliageGeometryFromAnchors(recipe, profile, anchors) {
  const buffers = { positions: [], colors: [], uvs: [], indices: [] };
  const leafControls = resolveEzTreeLeafControls(recipe, {
    count: recipe.species === 'quercus-virginiana' ? 24 : 22,
    start: 0,
    size: recipe.crown.clusterScaleM * 0.18,
    sizeVariance: 0,
    angle: 0,
  });
  const groups = new Map();
  for (const anchor of anchors) {
    if (!groups.has(anchor.subtreeId)) groups.set(anchor.subtreeId, []);
    groups.get(anchor.subtreeId).push(anchor);
  }
  const groupList = [...groups.entries()].map(([id, group]) => [
    id,
    leafControls.startIsExplicit
      ? group.slice(Math.floor(group.length * leafControls.start))
      : group,
  ]).filter(([, group]) => group.length > 0);
  const coverageScale = THREE.MathUtils.clamp(recipe.crown.coverageScale ?? 1, 0.35, 2.5);
  const terminalAnchors = anchors.filter((anchor) => anchor.terminal);
  const bearerAnchors = anchors.filter((anchor) => !anchor.terminal);
  const guaranteedBearers = bearerAnchors.flatMap((anchor, index) => {
    if (anchor.guaranteedCopies > 0) {
      return Array.from({ length: anchor.guaranteedCopies }, (_, copyIndex) => ({
        ...anchor,
        copyIndex,
      }));
    }
    if (profile.bearerCoverFraction <= 0) return [];
    const stride = Math.max(1, Math.round(1 / profile.bearerCoverFraction));
    return index % stride === 0 ? [anchor] : [];
  });
  const guaranteedTerminals = terminalAnchors.flatMap((anchor) => (
    Array.from({ length: anchor.terminalCopies ?? 1 }, (_, copyIndex) => ({
      ...anchor,
      copyIndex,
    }))
  ));
  const guaranteed = [...guaranteedTerminals, ...guaranteedBearers];
  const requested = Math.max(guaranteed.length, 48, Math.round(
    recipe.crown.clusters * profile.foliageDensity * (0.76 + coverageScale * 0.24),
  ));

  // Reserve the first allocation for exact bearer points. This prevents the
  // sampling pass from leaving live tips as bare spears and lets maintained
  // live oaks carry denser foliage along exposed axes without envelope fill.
  for (let index = 0; index < guaranteed.length; index += 1) {
    const anchor = guaranteed[index];
    const random = seeded(subSeed(recipe.seed, `bound-foliage-${anchor.subtreeId}-${index}`));
    const center = anchor.point.clone();
    if (anchor.terminal && anchor.copyIndex > 0) {
      const inwardBand = Math.floor(anchor.copyIndex / 2);
      center.addScaledVector(
        anchor.direction,
        -recipe.crown.clusterScaleM * inwardBand * 0.56,
      );
    }
    const boundJitter = recipe.crown.clusterScaleM * (anchor.terminal ? 0.08 : 0.16);
    center.add(new THREE.Vector3(
      (random() - 0.5) * boundJitter,
      (random() - 0.45) * boundJitter * profile.leafAspect,
      (random() - 0.5) * boundJitter,
    ));
    const sprayRadius = recipe.crown.clusterScaleM * profile.foliageScale
      * (anchor.terminal ? 1.08 : 0.94)
      * (anchor.scale ?? 1)
      * (recipe.crown.terminalPadScale ?? 0.75);
    addBroadleafSpray(buffers, center, sprayRadius, profile, recipe, random, anchor.shade ?? 0.68, leafControls);
  }

  for (let index = guaranteed.length; index < requested; index += 1) {
    const [subtreeId, group] = groupList[index % groupList.length];
    const random = seeded(subSeed(recipe.seed, `foliage-${subtreeId}-${Math.floor(index / groupList.length)}`));
    const anchor = group[Math.floor(random() * group.length)];
    let partner = group[Math.floor(random() * group.length)];
    const bridgeChance = recipe.species === 'quercus-lobata' ? 0.2 : 0.48;
    if (random() < bridgeChance) {
      // Dense oak crowns overlap adjacent structural volumes. Restrict the
      // bridge to nearby anchors so this closes false strip-gaps without
      // turning the crown into an unrelated envelope cloud.
      const neighborCandidates = anchors.filter((candidate) => (
        candidate.subtreeId !== subtreeId
        && candidate.point.distanceToSquared(anchor.point)
          < Math.pow(recipe.crown.clusterScaleM * 6.2, 2)
      ));
      if (neighborCandidates.length) partner = neighborCandidates[Math.floor(random() * neighborCandidates.length)];
    }
    const bridge = profile.openness + random() * (0.52 - profile.openness * 0.4);
    const center = anchor.point.clone().lerp(partner.point, bridge);
    const sprayRadius = recipe.crown.clusterScaleM * profile.foliageScale
      * (0.9 + random() * 0.56) * (recipe.crown.terminalPadScale ?? 0.75);
    const lobeSpread = recipe.crown.clusterScaleM * (1.55 + recipe.crown.cohesion * 0.85);
    center.add(new THREE.Vector3(
      (random() - 0.5) * lobeSpread * 1.34,
      (random() - 0.48) * lobeSpread * profile.leafAspect,
      (random() - 0.5) * lobeSpread * 1.22,
    ));
    addBroadleafSpray(buffers, center, sprayRadius, profile, recipe, random, anchor.shade ?? 0.65, leafControls);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(buffers.positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(buffers.colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(buffers.uvs, 2));
  geometry.setIndex(buffers.indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return {
    geometry,
    coveredTerminalPaths: terminalAnchors.length,
    guaranteedTerminalSprays: guaranteedTerminals.length,
    guaranteedBearerSprays: guaranteedBearers.length,
    requestedSprays: requested,
  };
}

function recordFoliageAnchors(
  anchors,
  curve,
  subtreeId,
  startT,
  count,
  scale,
  shade,
  coverageScale = 1,
  guaranteedCopies = 0,
) {
  const coverage = THREE.MathUtils.clamp(coverageScale, 0.35, 2.5);
  // Coverage changes which part of the authored bearer path carries foliage.
  // It does not inflate cards: high coverage walks farther inward and retains
  // more terminals; low coverage keeps only the outermost terminal sequence.
  const occupiedStartT = THREE.MathUtils.clamp(
    startT - Math.max(0, coverage - 1) * 0.12 + Math.max(0, 1 - coverage) * 0.24,
    0.08,
    0.86,
  );
  const occupiedCount = Math.max(2, Math.round(count * (0.58 + coverage * 0.42)));
  for (let index = 0; index < occupiedCount; index += 1) {
    const t = THREE.MathUtils.lerp(
      occupiedStartT,
      0.985,
      occupiedCount === 1 ? 1 : index / (occupiedCount - 1),
    );
    anchors.push({
      point: curve.getPoint(t),
      direction: curve.getTangent(t),
      subtreeId,
      scale,
      shade,
      guaranteedCopies,
    });
  }
}

function recordLiveTerminal(anchors, terminals, curve, subtreeId, scale, shade, terminalCopies = 1) {
  const point = curve.getPoint(1);
  const anchor = {
    point,
    direction: curve.getTangent(1),
    subtreeId,
    scale,
    shade,
    terminal: true,
    terminalCopies,
  };
  anchors.push(anchor);
  terminals.push(anchor);
}

export function buildOakTree(recipe) {
  if (!recipe?.trunk || !recipe?.branches || !recipe?.crown || !recipe?.materials) {
    throw new TypeError('buildOakTree requires a complete normalized tree recipe');
  }
  const profile = profileFor(recipe);
  const barkGeometries = [];
  const foliageAnchors = [];
  const liveTerminals = [];
  const trunkTops = [];
  const height = recipe.heightM;
  const coverageScale = recipe.crown.coverageScale ?? 1;
  const crownBase = Math.max(height - recipe.crown.heightM, height * recipe.trunk.clearRatio * 0.84);
  const forkY = Math.max(height * profile.forkRatio, crownBase * 0.94);
  const boleRandom = seeded(subSeed(recipe.seed, 'oak-bole'));

  addRootFlare(recipe, barkGeometries);

  const base = new THREE.Vector3(0, 0, 0);
  const forkCenter = new THREE.Vector3(
    recipe.crown.offsetXM * 0.08 + Math.cos(boleRandom() * Math.PI * 2) * height * recipe.trunk.lean,
    forkY,
    (boleRandom() - 0.5) * recipe.trunk.curve,
  );
  const boleSide = new THREE.Vector3(
    (boleRandom() - 0.5) * recipe.trunk.curve * 1.6,
    forkY * 0.48,
    (boleRandom() - 0.5) * recipe.trunk.curve * 1.6,
  );
  const bole = makePath([
    base,
    new THREE.Vector3(boleSide.x * 0.45, forkY * 0.2, boleSide.z * 0.45),
    boleSide,
    forkCenter.clone().lerp(boleSide, 0.25),
    forkCenter,
  ]);
  addTaperedPath(
    barkGeometries,
    bole,
    recipe.trunk.baseRadiusM * 1.18,
    recipe.trunk.baseRadiusM * 0.6,
    11,
    false,
  );
  const leaderCount = THREE.MathUtils.clamp(
    Math.round(recipe.trunk.codominantLeaders ?? profile.defaultLeaders),
    2,
    5,
  );
  const leaderPaths = [];
  const leaderTargets = profile.key === 'diablo-valley-oak'
    ? [[-0.36, 0.78, -0.03], [0.14, 0.9, 0.2], [0.28, 0.67, -0.18], [-0.13, 0.84, 0.25]]
    : (profile.key === 'maintained-island-live-oak'
      ? [[-0.28, 0.77, 0.08], [0.04, 0.91, -0.12], [0.3, 0.78, 0.14], [-0.06, 0.84, 0.2]]
      : [[-0.28, 0.74, -0.12], [-0.06, 0.96, 0.14], [0.25, 0.87, -0.08], [0.34, 0.69, 0.16], [-0.35, 0.86, 0.09]]);
  for (let index = 0; index < leaderCount; index += 1) {
    const random = seeded(subSeed(recipe.seed, `oak-leader-${index}`));
    const [nx, ny, nz] = leaderTargets[index % leaderTargets.length];
    const diabloStarts = [0.7, 0.9, 0.97, 0.82];
    const leaderStartT = profile.key === 'diablo-valley-oak'
      ? diabloStarts[index % diabloStarts.length]
      : 0.82 + (index / Math.max(1, leaderCount - 1)) * 0.16;
    const start = bole.getPoint(leaderStartT).add(new THREE.Vector3(
      (random() - 0.5) * recipe.trunk.baseRadiusM * 0.32,
      (random() - 0.5) * recipe.trunk.baseRadiusM * 0.08,
      (random() - 0.5) * recipe.trunk.baseRadiusM * 0.32,
    ));
    const target = new THREE.Vector3(
      recipe.crown.offsetXM + recipe.crown.widthM * nx * profile.leaderSpread,
      height * ny,
      recipe.crown.depthM * nz * profile.leaderSpread,
    );
    target.x += (random() - 0.5) * recipe.crown.widthM * 0.04;
    target.z += (random() - 0.5) * recipe.crown.depthM * 0.05;
    const crook = profile.key === 'diablo-valley-oak'
      ? (random() - 0.44) * (0.18 + index * 0.035)
      : (random() - 0.5) * 0.08;
    const fullCurve = ascendingAxisPath(
      start,
      target,
      (random() - 0.5) * recipe.branches.torsion,
      crook,
    );
    const leaderEndT = profile.key === 'diablo-valley-oak'
      ? 0.78
      : (profile.key === 'maintained-island-live-oak' ? 0.86 : 0.84);
    const curve = prefixPath(fullCurve, leaderEndT);
    const radiusStart = recipe.trunk.baseRadiusM * (0.48 - index * 0.045)
      * (0.92 + random() * 0.14) * profile.leaderRadiusScale;
    addTaperedPath(barkGeometries, curve, radiusStart, radiusStart * 0.045, 10, false);
    leaderPaths.push({ curve, radiusStart, subtreeId: `leader-${index}` });
    trunkTops.push(curve.getPoint(1));
    // Codominants share one upper-core crown volume. Giving each leader its
    // own foliage group creates the exact vertical strips/poles this family is
    // designed to avoid.
    recordFoliageAnchors(foliageAnchors, curve, 'upper-core', 0.44, 7, 1, 0.66, coverageScale, 2);
    recordLiveTerminal(foliageAnchors, liveTerminals, curve, 'upper-core', 1.2, 0.72, 8);

    // Mature leaders finish as unequal fine forks rather than uninterrupted
    // spears. Their short recovered tips carry the leader's terminal foliage.
    const capStart = curve.getPoint(0.69);
    const capTangent = curve.getTangent(0.69);
    const capAzimuth = Math.atan2(capTangent.z, capTangent.x);
    for (let capIndex = 0; capIndex < 2; capIndex += 1) {
      const capRandom = seeded(subSeed(recipe.seed, `oak-leader-${index}-cap-${capIndex}`));
      const sign = capIndex ? 1 : -1;
      const capCurve = loadedOakPath(
        capStart,
        capAzimuth + sign * (0.46 + recipe.branches.forkSpread * 0.48)
          + (capRandom() - 0.5) * recipe.branches.torsion,
        recipe.crown.widthM * (0.065 + capRandom() * 0.025),
        {
          rise: recipe.branches.rise * 1.25,
          sag: profile.sag * 0.18,
          recovery: profile.recovery * 0.8,
          torsion: (capRandom() - 0.5) * recipe.branches.torsion * 0.45,
          endLift: 0.13 + capRandom() * 0.08,
        },
      );
      const capRadius = radiusStart * (0.15 + capRandom() * 0.035);
      addTaperedPath(barkGeometries, capCurve, capRadius, capRadius * 0.1, 5, false);
      recordFoliageAnchors(foliageAnchors, capCurve, 'upper-core', 0.14, 5, 1.06, 0.78, coverageScale, 2);
      recordLiveTerminal(foliageAnchors, liveTerminals, capCurve, 'upper-core', 1.12, 0.82, 2);
    }
  }

  const primaryCount = THREE.MathUtils.clamp(Math.round(recipe.branches.primaryPerTrunk), 5, 14);
  const lowCount = THREE.MathUtils.clamp(
    Math.round(recipe.branches.lowerPerTrunk ?? primaryCount * profile.lowScaffoldShare),
    1,
    Math.min(4, primaryCount - 2),
  );
  const attachmentBand = recipe.branches.attachmentBandM ?? [forkY * 0.92, forkY + height * 0.2];
  const branchOrders = THREE.MathUtils.clamp(
    Math.round(recipe.branches.branchOrders ?? recipe.branches.hierarchyDepth ?? 4),
    2,
    4,
  );
  const primaryTargets = profile.key === 'diablo-valley-oak'
    ? [
      [-0.48, 0.18, 0.1], [0.43, 0.24, -0.13], [-0.37, 0.49, -0.27],
      [0.39, 0.54, 0.23], [-0.18, 0.72, 0.31], [0.32, 0.73, -0.3],
      [-0.46, 0.62, 0.24], [0.48, 0.67, -0.2], [0.18, 0.82, 0.12],
    ]
    : (profile.key === 'maintained-island-live-oak'
      ? [
        [-0.48, 0.2, 0.08], [0.46, 0.24, -0.11], [-0.38, 0.48, -0.27],
        [0.4, 0.5, 0.25], [-0.2, 0.68, 0.3], [0.19, 0.7, -0.3],
        [-0.46, 0.58, 0.23], [0.48, 0.6, -0.2], [0.02, 0.84, 0.08],
      ]
      : [
        [-0.5, 0.18, 0.09], [0.45, 0.22, -0.12], [-0.4, 0.45, -0.28],
        [0.41, 0.48, 0.26], [-0.22, 0.67, 0.31], [0.2, 0.72, -0.31],
        [-0.48, 0.58, 0.23], [0.49, 0.62, -0.2], [0.02, 0.86, 0.1],
      ]);
  for (let index = 0; index < primaryCount; index += 1) {
    const random = seeded(subSeed(recipe.seed, `oak-primary-${index}`));
    const isLow = index < lowCount;
    const parentIndex = isLow ? index % leaderPaths.length : (index * 2 + 1) % leaderPaths.length;
    const parent = leaderPaths[parentIndex];
    const parentT = isLow
      ? 0.05 + index / Math.max(1, lowCount - 1) * 0.12
      : 0.22 + ((index - lowCount) / Math.max(1, primaryCount - lowCount - 1)) * 0.48;
    let start = parent.curve.getPoint(parentT);
    if (isLow) {
      const lowBandTop = Math.min(attachmentBand[1], forkY * 0.985);
      const targetY = THREE.MathUtils.lerp(
        Math.min(attachmentBand[0], lowBandTop),
        lowBandTop,
        index / Math.max(1, lowCount - 1),
      );
      start = bole.getPoint(THREE.MathUtils.clamp(targetY / forkY, 0.62, 0.98));
    }
    const [targetX, targetY, targetZ] = primaryTargets[index % primaryTargets.length];
    const target = new THREE.Vector3(
      recipe.crown.offsetXM + targetX * recipe.crown.widthM * recipe.branches.reach,
      crownBase + targetY * recipe.crown.heightM + recipe.branches.rise * height * 0.035,
      targetZ * recipe.crown.depthM * recipe.branches.reach,
    );
    target.x = start.x + (target.x - start.x) * profile.targetXScale;
    target.z = start.z + (target.z - start.z) * profile.targetZScale;
    target.x += (random() - 0.5) * recipe.crown.widthM * recipe.crown.asymmetry * 0.12;
    target.z += (random() - 0.5) * recipe.crown.depthM
      * (0.05 + recipe.branches.torsion * 0.08 + recipe.branches.forkSpread * 0.04);
    const reachBase = new THREE.Vector3(target.x - start.x, 0, target.z - start.z).length();
    const tier = (index - lowCount) / Math.max(1, primaryCount - lowCount - 1);
    const reach = reachBase * (isLow ? profile.lowerReach : 1);
    if (isLow) {
      target.x = start.x + (target.x - start.x) * profile.lowerReach;
      target.z = start.z + (target.z - start.z) * profile.lowerReach;
    }
    const sag = profile.sag + recipe.branches.weightSag * 0.12 + recipe.branches.droop * 0.08;
    const recovery = profile.recovery + recipe.branches.tipRecovery * 0.12;
    const torsion = (random() - 0.5) * (0.18 + recipe.branches.torsion * 0.5);
    const fullPrimaryCurve = loadedOakPathTo(start, target, {
      rise: recipe.branches.rise,
      sag: isLow ? sag : sag * 0.68,
      recovery,
      torsion,
    });
    const handsOffToCrownForks = !isLow && targetY >= 0.66;
    const primaryCurve = handsOffToCrownForks
      ? prefixPath(fullPrimaryCurve, 0.74)
      : fullPrimaryCurve;
    const primaryRadius = recipe.trunk.baseRadiusM
      * (isLow ? 0.34 : 0.29 - tier * 0.055)
      * (0.9 + random() * 0.18)
      * profile.branchRadiusScale;
    addTaperedPath(barkGeometries, primaryCurve, primaryRadius, primaryRadius * 0.13, 9, true);
    const subtreeId = `primary-${index}`;
    recordFoliageAnchors(
      foliageAnchors,
      primaryCurve,
      subtreeId,
      isLow ? 0.55 : 0.38,
      isLow ? 5 : 6,
      1,
      isLow ? 0.55 : 0.7,
      coverageScale,
      1,
    );
    recordLiveTerminal(
      foliageAnchors,
      liveTerminals,
      primaryCurve,
      subtreeId,
      1.12,
      isLow ? 0.62 : 0.76,
      4,
    );

    if (handsOffToCrownForks) {
      const crownForkStart = primaryCurve.getPoint(0.68);
      for (let crownForkIndex = 0; crownForkIndex < 2; crownForkIndex += 1) {
        const crownForkRandom = seeded(subSeed(
          recipe.seed,
          `oak-primary-${index}-terminal-fork-${crownForkIndex}`,
        ));
        const sign = crownForkIndex ? 1 : -1;
        const forkTarget = target.clone();
        forkTarget.x += sign * recipe.crown.widthM * (0.055 + crownForkRandom() * 0.025);
        forkTarget.z += -sign * recipe.crown.depthM * (0.025 + crownForkRandom() * 0.025);
        forkTarget.y -= crownForkIndex * recipe.heightM * (0.018 + crownForkRandom() * 0.012);
        const crownForkCurve = loadedOakPathTo(crownForkStart, forkTarget, {
          rise: recipe.branches.rise * 1.12,
          sag: sag * 0.38,
          recovery: recovery * 0.9,
          torsion: sign * (0.08 + crownForkRandom() * recipe.branches.torsion * 0.35),
        });
        const crownForkRadius = primaryRadius * (0.34 + crownForkRandom() * 0.08);
        addTaperedPath(
          barkGeometries,
          crownForkCurve,
          crownForkRadius,
          crownForkRadius * 0.08,
          6,
          false,
        );
        recordFoliageAnchors(
          foliageAnchors,
          crownForkCurve,
          subtreeId,
          0.16,
          6,
          1.08,
          0.8,
          coverageScale,
          2,
        );
        recordLiveTerminal(
          foliageAnchors,
          liveTerminals,
          crownForkCurve,
          subtreeId,
          1.16,
          0.84,
          5,
        );
      }
    }

    if (branchOrders < 3) continue;
    const secondaryCount = 2 + (random() > 0.58 ? 1 : 0);
    for (let secondaryIndex = 0; secondaryIndex < secondaryCount; secondaryIndex += 1) {
      const childRandom = seeded(subSeed(recipe.seed, `oak-primary-${index}-secondary-${secondaryIndex}`));
      const childT = 0.38 + secondaryIndex * 0.19 + childRandom() * 0.07;
      const childStart = primaryCurve.getPoint(Math.min(0.82, childT));
      const tangent = primaryCurve.getTangent(Math.min(0.82, childT));
      const tangentAzimuth = Math.atan2(tangent.z, tangent.x);
      const childSign = secondaryIndex % 2 ? 1 : -1;
      const childAzimuth = tangentAzimuth + childSign * (0.42 + recipe.branches.forkSpread * 0.75)
        + (childRandom() - 0.5) * recipe.branches.torsion;
      const childReach = reach * (0.34 + childRandom() * 0.1);
      const childCurve = loadedOakPath(childStart, childAzimuth, childReach, {
        rise: recipe.branches.rise * 1.2,
        sag: sag * 0.35,
        recovery: recovery * 0.82,
        torsion: (childRandom() - 0.5) * recipe.branches.torsion * 0.5,
        endLift: 0.1 + childRandom() * 0.08,
      });
      const childRadius = primaryRadius * (secondaryIndex === 0
        ? recipe.branches.continuationBias
        : Math.max(0.42, 1 - recipe.branches.continuationBias)) * 0.72;
      addTaperedPath(barkGeometries, childCurve, childRadius, childRadius * 0.12, 6, true);
      recordFoliageAnchors(foliageAnchors, childCurve, subtreeId, 0.28, 6, 1.05, 0.74, coverageScale);
      recordLiveTerminal(foliageAnchors, liveTerminals, childCurve, subtreeId, 1.08, 0.78);

      if (branchOrders < 4) continue;
      for (let tertiaryIndex = 0; tertiaryIndex < 2; tertiaryIndex += 1) {
        const twigRandom = seeded(subSeed(
          recipe.seed,
          `oak-primary-${index}-secondary-${secondaryIndex}-tertiary-${tertiaryIndex}`,
        ));
        const twigT = 0.52 + tertiaryIndex * 0.21;
        const twigStart = childCurve.getPoint(twigT);
        const childTangent = childCurve.getTangent(twigT);
        const twigAzimuth = Math.atan2(childTangent.z, childTangent.x)
          + (tertiaryIndex ? 1 : -1) * (0.38 + twigRandom() * 0.34);
        const twigReach = childReach * (0.34 + twigRandom() * 0.08);
        const twigCurve = loadedOakPath(twigStart, twigAzimuth, twigReach, {
          rise: recipe.branches.rise * 1.3,
          sag: sag * 0.12,
          recovery: recovery * 0.72,
          torsion: (twigRandom() - 0.5) * 0.08,
          endLift: 0.14 + twigRandom() * 0.09,
        });
        const twigRadius = childRadius * (0.42 + twigRandom() * 0.08);
        addTaperedPath(barkGeometries, twigCurve, twigRadius, twigRadius * 0.1, 4, false);
        recordFoliageAnchors(foliageAnchors, twigCurve, subtreeId, 0.18, 5, 1.08, 0.82, coverageScale);
        recordLiveTerminal(foliageAnchors, liveTerminals, twigCurve, subtreeId, 1.1, 0.84);
      }
    }
  }

  // All wood shares vertex colours and one material, preserving one wood draw.
  for (const geometry of barkGeometries) applyBarkColors(geometry, profile, recipe);
  const barkGeometry = mergeGeometries(barkGeometries, false);
  const foliageBuild = foliageGeometryFromAnchors(recipe, profile, foliageAnchors);
  const foliageGeometry = foliageBuild.geometry;
  applyRoundedFoliageNormals(foliageGeometry, recipe);
  for (const geometry of barkGeometries) geometry.dispose();
  barkGeometry.computeBoundingSphere();

  const barkMaterial = createTreeBarkMaterial(recipe, {
    vertexColors: true,
    roughness: 0.97,
  });
  const foliageMaterial = createTreeFoliageMaterial(recipe, {
    vertexColors: true,
    roughness: 0.9,
    emissive: recipe.materials.foliage,
    emissiveIntensity: 0.14,
  });

  const group = new THREE.Group();
  group.name = recipe.id;
  const bark = new THREE.Mesh(barkGeometry, barkMaterial);
  bark.name = `${recipe.id}-oak-wood`;
  bark.castShadow = true;
  bark.receiveShadow = true;
  const foliage = new THREE.Mesh(foliageGeometry, foliageMaterial);
  foliage.name = `${recipe.id}-oak-branch-bound-foliage`;
  foliage.castShadow = false;
  foliage.receiveShadow = true;
  group.add(bark, foliage);

  const activeControls = [
    'heightM',
    'trunk.baseRadiusM', 'trunk.lean', 'trunk.curve', 'trunk.clearRatio', 'trunk.codominantLeaders',
    'branches.primaryPerTrunk', 'branches.lowerPerTrunk', 'branches.reach', 'branches.rise',
    'branches.droop', 'branches.weightSag', 'branches.forkSpread', 'branches.attachmentBandM',
    'branches.branchOrders|hierarchyDepth', 'branches.continuationBias', 'branches.tipRecovery', 'branches.torsion',
    'crown.widthM', 'crown.depthM', 'crown.heightM', 'crown.offsetXM', 'crown.clusters',
    'crown.clusterScaleM', 'crown.terminalPadScale', 'crown.coverageScale',
    'materials.bark', 'materials.foliage', 'materials.foliageTip',
    ...ezTreeTextureControlPaths(recipe),
  ];
  group.userData = {
    treeArchitecture: recipe,
    builder: 'dedicated-oak-family-v1',
    formProfile: profile.key,
    activeControls,
    foliageCoverage: {
      mode: 'terminal-retention-and-path-allocation',
      coverageScale,
      retainedTerminalPaths: liveTerminals.length,
      sprayCount: foliageBuild.requestedSprays,
      coveredTerminalPaths: foliageBuild.coveredTerminalPaths,
      guaranteedTerminalSprays: foliageBuild.guaranteedTerminalSprays,
      guaranteedBearerSprays: foliageBuild.guaranteedBearerSprays,
    },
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
    liveTerminals,
    foliageStats: group.userData.foliageCoverage,
    activeControls,
  };
}
