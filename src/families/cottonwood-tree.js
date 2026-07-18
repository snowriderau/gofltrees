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

// Dedicated mature Populus deltoides builder. The stable, authored lobe plan is
// deliberately separated from seeded variation: changing the seed moves limbs
// inside each sector without turning a cottonwood into a different architecture.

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

function value(recipe, paths, fallback) {
  for (const path of paths) {
    let current = recipe;
    for (const key of path.split('.')) current = current?.[key];
    if (Number.isFinite(current)) return current;
  }
  return fallback;
}

function createCrownEnvelope(recipe, reach) {
  const bottom = Math.max(
    recipe.heightM - recipe.crown.heightM,
    recipe.heightM * recipe.trunk.clearRatio,
  );
  const crownHeight = Math.max(0.5, recipe.heightM - bottom);
  const halfWidth = recipe.crown.widthM * 0.5 * reach;
  const halfDepth = recipe.crown.depthM * 0.5 * reach;
  const offsetX = recipe.crown.offsetXM ?? 0;
  const asymmetry = THREE.MathUtils.clamp(recipe.crown.asymmetry ?? 0, 0, 0.8);
  const domeStrength = THREE.MathUtils.clamp(recipe.crown.domeStrength ?? 0, 0, 1);
  const domeEdgeRatio = THREE.MathUtils.clamp(recipe.crown.domeEdgeRatio ?? 0.42, 0.18, 0.72);
  const random = seeded(hashSeed(recipe.seed, 'cottonwood-crown-envelope'));
  const biasAngle = random() * Math.PI * 2;
  const secondaryPhase = random() * Math.PI * 2;

  function directionalScales(angle) {
    return {
      x: Math.max(0.68, 1
        + Math.cos(angle - biasAngle) * asymmetry * 0.44
        + Math.sin(angle * 3 + secondaryPhase) * asymmetry * 0.12),
      z: Math.max(0.72, 1
        + Math.cos(angle - biasAngle - 1.14) * asymmetry * 0.28
        + Math.sin(angle * 2 - secondaryPhase) * asymmetry * 0.08),
    };
  }

  function domeCeiling(radialRatio) {
    const arc = Math.sqrt(Math.max(0, 1 - Math.min(1, radialRatio) ** 2));
    return domeEdgeRatio + (1 - domeEdgeRatio) * arc;
  }

  function point(angle, heightRatio, radialRatio) {
    const scales = directionalScales(angle);
    const naturalHeight = THREE.MathUtils.clamp(
      heightRatio + Math.sin(angle * 5 + secondaryPhase) * asymmetry * 0.07,
      0.04,
      0.995,
    );
    const domedHeight = domeCeiling(radialRatio);
    const resolvedHeight = THREE.MathUtils.lerp(naturalHeight, domedHeight, domeStrength * 0.72);
    return new THREE.Vector3(
      offsetX + Math.cos(angle) * halfWidth * radialRatio * scales.x,
      bottom + crownHeight * resolvedHeight,
      Math.sin(angle) * halfDepth * radialRatio * scales.z,
    );
  }

  function constrain(pointToConstrain, radialLimit = 1.08, minimumHeightRatio = -0.04) {
    const result = pointToConstrain.clone();
    let heightRatio = THREE.MathUtils.clamp(
      (result.y - bottom) / crownHeight,
      minimumHeightRatio,
      1.02,
    );
    const localX = result.x - offsetX;
    const angle = Math.atan2(result.z / Math.max(0.001, halfDepth), localX / Math.max(0.001, halfWidth));
    const scales = directionalScales(angle);
    const fullRadial = Math.hypot(
      localX / Math.max(0.001, halfWidth * scales.x),
      result.z / Math.max(0.001, halfDepth * scales.z),
    );
    const irregularLimit = radialLimit * (
      1 + Math.sin(angle * 4 + secondaryPhase) * asymmetry * 0.08
    );
    if (fullRadial > irregularLimit) {
      const projection = fullRadial / irregularLimit;
      result.x = offsetX + localX / projection;
      result.z /= projection;
    }
    if (domeStrength > 0) {
      const domeRadial = Math.min(1, fullRadial / Math.max(0.001, irregularLimit));
      const softCeiling = THREE.MathUtils.lerp(1.02, domeCeiling(domeRadial) + 0.07, domeStrength * 0.72);
      heightRatio = Math.min(heightRatio, softCeiling);
    }
    result.y = bottom + crownHeight * heightRatio;
    return result;
  }

  return {
    bottom,
    crownHeight,
    domeStrength,
    domeEdgeRatio,
    biasAngle,
    point,
    constrain,
  };
}

