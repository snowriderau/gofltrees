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

const UP = new THREE.Vector3(0, 1, 0);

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

function randomFor(recipe, label) {
  return seeded(subSeed(recipe.seed, label));
}

function coverageFor(recipe) {
  return THREE.MathUtils.clamp(
    recipe.crown.coverageScale
      ?? recipe.foliage?.coverageScale
      ?? recipe.crown.foliageCoverage
      ?? 1,
    0.35,
    2.5,
  );
}

function cylinderBetween(start, end, radiusStart, radiusEnd, radialSegments = 7) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = Math.max(direction.length(), 0.001);
  const geometry = new THREE.CylinderGeometry(
    Math.max(0.006, radiusEnd),
    Math.max(0.008, radiusStart),
    length,
    radialSegments,
    1,
    false,
  );
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, direction.clone().normalize()));
  const midpoint = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  geometry.translate(midpoint.x, midpoint.y, midpoint.z);
  return geometry;
}

function loadedCurve(start, end, options = {}) {
  const delta = new THREE.Vector3().subVectors(end, start);
  const horizontal = new THREE.Vector3(delta.x, 0, delta.z);
  const span = Math.max(horizontal.length(), delta.length() * 0.34, 0.5);
  const perpendicular = horizontal.lengthSq() > 0.001
    ? new THREE.Vector3(-horizontal.z, 0, horizontal.x).normalize()
    : new THREE.Vector3(1, 0, 0);
  const lift = options.lift ?? 0.12;
  const sag = options.sag ?? 0.2;
  const recovery = options.recovery ?? 0.3;
  const torsion = options.torsion ?? 0;
  const controlA = start.clone()
    .addScaledVector(delta, 0.27)
    .addScaledVector(UP, span * lift)
    .addScaledVector(perpendicular, span * torsion);
  // The low outer control point is deliberate. It makes the unsupported
  // middle/outer span bend under load while the end tangent recovers upward.
  const controlB = end.clone()
    .addScaledVector(delta, -0.24)
    .addScaledVector(UP, -span * (sag * 0.68 + recovery * 0.34))
    .addScaledVector(perpendicular, -span * torsion * 0.38);
  return new THREE.CubicBezierCurve3(start, controlA, controlB, end);
}

function addCurveWood(geometries, curve, radiusStart, radiusEnd, segments, collar = true, radialSegments = null) {
  let previous = curve.getPoint(0);
  if (collar && radiusStart > 0.075) {
    const collarGeometry = new THREE.SphereGeometry(radiusStart * 1.05, 7, 5);
    collarGeometry.scale(1.08, 0.82, 1.08);
    collarGeometry.translate(previous.x, previous.y, previous.z);
    geometries.push(collarGeometry);
  }
  for (let index = 1; index <= segments; index += 1) {
    const t0 = (index - 1) / segments;
    const t1 = index / segments;
    const next = curve.getPoint(t1);
    const startRadius = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t0, 0.86));
    const endRadius = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t1, 0.86));
    geometries.push(cylinderBetween(
      previous,
      next,
      startRadius,
      endRadius,
      radialSegments ?? (startRadius > 0.18 ? 9 : 7),
    ));
    previous = next;
  }
  return {
    end: curve.getPoint(1),
    tangent: curve.getTangent(1).normalize(),
  };
}

function directionFromAngles(yaw, pitch) {
  const cosPitch = Math.cos(pitch);
  return new THREE.Vector3(
    Math.cos(yaw) * cosPitch,
    Math.sin(pitch),
    Math.sin(yaw) * cosPitch,
  ).normalize();
}

function anglesFromDirection(direction) {
  return {
    yaw: Math.atan2(direction.z, direction.x),
    pitch: Math.asin(THREE.MathUtils.clamp(direction.y, -1, 1)),
  };
}

function addBaseFlare(recipe, family, wood) {
  const height = recipe.trunk.baseRadiusM * (family === 'river' ? 1.7 : 1.45);
  const flare = new THREE.CylinderGeometry(
    recipe.trunk.baseRadiusM * 0.97,
    recipe.trunk.baseRadiusM * (family === 'river' ? 1.28 : 1.13),
    height,
    10,
    2,
    false,
  );
  flare.translate(0, height * 0.5, 0);
  wood.push(flare);
}

function addBole(recipe, family, wood) {
  const random = randomFor(recipe, `${family}/bole`);
  const crownBottom = recipe.heightM - recipe.crown.heightM;
  const forkHeight = family === 'river'
    ? recipe.heightM * (0.265 + recipe.trunk.clearRatio * 0.12)
    : THREE.MathUtils.clamp(
      recipe.heightM * (recipe.trunk.clearRatio + 0.18),
      crownBottom + recipe.heightM * 0.08,
      recipe.heightM * 0.56,
    );
  const leanDistance = recipe.heightM * recipe.trunk.lean;
  const top = new THREE.Vector3(
    (random() - 0.42) * leanDistance,
    forkHeight,
    (random() - 0.5) * leanDistance * 0.7,
  );
  const control = new THREE.Vector3(
    (random() - 0.5) * recipe.trunk.curve * 1.8,
    forkHeight * 0.53,
    (random() - 0.5) * recipe.trunk.curve * 1.4,
  );
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.08, 0), control, top);
  const segments = family === 'river' ? 9 : 13;
  let previous = curve.getPoint(0);
  for (let index = 1; index <= segments; index += 1) {
    const t0 = (index - 1) / segments;
    const t1 = index / segments;
    const next = curve.getPoint(t1);
    const taper = family === 'river'
      ? THREE.MathUtils.lerp(1, 0.48, Math.pow(t1, 0.82))
      : THREE.MathUtils.lerp(1, 0.24, Math.pow(t1, 0.93));
    const previousTaper = family === 'river'
      ? THREE.MathUtils.lerp(1, 0.48, Math.pow(t0, 0.82))
      : THREE.MathUtils.lerp(1, 0.24, Math.pow(t0, 0.93));
    wood.push(cylinderBetween(
      previous,
      next,
      recipe.trunk.baseRadiusM * previousTaper,
      recipe.trunk.baseRadiusM * taper,
      10,
    ));
    previous = next;
  }
  return { curve, top, forkHeight };
}

function terminalSprays(context, start, tangent, subtreeId, eventId, order) {
  const { recipe, family, wood, sprays, foliageAnchors } = context;
  const random = randomFor(recipe, `${eventId}/sprays`);
  const baseAngles = anglesFromDirection(tangent);
  const baseCount = family === 'river' ? 5 + Math.floor(random() * 3) : 7 + Math.floor(random() * 3);
  const count = Math.max(2, Math.round(baseCount * (0.7 + coverageFor(recipe) * 0.3)));
  for (let index = 0; index < count; index += 1) {
    const sprayRandom = randomFor(recipe, `${eventId}/spray-${index}`);
    const yaw = baseAngles.yaw + (index - (count - 1) * 0.5) * (family === 'river' ? 0.46 : 0.38)
      + (sprayRandom() - 0.5) * 0.34;
    const launchPitch = family === 'river'
      ? -0.24 + sprayRandom() * 0.4
      : -0.04 + sprayRandom() * 0.42;
    const length = (family === 'river' ? 1.35 + sprayRandom() * 1.25 : 1.05 + sprayRandom() * 1.0)
      * THREE.MathUtils.clamp(recipe.branches.reach, 0.65, 1.35);
    const direction = directionFromAngles(yaw, launchPitch);
    const end = start.clone().addScaledVector(direction, length);
    end.y -= length * (family === 'river' ? 0.2 + recipe.foliage?.sprayDroop * 0.24 : 0.08 + recipe.foliage?.sprayDroop * 0.12);
    end.x = THREE.MathUtils.clamp(end.x, recipe.crown.offsetXM - recipe.crown.widthM * 0.52, recipe.crown.offsetXM + recipe.crown.widthM * 0.52);
    end.z = THREE.MathUtils.clamp(end.z, -recipe.crown.depthM * 0.52, recipe.crown.depthM * 0.52);
    end.y = THREE.MathUtils.clamp(end.y, Math.max(0.8, recipe.heightM - recipe.crown.heightM), recipe.heightM * 0.998);
    const curve = loadedCurve(start, end, {
      lift: family === 'river' ? 0.08 : 0.12,
      sag: family === 'river' ? 0.28 : 0.12,
      recovery: family === 'river' ? 0.04 : 0.12,
      torsion: (sprayRandom() - 0.5) * 0.16,
    });
    // Terminal twigs are silhouette supports, not hero cylinders. Four-sided,
    // two-span geometry leaves the triangle budget for the foliage they carry.
    addCurveWood(wood, curve, family === 'river' ? 0.024 : 0.019, 0.006, 1, false, 4);
    const spray = { curve, subtreeId, eventId: `${eventId}/spray-${index}` };
    sprays.push(spray);
    foliageAnchors.push({
      point: curve.getPoint(0.58),
      strength: 0.72 + sprayRandom() * 0.28,
      order,
      subtreeId,
      tangent: curve.getTangent(0.58),
    });
  }
}