function colourGeometry(geometry, recipe, yRatio, salt = 0) {
  geometry.deleteAttribute('uv');
  const positions = geometry.getAttribute('position');
  const colors = new Float32Array(positions.count * 3);
  const ridge = new THREE.Color(recipe.materials?.barkRidge ?? '#716d64');
  const furrow = new THREE.Color(recipe.materials?.barkFurrow ?? '#302f2c');
  const base = new THREE.Color(recipe.materials?.bark ?? '#625f58');
  const frequency = value(recipe, ['trunk.furrowFrequency'], 17);
  const depth = THREE.MathUtils.clamp(value(recipe, ['trunk.furrowDepth'], 0.11) * 4.8, 0.2, 0.82);
  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index);
    const y = positions.getY(index);
    const z = positions.getZ(index);
    const angle = Math.atan2(z, x);
    const fissure = Math.pow(Math.max(0, Math.sin(angle * frequency * 0.5 + y * 1.7 + salt)), 5);
    const noise = (Math.sin(x * 9.1 + y * 3.7 + z * 7.3 + salt * 4.1) + 1) * 0.5;
    const aged = base.clone().lerp(ridge, 0.3 + noise * 0.38).lerp(furrow, fissure * depth);
    aged.multiplyScalar(0.82 + Math.min(0.14, yRatio * 0.09));
    colors[index * 3] = aged.r;
    colors[index * 3 + 1] = aged.g;
    colors[index * 3 + 2] = aged.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function cylinderBetween(start, end, radiusStart, radiusEnd, recipe, salt, radialSegments = 10) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = Math.max(0.001, direction.length());
  const geometry = new THREE.CylinderGeometry(radiusEnd, radiusStart, length, radialSegments, 2, false);
  colourGeometry(geometry, recipe, ((start.y + end.y) * 0.5) / recipe.heightM, salt);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    direction.normalize(),
  ));
  const midpoint = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  geometry.translate(midpoint.x, midpoint.y, midpoint.z);
  return geometry;
}

function addCollar(wood, point, radius, recipe, salt) {
  const geometry = new THREE.SphereGeometry(radius * 1.08, 9, 6);
  colourGeometry(geometry, recipe, point.y / recipe.heightM, salt);
  geometry.scale(1, 0.86, 1);
  geometry.translate(point.x, point.y, point.z);
  wood.push(geometry);
}

function cubicPoints(start, end, lift, load, recovery, side, segments) {
  const chord = new THREE.Vector3().subVectors(end, start);
  const length = chord.length();
  const perpendicular = new THREE.Vector3(-chord.z, 0, chord.x);
  if (perpendicular.lengthSq() > 0.0001) perpendicular.normalize();
  const controlA = start.clone().addScaledVector(chord, 0.27)
    .add(new THREE.Vector3(0, length * lift, 0))
    .addScaledVector(perpendicular, length * side);
  // This is the loaded span: the first third rises, the unsupported middle
  // bows below the chord, and a control point below the endpoint forces the
  // terminal tangent back upward. Droop therefore changes curvature, not angle.
  const controlB = start.clone().addScaledVector(chord, 0.73)
    .add(new THREE.Vector3(0, -length * load - length * recovery * 0.18, 0))
    .addScaledVector(perpendicular, -length * side * 0.42);
  const curve = new THREE.CubicBezierCurve3(start, controlA, controlB, end);
  return Array.from({ length: segments + 1 }, (_, index) => curve.getPoint(index / segments));
}