function retainAlongCurve(context, curve, subtreeId, eventPrefix, order, stops) {
  for (let index = 0; index < stops.length; index += 1) {
    const t = stops[index];
    terminalSprays(
      context,
      curve.getPoint(t),
      curve.getTangent(t),
      subtreeId,
      `${eventPrefix}/retained-${index}`,
      order,
    );
  }
}

function growFork(context, node) {
  const { recipe, family, wood, maxOrder, foliageAnchors } = context;
  if (node.order > maxOrder || node.length < 0.72 || node.radius < 0.015) {
    terminalSprays(context, node.start, node.direction, node.subtreeId, node.id, node.order);
    return;
  }
  const parentAngles = anglesFromDirection(node.direction);
  const continuation = THREE.MathUtils.clamp(recipe.branches.continuationBias ?? 0.7, 0.48, 0.86);
  const childCount = node.order === 1 && family === 'river' && randomFor(recipe, `${node.id}/child-count`)() > 0.72 ? 3 : 2;
  for (let childIndex = 0; childIndex < childCount; childIndex += 1) {
    const random = randomFor(recipe, `${node.id}/child-${childIndex}`);
    const isContinuation = childIndex === 0;
    const handedness = childIndex % 2 === 0 ? -1 : 1;
    const orderScale = 1 / (1 + node.order * 0.16);
    const spread = recipe.branches.forkSpread * (0.66 + random() * 0.58) * orderScale;
    const yaw = parentAngles.yaw
      + handedness * spread * (isContinuation ? 0.52 : 1.08)
      + (random() - 0.5) * (recipe.branches.torsion ?? 0.2);
    const riseControl = recipe.branches.rise ?? 0.2;
    const pitch = THREE.MathUtils.clamp(
      parentAngles.pitch * (isContinuation ? 0.74 : 0.5)
        + riseControl * (family === 'river' ? 0.42 : 0.68)
        + (random() - 0.42) * (family === 'river' ? 0.3 : 0.24),
      family === 'river' ? -0.2 : -0.04,
      family === 'river' ? 0.64 : 0.86,
    );
    const direction = directionFromAngles(yaw, pitch);
    const retention = isContinuation ? 0.55 + continuation * 0.18 : 0.48 + (1 - continuation) * 0.2;
    const length = node.length * retention * (0.92 + random() * 0.16);
    const end = node.start.clone().addScaledVector(direction, length);
    const crownBottom = recipe.heightM - recipe.crown.heightM;
    end.x = THREE.MathUtils.clamp(
      end.x,
      recipe.crown.offsetXM - recipe.crown.widthM * 0.51,
      recipe.crown.offsetXM + recipe.crown.widthM * 0.51,
    );
    end.z = THREE.MathUtils.clamp(end.z, -recipe.crown.depthM * 0.51, recipe.crown.depthM * 0.51);
    end.y = THREE.MathUtils.clamp(end.y, crownBottom * 0.76, recipe.heightM * 0.985);
    const radius = node.radius * (isContinuation ? 0.69 : 0.56) * (0.94 + random() * 0.08);
    const curve = loadedCurve(node.start, end, {
      lift: (family === 'river' ? 0.14 : 0.19) + riseControl * 0.12,
      sag: (recipe.branches.weightSag ?? 0.2) * (family === 'river' ? 0.72 : 0.38)
        + (recipe.branches.droop ?? 0.15) * 0.46,
      recovery: (recipe.branches.tipRecovery ?? 0.32) * (family === 'river' ? 0.9 : 1.1),
      torsion: (random() - 0.5) * (recipe.branches.torsion ?? 0.2),
    });
    const result = addCurveWood(wood, curve, node.radius, radius, node.order < 3 ? 6 : 4);
    if (node.order >= 2) {
      foliageAnchors.push({
        point: curve.getPoint(0.68),
        strength: 0.5 + random() * 0.28,
        order: node.order,
        subtreeId: node.subtreeId,
        tangent: curve.getTangent(0.68),
      });
    }
    // Mature eucalypts retain foliage along the outer half of second-order
    // axes, not solely at their endpoints. These sprays fill the supported
    // branch envelope without putting leaves on the clear inner scaffold.
    const outerAxisRandom = randomFor(recipe, `${node.id}/${childIndex}/outer-axis-retention`);
    const coverage = coverageFor(recipe);
    if (node.order <= 2 && outerAxisRandom() < Math.min(1, 0.54 + coverage * 0.46)) {
      const retainedStops = node.order === 1 ? [0.42, 0.72] : [0.62];
      retainAlongCurve(
        context,
        curve,
        node.subtreeId,
        `${node.id}/${childIndex}/outer-axis`,
        node.order,
        retainedStops,
      );
      if (coverage > 1.25 && outerAxisRandom() < Math.min(0.92, (coverage - 1.1) * 0.68)) {
        terminalSprays(
          context,
          curve.getPoint(0.82),
          curve.getTangent(0.82),
          node.subtreeId,
          `${node.id}/${childIndex}/outer-axis-extra`,
          node.order,
        );
      }
    }
    growFork(context, {
      id: `${node.id}/${childIndex}`,
      subtreeId: node.subtreeId,
      start: result.end,
      direction: result.tangent,
      length,
      radius,
      order: node.order + 1,
    });
  }
}

function buildRiverStructure(context, bole) {
  const { recipe, wood } = context;
  const leaderTargets = [
    [-0.16, 0.59, -0.12],
    [0.13, 0.64, 0.12],
    [0.01, 0.55, -0.22],
  ];
  const leaders = [];
  for (let index = 0; index < leaderTargets.length; index += 1) {
    const random = randomFor(recipe, `river/leader-${index}`);
    const start = bole.curve.getPoint(0.82 + index * 0.075);
    const target = leaderTargets[index];
    const end = new THREE.Vector3(
      recipe.crown.offsetXM + recipe.crown.widthM * (target[0] + (random() - 0.5) * 0.035),
      recipe.heightM * (target[1] + (random() - 0.5) * 0.025),
      recipe.crown.depthM * (target[2] + (random() - 0.5) * 0.04),
    );
    const curve = loadedCurve(start, end, {
      lift: 0.17,
      sag: recipe.branches.weightSag * 0.34,
      recovery: recipe.branches.tipRecovery * 0.62,
      torsion: (random() - 0.5) * recipe.branches.torsion,
    });
    const radius = recipe.trunk.baseRadiusM * (0.33 - index * 0.035);
    const result = addCurveWood(wood, curve, recipe.trunk.baseRadiusM * (0.46 - index * 0.045), radius, 8);
    leaders.push({ curve, result });
    retainAlongCurve(
      context,
      curve,
      `river-leader-mass-${index}`,
      `river/leader-${index}/retained-crown`,
      1,
      [0.34, 0.46, 0.58, 0.7, 0.81, 0.91],
    );
    terminalSprays(
      context,
      result.end,
      result.tangent,
      `river-leader-tip-${index}`,
      `river/leader-${index}/tip`,
      1,
    );
    growFork(context, {
      id: `river/leader-${index}/inner-crown`,
      subtreeId: `river-inner-lobe-${index}`,
      start: curve.getPoint(0.56),
      direction: curve.getTangent(0.56),
      length: recipe.crown.widthM * (0.09 + random() * 0.012) * recipe.branches.reach,
      radius: radius * 0.5,
      order: 2,
    });
  }

  const lobeTargets = [
    [-0.31, 0.27, -0.28, 0.25], [0.29, 0.31, 0.27, 0.24],
    [-0.29, 0.47, 0.31, 0.22], [0.27, 0.5, -0.3, 0.21],
    [-0.2, 0.65, -0.24, 0.2], [0.18, 0.69, 0.25, 0.19],
    [-0.02, 0.8, 0.05, 0.18], [-0.34, 0.58, 0.01, 0.2],
    [0.33, 0.61, 0.07, 0.2],
  ];
  const scaffoldCount = THREE.MathUtils.clamp(
    Math.round(recipe.branches.primaryPerTrunk * 0.62),
    5,
    7,
  );
  const crownBottom = recipe.heightM - recipe.crown.heightM;
  for (let index = 0; index < scaffoldCount; index += 1) {
    const random = randomFor(recipe, `river/scaffold-${index}`);
    const [nx, ny, nz, mass] = lobeTargets[index];
    const parentLeader = leaders[index % leaders.length];
    const attachT = 0.28 + (index % 4) * 0.1 + (random() - 0.5) * 0.06;
    const start = index < 2
      ? bole.curve.getPoint(0.68 + index * 0.18)
      : parentLeader.curve.getPoint(attachT);
    const end = new THREE.Vector3(
      recipe.crown.offsetXM + nx * recipe.crown.widthM * recipe.branches.reach * (0.94 + random() * 0.08),
      crownBottom + ny * recipe.crown.heightM + (random() - 0.5) * 0.7,
      nz * recipe.crown.depthM * (0.94 + random() * 0.1),
    );
    const radius = recipe.trunk.baseRadiusM * mass * (0.9 + random() * 0.1);
    const curve = loadedCurve(start, end, {
      lift: 0.16 + recipe.branches.rise * 0.14,
      sag: recipe.branches.weightSag * 0.92 + recipe.branches.droop * 0.34,
      recovery: recipe.branches.tipRecovery,
      torsion: (random() - 0.5) * recipe.branches.torsion * 1.6,
    });
    const result = addCurveWood(wood, curve, radius * 1.08, radius * 0.46, 7);
    const span = start.distanceTo(end);
    retainAlongCurve(
      context,
      curve,
      `river-scaffold-mass-${index}`,
      `river/scaffold-${index}/retained-crown`,
      1,
      [0.32, 0.44, 0.56, 0.68, 0.8, 0.9],
    );
    growFork(context, {
      id: `river/scaffold-${index}`,
      subtreeId: `river-lobe-${index + 3}`,
      start: result.end,
      direction: result.tangent,
      length: Math.min(recipe.crown.widthM * 0.105, span * 0.28),
      radius: radius * 0.46,
      order: 1,
    });
  }
}