function addLoadedPath(wood, start, end, radius, recipe, controls, salt, terminalSegments) {
  const points = cubicPoints(
    start,
    end,
    controls.lift,
    controls.load,
    controls.recovery,
    controls.side,
    controls.segments,
  );
  if (radius > recipe.trunk.baseRadiusM * 0.18) addCollar(wood, start, radius, recipe, salt);
  for (let index = 1; index < points.length; index += 1) {
    const t0 = (index - 1) / (points.length - 1);
    const t1 = index / (points.length - 1);
    const startRadius = radius * Math.pow(1 - t0 * 0.9, 0.82);
    const endRadius = Math.max(radius * 0.075, radius * Math.pow(1 - t1 * 0.9, 0.82));
    wood.push(cylinderBetween(points[index - 1], points[index], startRadius, endRadius, recipe, salt + index));
  }
  if (terminalSegments) terminalSegments.push({ points, radius, id: salt });
  return points;
}

function directionWithFork(direction, yaw, pitch, torsion) {
  const planar = Math.atan2(direction.z, direction.x) + yaw + torsion;
  const vertical = THREE.MathUtils.clamp(direction.y + pitch, -0.38, 0.76);
  const horizontal = Math.sqrt(Math.max(0.08, 1 - vertical * vertical));
  return new THREE.Vector3(Math.cos(planar) * horizontal, vertical, Math.sin(planar) * horizontal).normalize();
}

function addLeaf(positions, indices, colors, uvs, center, bearer, length, width, roll, paletteMix, recipe) {
  let normal = new THREE.Vector3(-bearer.z, 0.35, bearer.x).normalize();
  normal.applyAxisAngle(bearer, roll);
  let side = new THREE.Vector3().crossVectors(normal, bearer);
  if (side.lengthSq() < 0.001) side.set(1, 0, 0);
  side.normalize();
  const forward = new THREE.Vector3().crossVectors(side, normal).normalize();
  const offset = positions.length / 3;
  const points = [
    center.clone().addScaledVector(forward, length * 0.64),
    center.clone().addScaledVector(side, width * 0.58),
    center.clone().addScaledVector(forward, -length * 0.42),
    center.clone().addScaledVector(side, -width * 0.58),
  ];
  for (const point of points) positions.push(point.x, point.y, point.z);
  indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
  uvs.push(0.5, 1, 1, 0.5, 0.5, 0, 0, 0.5);
  const dark = new THREE.Color(recipe.materials?.foliage ?? '#40583a');
  const light = new THREE.Color(recipe.materials?.foliageUnderside ?? recipe.materials?.foliageTip ?? '#899274');
  const colour = dark.lerp(light, paletteMix);
  for (let index = 0; index < 4; index += 1) colors.push(colour.r, colour.g, colour.b);
}

function buildLeafGeometry(recipe, segments, sprayCount, wood, envelope, seedNamespace = 'outer') {
  const positions = [];
  const indices = [];
  const colors = [];
  const uvs = [];
  const legacyLeavesPerSpray = Math.round(THREE.MathUtils.clamp(value(recipe, ['crown.needleDensity'], 460) / 13, 24, 48));
  const leafControls = resolveEzTreeLeafControls(recipe, {
    count: legacyLeavesPerSpray,
    start: 0.08,
    size: 0.12,
    sizeVariance: 0,
    angle: 0,
  });
  const leavesPerSpray = leafControls.countIsExplicit ? leafControls.count : legacyLeavesPerSpray;
  const sprayScale = value(recipe, ['crown.clusterScaleM'], 0.86);
  const reachScale = THREE.MathUtils.clamp(value(recipe, ['branches.reach'], 0.94) / 0.94, 0.62, 1.35);
  const undersideMix = value(recipe, ['foliage.undersideMix'], 0.28);

  for (let sprayIndex = 0; sprayIndex < sprayCount; sprayIndex += 1) {
    const random = seeded(hashSeed(recipe.seed, `cottonwood-${seedNamespace}-spray-${sprayIndex}`));
    // Allocation is path-first, then density: every retained terminal bearer
    // receives foliage before a second allocation is placed on any bearer.
    const segment = segments[sprayIndex % segments.length];
    const maxWindowStart = Math.max(0, segment.points.length - 3);
    const windowStart = Math.min(maxWindowStart, Math.floor(random() * (maxWindowStart + 1)));
    const first = segment.points[windowStart];
    const last = segment.points[Math.min(segment.points.length - 1, windowStart + 2)];
    const parentDirection = new THREE.Vector3().subVectors(last, first).normalize();
    const along = 0.1 + random() * 0.9;
    const attachment = first.clone().lerp(last, along);
    const forkSide = random() < 0.5 ? -1 : 1;
    const bearer = directionWithFork(
      parentDirection,
      forkSide * (0.28 + random() * 0.82),
      -0.08 + random() * 0.34,
      (random() - 0.5) * 0.42,
    );
    const sprayLength = sprayScale * reachScale * (2 + random() * 2.45);
    const bearerEnd = envelope.constrain(
      attachment.clone().addScaledVector(bearer, sprayLength),
      1.18,
      -0.12,
    );
    wood.push(cylinderBetween(
      attachment,
      bearerEnd,
      0.012 + random() * 0.008,
      0.004,
      recipe,
      8000 + sprayIndex,
      5,
    ));
    const radial = new THREE.Vector3(-bearer.z, 0.18 + random() * 0.24, bearer.x).normalize();
    for (let leafIndex = 0; leafIndex < leavesPerSpray; leafIndex += 1) {
      const t = leavesPerSpray === 1 ? 0.5 : leafIndex / (leavesPerSpray - 1);
      const alternate = leafIndex % 2 ? 1 : -1;
      const center = attachment.clone()
        .lerp(bearerEnd, leafControls.start + t * (1 - leafControls.start))
        .addScaledVector(radial, alternate * sprayLength * (0.06 + random() * 0.11))
        .add(new THREE.Vector3(0, (random() - 0.55) * sprayLength * 0.12, (random() - 0.5) * sprayLength * 0.14));
      const leafLength = variedLeafSize(0.085 + random() * 0.075, leafControls, random);
      addLeaf(
        positions,
        indices,
        colors,
        uvs,
        center,
        bearer,
        leafLength,
        leafLength * (0.84 + random() * 0.17),
        leafControls.angleRadians + (random() - 0.5) * Math.PI * 1.7,
        random() < undersideMix ? 0.55 + random() * 0.35 : random() * 0.28,
        recipe,
      );
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function buildCottonwoodTree(recipe) {
  if (!recipe || recipe.architecture !== 'cottonwood-decurrent-tiered') {
    throw new Error('buildCottonwoodTree requires a cottonwood-decurrent-tiered recipe');
  }
  const wood = [];
  const foliageAnchors = [];
  const terminalSegments = [];
  const interiorSegments = [];
  const height = recipe.heightM;
  const width = recipe.crown.widthM;
  const depth = recipe.crown.depthM;
  const offsetX = recipe.crown.offsetXM ?? 0;
  const reach = recipe.branches.reach;
  const envelope = createCrownEnvelope(recipe, reach);
  const crownBottom = envelope.bottom;
  const rise = recipe.branches.rise;
  const forkSpread = recipe.branches.forkSpread;
  const torsion = value(recipe, ['branches.planTorsion', 'branches.torsion'], 0.24);
  const recovery = value(recipe, ['branches.tipRecovery', 'branches.terminalRecovery'], 0.31);
  const load = value(recipe, ['branches.midspanSag', 'branches.weightSag'], 0.2) + recipe.branches.droop * 0.42;
  const continuation = value(recipe, ['branches.continuationBias'], 0.72);
  const coverage = THREE.MathUtils.clamp(value(recipe, ['crown.coverageScale'], 1), 0.35, 2.5);
  const orders = Math.round(THREE.MathUtils.clamp(value(recipe, ['branches.branchOrders', 'branches.hierarchyDepth'], 4), 3, 5));
  const asymmetry = recipe.crown.asymmetry ?? 0.18;
  const baseRadius = recipe.trunk.baseRadiusM;
  const trunkRandom = seeded(hashSeed(recipe.seed, 'cottonwood-bole'));

  // A curved, tapering bole remains traceable into the crown but stops below
  // the top. The final height is made by codominant axes, never a central pole.
  const base = new THREE.Vector3(0, 0, 0);
  const boleTop = new THREE.Vector3(
    offsetX * 0.22 + height * recipe.trunk.lean * (0.45 + trunkRandom() * 0.35),
    height * (0.63 + trunkRandom() * 0.035),
    height * recipe.trunk.lean * (trunkRandom() - 0.5) * 0.42,
  );
  const trunkControlA = new THREE.Vector3(
    (trunkRandom() - 0.5) * recipe.trunk.curve * 1.5,
    boleTop.y * 0.32,
    (trunkRandom() - 0.5) * recipe.trunk.curve * 1.2,
  );
  const trunkControlB = new THREE.Vector3(
    boleTop.x - recipe.trunk.curve * 0.45,
    boleTop.y * 0.72,
    boleTop.z + recipe.trunk.curve * 0.36,
  );
  const trunkCurve = new THREE.CubicBezierCurve3(base, trunkControlA, trunkControlB, boleTop);
  const trunkPoints = Array.from({ length: 13 }, (_, index) => trunkCurve.getPoint(index / 12));
  for (let index = 1; index < trunkPoints.length; index += 1) {
    const t0 = (index - 1) / 12;
    const t1 = index / 12;
    wood.push(cylinderBetween(
      trunkPoints[index - 1],
      trunkPoints[index],
      baseRadius * (1.24 - t0 * 0.93),
      baseRadius * (1.24 - t1 * 0.93),
      recipe,
      100 + index,
      12,
    ));
  }
  // Modest flare, merged into the one wood material.
  for (let rootIndex = 0; rootIndex < 5; rootIndex += 1) {
    const random = seeded(hashSeed(recipe.seed, `cottonwood-root-${rootIndex}`));
    const angle = rootIndex * Math.PI * 2 / 5 + (random() - 0.5) * 0.34;
    const rootStart = new THREE.Vector3(Math.cos(angle) * baseRadius * 0.18, baseRadius * 0.36, Math.sin(angle) * baseRadius * 0.18);
    const rootEnd = new THREE.Vector3(Math.cos(angle) * baseRadius * (1.25 + random() * 0.42), 0.04, Math.sin(angle) * baseRadius * (1.25 + random() * 0.42));
    addLoadedPath(wood, rootStart, rootEnd, baseRadius * 0.17, recipe, {
      lift: 0, load: 0.02, recovery: 0, side: 0.015, segments: 3,
    }, 200 + rootIndex, null);
  }

  const lobeTemplate = [
    [-0.43, 0.34, 0.18, 0.53],
    [0.4, 0.39, -0.25, 0.49],
    [-0.35, 0.54, -0.29, 0.43],
    [0.31, 0.58, 0.31, 0.42],
    [-0.2, 0.73, 0.27, 0.37],
    [0.2, 0.78, -0.26, 0.36],
    [-0.16, 0.91, 0.09, 0.32],
    [0.3, 0.68, 0.2, 0.33],
    [-0.48, 0.65, 0.08, 0.31],
    [0.45, 0.74, -0.11, 0.3],
    [-0.06, 0.59, -0.35, 0.3],
    [0.09, 0.84, 0.3, 0.29],
  ];
  const requestedPrimaries = Math.round(THREE.MathUtils.clamp(recipe.branches.primaryPerTrunk, 6, 12));
  const lowerRequested = Math.round(THREE.MathUtils.clamp(recipe.branches.lowerPerTrunk, 1, 3));
  const lobeCount = Math.min(lobeTemplate.length, Math.max(6, requestedPrimaries - 1));
  const leaderPaths = [];

  function retainOuterSupport(path, copies, supportId) {
    // Cottonwood carries leaves along the outer lengths of major and secondary
    // limbs, not solely in pom-poms at their endpoints. Repeated support records
    // are intentional allocation weights; every resulting spray still grows a
    // real twig from the retained path.
    const outerStart = Math.max(0, Math.floor(path.length * 0.36));
    const outer = path.slice(outerStart);
    for (let copy = 0; copy < copies; copy += 1) {
      terminalSegments.push({ points: outer, radius: 0.02, id: `${supportId}-${copy}` });
    }
  }

  function retainInteriorSupport(path, supportId) {
    if (path.length < 4) return;
    const first = Math.max(0, Math.floor(path.length * 0.12));
    const last = Math.max(first + 3, Math.ceil(path.length * 0.68));
    interiorSegments.push({
      points: path.slice(first, Math.min(path.length, last)),
      radius: 0.02,
      id: `${supportId}-inner`,
    });
  }

  function growLobe(start, initialDirection, radius, length, order, familyId) {
    if (order >= orders || length < 0.72 || radius < 0.014) return;
    const retentionRandom = seeded(hashSeed(recipe.seed, `${familyId}-o${order}-retention`));
    const thirdForkChance = THREE.MathUtils.clamp(
      0.16 + (coverage - 0.75) * 0.56 + recipe.branches.interiorSprays * 0.035,
      0,
      0.86,
    );
    const childCount = order < orders - 1 && retentionRandom() < thirdForkChance ? 3 : 2;
    for (let childIndex = 0; childIndex < childCount; childIndex += 1) {
      const random = seeded(hashSeed(recipe.seed, `${familyId}-o${order}-c${childIndex}`));
      const isContinuation = childIndex === 0;
      const side = childIndex % 2 ? 1 : -1;
      const yaw = side * forkSpread * (isContinuation ? 0.42 : 0.76) * (0.72 + random() * 0.48);
      const pitch = rise * (isContinuation ? 0.24 : 0.12) + (random() - 0.42) * 0.18;
      const direction = directionWithFork(initialDirection, yaw, pitch, (random() - 0.5) * torsion);
      const childLength = length * (isContinuation ? 0.68 + continuation * 0.08 : 0.53 + (1 - continuation) * 0.17) * (0.92 + random() * 0.12);
      const end = envelope.constrain(
        start.clone().addScaledVector(direction, childLength),
        1.07,
        -0.06,
      );
      const childRadius = radius * (isContinuation ? 0.69 : 0.55) * (0.94 + random() * 0.08);
      const path = addLoadedPath(wood, start, end, childRadius, recipe, {
        lift: 0.1 + rise * 0.18,
        load: load * (0.56 + order * 0.12),
        recovery: recovery,
        side: (random() - 0.5) * torsion * 0.36,
        segments: order < 2 ? 6 : 4,
      }, 1000 + familyId * 100 + order * 10 + childIndex, order >= orders - 2 ? terminalSegments : null);
      if (order === 1) {
        retainOuterSupport(path, 2, `secondary-${familyId}-${childIndex}`);
        retainInteriorSupport(path, `secondary-${familyId}-${childIndex}`);
      }
      if (order >= orders - 2) {
        foliageAnchors.push({
          point: path.at(-1).clone(),
          direction: new THREE.Vector3().subVectors(path.at(-1), path.at(-2)).normalize(),
          subtreeId: `cottonwood-lobe-${familyId}`,
          order,
        });
      }
      growLobe(end, direction, childRadius, childLength, order + 1, familyId * 3 + childIndex + 1);
    }
  }

  for (let lobeIndex = 0; lobeIndex < lobeCount; lobeIndex += 1) {
    const random = seeded(hashSeed(recipe.seed, `cottonwood-lobe-${lobeIndex}`));
    const [nx, ny, nz, mass] = lobeTemplate[lobeIndex];
    const lower = lobeIndex < lowerRequested;
    const scatterRatio = recipe.branches.attachmentScatterM / height;
    const attachmentT = lower
      ? THREE.MathUtils.clamp(recipe.trunk.clearRatio + lobeIndex * 0.075 + (random() - 0.5) * 0.025, 0.16, 0.4)
      : 0.34 + (lobeIndex - lowerRequested) * 0.052 + (random() - 0.5) * (0.034 + scatterRatio);
    const start = trunkCurve.getPoint(THREE.MathUtils.clamp(attachmentT / (boleTop.y / height), 0.15, 0.91));
    const angle = Math.atan2(nz, nx);
    const radial = THREE.MathUtils.clamp(
      Math.hypot(nx / 0.52, nz / 0.52) * (0.8 + random() * 0.14),
      0.22,
      0.92,
    );
    const target = envelope.point(
      angle,
      ny + (random() - 0.5) * 0.055,
      radial,
    );
    const radius = baseRadius * mass * (0.88 + random() * 0.14);
    const path = addLoadedPath(wood, start, target, radius, recipe, {
      lift: lower ? 0.2 + rise * 0.22 : 0.14 + rise * 0.28,
      load: lower ? load * 1.18 : load * 0.68,
      recovery,
      side: (random() - 0.5) * torsion * 0.42,
      segments: 8,
    }, 400 + lobeIndex, null);
    const direction = new THREE.Vector3().subVectors(path.at(-1), path.at(-2)).normalize();
    leaderPaths.push(path.at(-1).clone());
    retainOuterSupport(path, 5, `primary-${lobeIndex}`);
    retainInteriorSupport(path, `primary-${lobeIndex}`);
    growLobe(path.at(-1), direction, radius * 0.66, width * reach * (0.16 + mass * 0.12), 1, lobeIndex + 1);
  }

  // A short, off-centre upper continuation supplies the ragged highest peak.
  // It begins from the bole fork and bends into the crown; it is not a pole.
  const peakRandom = seeded(hashSeed(recipe.seed, 'cottonwood-upper-continuation'));
  const peakStart = trunkCurve.getPoint(0.82);
  const peakSide = peakRandom() < 0.5 ? -1 : 1;
  const peakAngle = peakSide < 0 ? Math.PI : 0;
  const peakEnd = envelope.point(peakAngle, 1, 0.16 + peakRandom() * 0.08);
  const peakPath = addLoadedPath(wood, peakStart, peakEnd, baseRadius * 0.26, recipe, {
    lift: 0.18, load: load * 0.16, recovery: recovery * 0.8,
    side: (peakRandom() - 0.5) * torsion * 0.36, segments: 8,
  }, 900, null);
  retainOuterSupport(peakPath, 3, 'upper-continuation');
  retainInteriorSupport(peakPath, 'upper-continuation');
  growLobe(peakEnd, new THREE.Vector3().subVectors(peakPath.at(-1), peakPath.at(-2)).normalize(), baseRadius * 0.16, width * reach * 0.13, 1, 19);

  if (!wood.length || !terminalSegments.length) throw new Error('Cottonwood graph produced no geometry');
  const requestedSprays = Math.round(THREE.MathUtils.clamp(recipe.crown.clusters, 120, 800));
  const interiorRetention = THREE.MathUtils.clamp(value(recipe, ['foliage.secondaryTwigRetention', 'crown.innerFoliageRetention'], 0.31), 0, 1);
  const outerSprayCount = Math.round(requestedSprays
    * coverage
    * (0.82 + interiorRetention * 0.28)
    * (0.92 + recipe.branches.interiorSprays * 0.04));
  const coreFill = THREE.MathUtils.clamp(recipe.crown.coreFill ?? 0, 0, 1);
  const rankedInteriorSegments = [...interiorSegments].sort((left, right) => (
    hashSeed(recipe.seed, String(left.id)) - hashSeed(recipe.seed, String(right.id))
  ));
  const retainedInteriorCount = Math.round(rankedInteriorSegments.length * coreFill);
  const retainedInteriorSegments = rankedInteriorSegments.slice(0, retainedInteriorCount);
  const interiorSprayCount = retainedInteriorSegments.length
    ? Math.max(retainedInteriorSegments.length, Math.round(outerSprayCount * coreFill * 0.55))
    : 0;
  const foliageParts = [buildLeafGeometry(
    recipe,
    terminalSegments,
    outerSprayCount,
    wood,
    envelope,
    'outer',
  )];
  if (interiorSprayCount > 0) {
    foliageParts.push(buildLeafGeometry(
      recipe,
      retainedInteriorSegments,
      interiorSprayCount,
      wood,
      envelope,
      'interior',
    ));
  }
  const foliageGeometry = foliageParts.length === 1
    ? foliageParts[0]
    : mergeGeometries(foliageParts, false);
  if (foliageParts.length > 1) foliageParts.forEach((geometry) => geometry.dispose());
  applyRoundedFoliageNormals(foliageGeometry, recipe);
  const barkGeometry = mergeGeometries(wood, false);
  wood.forEach((geometry) => geometry.dispose());
  barkGeometry.computeBoundingSphere();

  const barkMaterial = createTreeBarkMaterial(recipe, {
    vertexColors: true,
    roughness: 0.98,
  });
  const foliageMaterial = createTreeFoliageMaterial(recipe, {
    vertexColors: true,
    roughness: 0.92,
    emissive: recipe.materials?.foliage ?? '#40583a',
    emissiveIntensity: 0.2,
  });
  const group = new THREE.Group();
  group.name = recipe.id;
  const bark = new THREE.Mesh(barkGeometry, barkMaterial);
  bark.name = `${recipe.id}-cottonwood-wood`;
  bark.castShadow = true;
  bark.receiveShadow = true;
  const foliage = new THREE.Mesh(foliageGeometry, foliageMaterial);
  foliage.name = `${recipe.id}-cottonwood-deltoid-leaves`;
  foliage.castShadow = false;
  group.add(bark, foliage);
  group.userData = {
    treeArchitecture: recipe,
    familyBuilder: 'cottonwood-tree',
    consumedControls: [
      'heightM', 'trunk.baseRadiusM', 'trunk.lean', 'trunk.curve', 'trunk.clearRatio',
      'branches.primaryPerTrunk', 'branches.lowerPerTrunk', 'branches.reach', 'branches.rise',
      'branches.droop', 'branches.attachmentScatterM', 'branches.weightSag', 'branches.forkSpread',
      'branches.branchOrders', 'branches.hierarchyDepth', 'branches.continuationBias',
      'branches.tipRecovery', 'branches.terminalRecovery', 'branches.planTorsion', 'branches.torsion',
      'crown.widthM', 'crown.depthM', 'crown.heightM', 'crown.offsetXM', 'crown.asymmetry',
      'crown.domeStrength', 'crown.domeEdgeRatio',
      'crown.coreFill', 'crown.clusters', 'crown.clusterScaleM', 'crown.needleDensity',
      'crown.coverageScale', 'branches.interiorSprays', 'foliage.secondaryTwigRetention', 'foliage.undersideMix',
      'trunk.furrowDepth', 'trunk.furrowFrequency',
      ...ezTreeTextureControlPaths(recipe),
    ],
    foliageCoverage: {
      mode: 'terminal-retention-and-path-allocation',
      coverageScale: coverage,
      retainedTerminalPaths: terminalSegments.length,
      retainedInteriorPaths: retainedInteriorSegments.length,
      outerSprayCount,
      interiorSprayCount,
      sprayCount: outerSprayCount + interiorSprayCount,
      leafPrimitiveLengthM: [0.085, 0.16],
      spraySizeControl: 'crown.clusterScaleM',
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
    trunkTops: [boleTop, ...leaderPaths],
    foliageAnchors,
    foliageStats: group.userData.foliageCoverage,
  };
}