function buildSpottedStructure(context, bole) {
  const { recipe, wood } = context;
  const axisTargets = [
    [-0.22, 0.74, -0.14], [0.08, 0.84, 0.14],
    [0.27, 0.72, -0.2],
  ];
  const axes = [];
  for (let index = 0; index < axisTargets.length; index += 1) {
    const random = randomFor(recipe, `spotted/axis-${index}`);
    const [nx, ny, nz] = axisTargets[index];
    const start = bole.curve.getPoint(0.76 + index * 0.1);
    const end = new THREE.Vector3(
      recipe.crown.offsetXM + nx * recipe.crown.widthM * (0.92 + random() * 0.1),
      recipe.heightM * (ny + (random() - 0.5) * 0.025),
      nz * recipe.crown.depthM,
    );
    const radius = recipe.trunk.baseRadiusM * (0.39 - index * 0.05);
    const curve = loadedCurve(start, end, {
      lift: 0.2 + recipe.branches.rise * 0.16,
      sag: recipe.branches.weightSag * 0.34,
      recovery: recipe.branches.tipRecovery * 1.08,
      torsion: (random() - 0.5) * recipe.branches.torsion * 1.2,
    });
    const result = addCurveWood(wood, curve, radius * 1.18, radius * 0.78, 8);
    axes.push({ curve, result });
    retainAlongCurve(
      context,
      curve,
      `spotted-axis-mass-${index}`,
      `spotted/axis-${index}/retained-crown`,
      1,
      [0.34, 0.46, 0.58, 0.7, 0.81, 0.91],
    );
    terminalSprays(
      context,
      result.end,
      result.tangent,
      `spotted-axis-tip-${index}`,
      `spotted/axis-${index}/tip`,
      1,
    );
    growFork(context, {
      id: `spotted/axis-${index}/inner-crown`,
      subtreeId: `spotted-inner-lobe-${index}`,
      start: curve.getPoint(0.58),
      direction: curve.getTangent(0.58),
      length: recipe.crown.widthM * (0.085 + random() * 0.012) * recipe.branches.reach,
      radius: radius * 0.46,
      order: 2,
    });
  }

  const lobeTargets = [
    [-0.37, 0.32, -0.27, 0.27], [0.36, 0.36, 0.26, 0.26],
    [-0.32, 0.51, 0.29, 0.24], [0.31, 0.55, -0.28, 0.23],
    [-0.15, 0.69, -0.22, 0.21], [0.15, 0.74, 0.23, 0.2],
    [0.31, 0.57, 0.06, 0.22],
  ];
  const axisCount = THREE.MathUtils.clamp(
    Math.round(recipe.branches.primaryPerTrunk * 0.52),
    5,
    lobeTargets.length,
  );
  const crownBottom = recipe.heightM - recipe.crown.heightM;
  for (let index = 0; index < axisCount; index += 1) {
    const random = randomFor(recipe, `spotted/scaffold-${index}`);
    const [nx, ny, nz, mass] = lobeTargets[index];
    const parent = axes[index % axes.length];
    const start = parent.curve.getPoint(0.3 + (index % 3) * 0.14 + random() * 0.05);
    const end = new THREE.Vector3(
      recipe.crown.offsetXM + nx * recipe.crown.widthM * recipe.branches.reach * (0.94 + random() * 0.08),
      crownBottom + ny * recipe.crown.heightM + (random() - 0.5) * 0.45,
      nz * recipe.crown.depthM * (0.94 + random() * 0.1),
    );
    const radius = recipe.trunk.baseRadiusM * mass * (0.94 + random() * 0.1);
    const curve = loadedCurve(start, end, {
      lift: 0.18 + recipe.branches.rise * 0.18,
      sag: recipe.branches.weightSag * 0.38,
      recovery: recipe.branches.tipRecovery * 1.08,
      torsion: (random() - 0.5) * recipe.branches.torsion * 1.3,
    });
    const result = addCurveWood(wood, curve, radius * 1.05, radius * 0.48, 6);
    retainAlongCurve(
      context,
      curve,
      `spotted-scaffold-mass-${index}`,
      `spotted/scaffold-${index}/retained-crown`,
      1,
      [0.32, 0.44, 0.56, 0.68, 0.8, 0.9],
    );
    growFork(context, {
      id: `spotted/scaffold-${index}`,
      subtreeId: `spotted-scaffold-lobe-${index}`,
      start: result.end,
      direction: result.tangent,
      length: recipe.crown.widthM * (0.09 + random() * 0.018) * recipe.branches.reach,
      radius: radius * 0.48,
      order: 1,
    });
  }
}

function barkColor(recipe, family, position) {
  const x = position.x;
  const y = position.y;
  const z = position.z;
  const patch = (Math.sin(x * 1.87 + y * 0.71 + z * 2.31 + recipe.seed * 0.0013)
    + Math.sin(x * 4.17 - y * 1.13 + z * 3.07) * 0.48 + 1.48) / 2.96;
  const fine = (Math.sin(x * 9.1 + y * 2.7 - z * 7.3) + 1) * 0.5;
  if (family === 'river') {
    if (y / recipe.heightM < 0.18) {
      return new THREE.Color('#4b4037').lerp(new THREE.Color('#74604e'), patch * 0.52);
    }
    const palette = patch > 0.7 ? '#a39886' : (patch < 0.27 ? '#e0d8c8' : '#c7c0b1');
    return new THREE.Color(palette).lerp(new THREE.Color('#8d8d83'), fine * 0.12);
  }
  const palette = patch > 0.76 ? '#a67868'
    : (patch > 0.53 ? '#c8bba2' : (patch > 0.3 ? '#9d9a8d' : '#d6cbb5'));
  return new THREE.Color(palette).lerp(new THREE.Color('#777e78'), fine * 0.09);
}

function colorWoodGeometries(geometries, recipe, family) {
  for (const geometry of geometries) {
    geometry.deleteAttribute('uv');
    const positions = geometry.getAttribute('position');
    const colors = new Float32Array(positions.count * 3);
    const position = new THREE.Vector3();
    for (let index = 0; index < positions.count; index += 1) {
      position.fromBufferAttribute(positions, index);
      const color = barkColor(recipe, family, position);
      colors[index * 3] = color.r;
      colors[index * 3 + 1] = color.g;
      colors[index * 3 + 2] = color.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
}

function addLeaf(positions, colors, uvs, indices, center, longAxis, widthAxis, length, width, color) {
  const baseIndex = positions.length / 3;
  const tipA = center.clone().addScaledVector(longAxis, length * -0.52);
  const sideA = center.clone().addScaledVector(widthAxis, width * 0.5).addScaledVector(longAxis, -length * 0.04);
  const tipB = center.clone().addScaledVector(longAxis, length * 0.48);
  const sideB = center.clone().addScaledVector(widthAxis, width * -0.5).addScaledVector(longAxis, -length * 0.04);
  for (const point of [tipA, sideA, tipB, sideB]) {
    positions.push(point.x, point.y, point.z);
    colors.push(color.r, color.g, color.b);
  }
  indices.push(baseIndex, baseIndex + 1, baseIndex + 3, baseIndex + 1, baseIndex + 2, baseIndex + 3);
  uvs.push(0.5, 1, 1, 0.5, 0.5, 0, 0, 0.5);
}

function buildLeafGeometry(recipe, family, sprays) {
  const positions = [];
  const colors = [];
  const uvs = [];
  const indices = [];
  // Coverage changes the number of retained foliage-bearing spray sites in
  // the branch graph. Each retained twig keeps a stable leaf packet density.
  const legacyLeavesPerSpray = family === 'river' ? 44 : 46;
  const leafControls = resolveEzTreeLeafControls(recipe, {
    count: legacyLeavesPerSpray,
    start: 0.08,
    size: family === 'river' ? 0.53 : 0.49,
    sizeVariance: 0,
    angle: 0,
  });
  const leavesPerSpray = leafControls.countIsExplicit ? leafControls.count : legacyLeavesPerSpray;
  const dark = new THREE.Color(recipe.materials.foliage).multiplyScalar(family === 'river' ? 0.48 : 0.64);
  const tip = new THREE.Color(recipe.materials.foliageTip).multiplyScalar(family === 'river' ? 0.58 : 0.7);
  for (const spray of sprays) {
    const random = randomFor(recipe, `${spray.eventId}/leaves`);
    for (let index = 0; index < leavesPerSpray; index += 1) {
      const t = leafControls.start + random() * (1 - leafControls.start);
      const center = spray.curve.getPoint(t);
      const tangent = spray.curve.getTangent(t).normalize();
      const around = random() * Math.PI * 2;
      const radial = new THREE.Vector3(
        Math.cos(around),
        (random() - 0.5) * (family === 'river' ? 0.68 : 0.82),
        Math.sin(around),
      ).normalize();
      // A narrow packet around the visible twig prevents detached foliage
      // clouds. Broader occupancy comes from retaining more actual sprays.
      const lobeRadius = Math.pow(random(), 0.62) * (family === 'river' ? 1.02 : 0.86);
      center.add(new THREE.Vector3(
        radial.x * lobeRadius,
        radial.y * lobeRadius * (family === 'river' ? 0.82 : 1.08),
        radial.z * lobeRadius * (family === 'river' ? 0.78 : 0.9),
      ));
      // Adult eucalypt leaves commonly hang, but a crown contains many pitch
      // angles. Keeping a deterministic range prevents the aerial view from
      // collapsing to edge-on dots while retaining the pendulous silhouette.
      const pendulous = family === 'river' ? 0.4 + random() * 0.42 : 0.3 + random() * 0.36;
      let longAxis = tangent.clone().multiplyScalar(1 - pendulous)
        .add(new THREE.Vector3((random() - 0.5) * 0.42, -pendulous, (random() - 0.5) * 0.42))
        .normalize();
      const crownFacing = random() < (family === 'river' ? 0.34 : 0.26);
      if (crownFacing) {
        longAxis = new THREE.Vector3(tangent.x, (random() - 0.5) * 0.12, tangent.z).normalize();
      }
      const planeGuide = crownFacing
        ? UP
        : new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
      let widthAxis = new THREE.Vector3().crossVectors(longAxis, planeGuide).normalize();
      if (widthAxis.lengthSq() < 0.01) widthAxis = new THREE.Vector3(1, 0, 0);
      if (leafControls.angleIsExplicit) widthAxis.applyAxisAngle(longAxis, leafControls.angleRadians);
      // Gameplay LOD: each blade represents a tiny overlapping leaf packet.
      // The lanceolate silhouette is explicit geometry, not an alpha card.
      const legacyLength = family === 'river' ? 0.4 + random() * 0.27 : 0.37 + random() * 0.24;
      const length = variedLeafSize(legacyLength, leafControls, random);
      const width = length * (family === 'river' ? 0.22 + random() * 0.08 : 0.24 + random() * 0.08);
      const color = dark.clone().lerp(tip, 0.08 + random() * 0.34);
      addLeaf(positions, colors, uvs, indices, center, longAxis, widthAxis, length, width, color);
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

export function buildEucalyptTree(recipe) {
  const family = recipe.species === 'corymbia-maculata' || recipe.architecture === 'eucalypt-irregular-ascending'
    ? 'spotted'
    : 'river';
  const wood = [];
  const sprays = [];
  const foliageAnchors = [];
  const trunkTops = [];
  const context = {
    recipe,
    family,
    wood,
    sprays,
    foliageAnchors,
    maxOrder: THREE.MathUtils.clamp(Math.round(recipe.branches.hierarchyDepth ?? recipe.branches.branchOrders ?? 3), 2, 4),
  };

  addBaseFlare(recipe, family, wood);
  const bole = addBole(recipe, family, wood);
  if (family === 'river') buildRiverStructure(context, bole);
  else buildSpottedStructure(context, bole);

  colorWoodGeometries(wood, recipe, family);
  const woodGeometry = mergeGeometries(wood, false);
  const foliageGeometry = buildLeafGeometry(recipe, family, sprays);
  applyRoundedFoliageNormals(foliageGeometry, recipe);
  if (!woodGeometry) {
    throw new Error(`Unable to build ${family} eucalypt geometry`);
  }

  const woodMaterial = createTreeBarkMaterial(recipe, {
    vertexColors: true,
    roughness: family === 'river' ? 0.91 : 0.82,
  });
  const foliageMaterial = createTreeFoliageMaterial(recipe, {
    vertexColors: true,
    roughness: 0.86,
  });

  const group = new THREE.Group();
  group.name = recipe.id;
  const barkMesh = new THREE.Mesh(woodGeometry, woodMaterial);
  barkMesh.name = `${recipe.id}-eucalypt-wood`;
  barkMesh.castShadow = true;
  barkMesh.receiveShadow = true;
  const foliageMesh = new THREE.Mesh(foliageGeometry, foliageMaterial);
  foliageMesh.name = `${recipe.id}-explicit-leaves`;
  foliageMesh.castShadow = false;
  foliageMesh.receiveShadow = true;
  group.add(barkMesh, foliageMesh);
  const foliageStats = {
    mode: 'terminal-retention-and-path-allocation',
    coverageScale: coverageFor(recipe),
    retainedTerminalPaths: sprays.length,
    sprayCount: sprays.length,
    leafPrimitiveLengthM: family === 'river' ? [0.4, 0.67] : [0.37, 0.61],
  };
  const activeControls = [
    'heightM', 'trunk.baseRadiusM', 'trunk.lean', 'trunk.curve',
    'branches.primaryPerTrunk', 'branches.reach', 'branches.rise', 'branches.droop',
    'branches.weightSag', 'branches.forkSpread', 'branches.continuationBias',
    'branches.tipRecovery', 'branches.torsion', 'branches.hierarchyDepth', 'branches.branchOrders',
    'crown.widthM', 'crown.depthM', 'crown.heightM', 'crown.coverageScale',
    'leaves.angle', 'leaves.count', 'leaves.start', 'leaves.size', 'leaves.sizeVariance',
    ...ezTreeTextureControlPaths(recipe).filter((path) => (
      !path.startsWith('bark.') || path === 'bark.flatShading'
    )),
  ];
  activeControls.push('trunk.clearRatio');
  if (family === 'river') activeControls.push('crown.offsetXM');
  const effectivePrimaryScaffolds = THREE.MathUtils.clamp(
    Math.round(recipe.branches.primaryPerTrunk * (family === 'river' ? 0.62 : 0.52)),
    5,
    7,
  );
  const structureStats = {
    groundStemCount: 1,
    firstForkHeightM: Number(bole.forkHeight.toFixed(2)),
    firstForkHeightRatio: Number((bole.forkHeight / recipe.heightM).toFixed(3)),
    authoredCrownBaseM: Number((recipe.heightM - recipe.crown.heightM).toFixed(2)),
    effectivePrimaryScaffolds,
  };
  group.userData = {
    treeArchitecture: recipe,
    eucalyptFamily: family,
    foliageCoverage: foliageStats,
    structureStats,
    activeControls,
  };

  woodGeometry.computeBoundingBox();
  foliageGeometry.computeBoundingBox();
  const combined = woodGeometry.boundingBox.clone().union(foliageGeometry.boundingBox);
  trunkTops.push(new THREE.Vector3(
    (combined.min.x + combined.max.x) * 0.5,
    combined.max.y,
    (combined.min.z + combined.max.z) * 0.5,
  ));
  const triangleCount = (geometry) => (geometry.index
    ? geometry.index.count
    : geometry.getAttribute('position').count) / 3;
  return {
    group,
    recipe,
    triangles: Math.round(triangleCount(woodGeometry) + triangleCount(foliageGeometry)),
    drawCalls: 2,
    trunkTops,
    foliageAnchors,
    foliageStats,
    structureStats,
    activeControls,
  };
}
