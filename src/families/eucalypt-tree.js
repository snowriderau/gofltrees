import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  applyRoundedFoliageNormals,
  createTreeBarkMaterial,
  createTreeFoliageMaterial,
  resolveEzTreeLeafControls,
  variedLeafSize,
} from '../tree-textures.js';

const UP = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;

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

function controlsFor(recipe) {
  return {
    leaderPersistence: clamp(recipe.trunk.leaderPersistence ?? 0.72, 0, 1),
    tipRadiusRatio: clamp(recipe.trunk.tipRadiusRatio ?? 0.16, 0.04, 0.38),
    codominantLeaders: clamp(Math.round(recipe.trunk.codominantLeaders ?? 2), 1, 5),
    branchRetention: clamp(recipe.branches.branchRetention ?? 0.88, 0.35, 1),
    shoulderPersistence: clamp(recipe.crown.shoulderPersistence ?? 0.55, 0, 1),
    asymmetry: clamp(recipe.crown.asymmetry ?? 0.22, 0, 0.8),
    roughBarkHeight: clamp(recipe.bark?.roughBarkHeight ?? 0.18, 0, 1),
    furrowStrength: clamp(recipe.bark?.furrowStrength ?? 0.24, 0, 1),
    sprayDroop: clamp(recipe.foliage?.sprayDroop ?? 0.45, 0, 1),
    packetSpreadM: clamp(recipe.crown.clusterScaleM ?? 0.9, 0.3, 4),
  };
}

function coverageFor(recipe) {
  return clamp(recipe.crown.coverageScale ?? recipe.foliage?.coverageScale ?? 1, 0.35, 2.5);
}

function cylinderBetween(start, end, radiusStart, radiusEnd, radialSegments = 7) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = Math.max(direction.length(), 0.001);
  const geometry = new THREE.CylinderGeometry(
    Math.max(0.005, radiusEnd),
    Math.max(0.007, radiusStart),
    length,
    radialSegments,
    1,
    false,
  );
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, direction.clone().normalize()));
  geometry.translate(
    (start.x + end.x) * 0.5,
    (start.y + end.y) * 0.5,
    (start.z + end.z) * 0.5,
  );
  return geometry;
}

function loadedCurve(start, end, options = {}) {
  const delta = new THREE.Vector3().subVectors(end, start);
  const horizontal = new THREE.Vector3(delta.x, 0, delta.z);
  const span = Math.max(horizontal.length(), delta.length() * 0.34, 0.5);
  const perpendicular = horizontal.lengthSq() > 0.001
    ? new THREE.Vector3(-horizontal.z, 0, horizontal.x).normalize()
    : new THREE.Vector3(1, 0, 0);
  const controlA = start.clone()
    .addScaledVector(delta, 0.28)
    .addScaledVector(UP, span * (options.lift ?? 0.12))
    .addScaledVector(perpendicular, span * (options.torsion ?? 0));
  const controlB = end.clone()
    .addScaledVector(delta, -0.25)
    .addScaledVector(UP, -span * ((options.sag ?? 0.2) * 0.72 + (options.recovery ?? 0.3) * 0.3))
    .addScaledVector(perpendicular, -span * (options.torsion ?? 0) * 0.42);
  return new THREE.CubicBezierCurve3(start, controlA, controlB, end);
}

function addCurveWood(wood, curve, radiusStart, radiusEnd, segments = 6, collar = true) {
  let previous = curve.getPoint(0);
  if (collar && radiusStart > 0.075) {
    const collarGeometry = new THREE.SphereGeometry(radiusStart * 1.04, 7, 5);
    collarGeometry.scale(1.08, 0.8, 1.08);
    collarGeometry.translate(previous.x, previous.y, previous.z);
    wood.push(collarGeometry);
  }
  for (let index = 1; index <= segments; index += 1) {
    const t0 = (index - 1) / segments;
    const t1 = index / segments;
    const next = curve.getPoint(t1);
    wood.push(cylinderBetween(
      previous,
      next,
      THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t0, 0.86)),
      THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t1, 0.86)),
      radiusStart > 0.16 ? 9 : 6,
    ));
    previous = next;
  }
  return {
    end: curve.getPoint(1),
    tangent: curve.getTangent(1).normalize(),
  };
}

function anglesFromDirection(direction) {
  return {
    yaw: Math.atan2(direction.z, direction.x),
    pitch: Math.asin(clamp(direction.y, -1, 1)),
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

function addTrunkSystem(context) {
  const { recipe, controls, wood } = context;
  const height = recipe.heightM;
  const baseRadius = recipe.trunk.baseRadiusM;
  const forkHeight = clamp(height * recipe.trunk.clearRatio, height * 0.1, height * 0.72);
  const crownTop = height * 0.985;
  const flareHeight = baseRadius * (1.35 + controls.furrowStrength * 0.45);
  wood.push(cylinderBetween(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, flareHeight, 0),
    baseRadius * (1.13 + controls.furrowStrength * 0.16),
    baseRadius * 0.98,
    11,
  ));

  const random = randomFor(recipe, 'eucalypt/bole');
  const leanX = recipe.trunk.lean * height;
  const forkPoint = new THREE.Vector3(
    leanX * 0.58 + (random() - 0.5) * recipe.trunk.curve * 0.42,
    forkHeight,
    (random() - 0.5) * recipe.trunk.curve * 0.52,
  );
  const boleControl = new THREE.Vector3(
    leanX * 0.24 + (random() - 0.5) * recipe.trunk.curve * 1.2,
    forkHeight * 0.54,
    (random() - 0.5) * recipe.trunk.curve * 1.05,
  );
  const boleCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, flareHeight * 0.72, 0),
    boleControl,
    forkPoint,
  );
  const forkRadius = baseRadius * THREE.MathUtils.lerp(
    0.62,
    controls.tipRadiusRatio * 1.55,
    forkHeight / height,
  );
  addCurveWood(wood, boleCurve, baseRadius * 0.98, forkRadius, 13, false);

  const leaderCurves = [];
  for (let index = 0; index < controls.codominantLeaders; index += 1) {
    const leaderRandom = randomFor(recipe, `eucalypt/leader-${index}`);
    const primary = index === 0;
    const startT = primary ? 1 : clamp(0.79 + index * 0.045, 0.8, 0.98);
    const start = boleCurve.getPoint(startT);
    const dominance = primary ? controls.leaderPersistence : 1 - controls.leaderPersistence * 0.34;
    const endHeightRatio = primary
      ? 0.88 + controls.leaderPersistence * 0.105
      : 0.72 + dominance * 0.2 - index * 0.025 + leaderRandom() * 0.035;
    const leaderAngle = primary
      ? 0
      : ((index - 1) / Math.max(1, controls.codominantLeaders - 1)) * Math.PI * 2
        + (leaderRandom() - 0.5) * 0.38;
    const spread = recipe.crown.widthM * (0.05 + (1 - controls.leaderPersistence) * 0.22);
    const end = new THREE.Vector3(
      recipe.crown.offsetXM + leanX + (primary ? 0 : Math.cos(leaderAngle) * spread * (0.78 + leaderRandom() * 0.36)),
      Math.min(crownTop, height * endHeightRatio),
      primary
        ? (leaderRandom() - 0.5) * recipe.crown.depthM * 0.08
        : Math.sin(leaderAngle) * spread * recipe.crown.depthM / recipe.crown.widthM,
    );
    const curve = loadedCurve(start, end, {
      lift: 0.28 + controls.leaderPersistence * 0.14,
      sag: recipe.branches.weightSag * (0.08 + (1 - controls.leaderPersistence) * 0.22),
      recovery: recipe.branches.tipRecovery * 0.7,
      torsion: (leaderRandom() - 0.5) * recipe.branches.torsion * 0.5,
    });
    const startRadius = forkRadius * (primary ? 0.88 : 0.68) * (1 - index * 0.045);
    const endRadius = Math.max(baseRadius * controls.tipRadiusRatio * (primary ? 1 : 0.72), 0.014);
    addCurveWood(wood, curve, startRadius, endRadius, 9, index > 0);
    leaderCurves.push(curve);
  }

  return { boleCurve, forkHeight, crownTop, forkRadius, leaderCurves };
}

function addTerminalSprays(context, start, tangent, eventId, order, supportCurve = null) {
  const { recipe, controls, wood, sprays, foliageAnchors } = context;
  const random = randomFor(recipe, `${eventId}/sprays`);
  const baseAngles = anglesFromDirection(tangent);
  const count = clamp(Math.round((1.8 + coverageFor(recipe) * 1.3) * (0.86 + random() * 0.3)), 2, 5);
  const packetLengthScale = clamp(controls.packetSpreadM / 0.9, 0.42, 2.5);
  const baseLength = clamp(recipe.heightM * 0.055, 0.58, 2.2)
    * clamp(recipe.branches.reach, 0.6, 1.4)
    * packetLengthScale;
  for (let index = 0; index < count; index += 1) {
    const sprayRandom = randomFor(recipe, `${eventId}/spray-${index}`);
    const yaw = baseAngles.yaw
      + (index - (count - 1) * 0.5) * (0.38 + controls.asymmetry * 0.08)
      + (sprayRandom() - 0.5) * 0.4;
    const pitch = baseAngles.pitch * 0.3
      + (sprayRandom() - 0.5) * 1.05
      + (index % 2 === 0 ? -0.12 : 0.16)
      - controls.sprayDroop * 0.18;
    const length = baseLength * (0.72 + sprayRandom() * 0.62);
    const end = start.clone().addScaledVector(directionFromAngles(yaw, pitch), length);
    end.y -= length * controls.sprayDroop * (0.12 + sprayRandom() * 0.16);
    end.x = clamp(end.x, recipe.crown.offsetXM - recipe.crown.widthM * 0.54, recipe.crown.offsetXM + recipe.crown.widthM * 0.54);
    end.z = clamp(end.z, -recipe.crown.depthM * 0.54, recipe.crown.depthM * 0.54);
    end.y = clamp(end.y, recipe.heightM - recipe.crown.heightM, recipe.heightM * 0.998);
    const curve = new THREE.LineCurve3(start, end);
    wood.push(cylinderBetween(start, end, 0.021 + order * 0.003, 0.005, 4));
    sprays.push({ curve, eventId: `${eventId}/spray-${index}`, supportCurve });
    foliageAnchors.push({
      point: curve.getPoint(0.56),
      supportEnd: curve.getPoint(1),
      order,
      eventId,
    });
  }
}

function retainAlongCurve(context, curve, eventPrefix, order, stops) {
  for (let index = 0; index < stops.length; index += 1) {
    const t = stops[index];
    addTerminalSprays(
      context,
      curve.getPoint(t),
      curve.getTangent(t),
      `${eventPrefix}/retained-${index}`,
      order,
      curve,
    );
  }
}

function occupiedStops(recipe, role) {
  const coverage = coverageFor(recipe);
  const stopCount = role === 'leader'
    ? clamp(Math.ceil(1 + coverage), 2, 3)
      : role === 'outer'
        ? clamp(Math.round(coverage), 1, 3)
        : clamp(Math.ceil(coverage), 1, 2);
  const bounds = role === 'leader'
    ? [0.72, 0.97]
    : role === 'outer'
      ? [0.55, 0.9]
      : [0.75, 0.92];
  if (stopCount === 1) return [bounds[1]];
  return Array.from({ length: stopCount }, (_, index) => (
    THREE.MathUtils.lerp(bounds[0], bounds[1], index / (stopCount - 1))
  ));
}

function ramifyScaffold(context, scaffoldCurve, eventPrefix, parentLength, parentRadius, tierT) {
  const { recipe, controls, wood } = context;
  const desiredCount = clamp(Math.round(1.4 + controls.branchRetention * 1.8), 2, 3);
  const highShoulder = controls.shoulderPersistence > 0.8 && tierT < 0.5;
  const lowerT = highShoulder ? 0.58 : 0.34;
  const upperT = highShoulder ? 0.88 : 0.8;
  for (let index = 0; index < desiredCount; index += 1) {
    const random = randomFor(recipe, `${eventPrefix}/bearer-${index}`);
    if (index < desiredCount - 1 && random() > controls.branchRetention) continue;
    const t = THREE.MathUtils.lerp(lowerT, upperT, desiredCount === 1 ? 1 : index / (desiredCount - 1));
    const start = scaffoldCurve.getPoint(t);
    const parentAngles = anglesFromDirection(scaffoldCurve.getTangent(t).normalize());
    const handedness = index % 2 === 0 ? -1 : 1;
    const yaw = parentAngles.yaw
      + handedness * (0.52 + recipe.branches.forkSpread * 0.72)
      + (random() - 0.5) * (0.36 + controls.asymmetry * 0.5);
    const pitch = clamp(
      parentAngles.pitch * 0.42
        + recipe.branches.rise * (0.72 + tierT * 0.28)
        - recipe.branches.droop * 0.3
        + (random() - 0.5) * 0.3,
      -0.28,
      1.08,
    );
    const length = parentLength * (0.22 + controls.branchRetention * 0.11) * (0.86 + random() * 0.24);
    const end = start.clone().addScaledVector(directionFromAngles(yaw, pitch), length);
    const crownBottom = recipe.heightM - recipe.crown.heightM;
    end.x = clamp(end.x, recipe.crown.offsetXM - recipe.crown.widthM * 0.54, recipe.crown.offsetXM + recipe.crown.widthM * 0.54);
    end.z = clamp(end.z, -recipe.crown.depthM * 0.54, recipe.crown.depthM * 0.54);
    end.y = clamp(end.y, crownBottom, recipe.heightM * 0.993);
    const radius = Math.max(0.012, parentRadius * (0.3 + random() * 0.08));
    const curve = loadedCurve(start, end, {
      lift: 0.1 + recipe.branches.rise * 0.16,
      sag: recipe.branches.weightSag * 0.64 + recipe.branches.droop * 0.28,
      recovery: recipe.branches.tipRecovery,
      torsion: (random() - 0.5) * recipe.branches.torsion,
    });
    const result = addCurveWood(wood, curve, parentRadius * 0.42, radius, 5, false);
    growFork(context, {
      id: `${eventPrefix}/bearer-${index}`,
      start: result.end,
      direction: result.tangent,
      length: length * 0.58,
      radius,
      order: 2,
      supportCurve: curve,
    });
  }
}

function growFork(context, node) {
  const { recipe, controls, wood, maxOrder } = context;
  if (node.order > maxOrder || node.length < 0.62 || node.radius < 0.012) {
    addTerminalSprays(context, node.start, node.direction, node.id, node.order, node.supportCurve);
    return;
  }

  const parentAngles = anglesFromDirection(node.direction);
  const continuationBias = clamp(recipe.branches.continuationBias ?? 0.7, 0.42, 0.92);
  for (let childIndex = 0; childIndex < 2; childIndex += 1) {
    const random = randomFor(recipe, `${node.id}/child-${childIndex}`);
    const continuation = childIndex === 0;
    const handedness = childIndex === 0 ? -1 : 1;
    const orderScale = 1 / (1 + node.order * 0.17);
    const spread = recipe.branches.forkSpread * (0.68 + random() * 0.56) * orderScale;
    const yaw = parentAngles.yaw
      + handedness * spread * (continuation ? 0.48 : 1.08)
      + (random() - 0.5) * recipe.branches.torsion;
    const pitch = clamp(
      parentAngles.pitch * (continuation ? 0.76 : 0.52)
        + recipe.branches.rise * (continuation ? 0.64 : 0.82)
        + (random() - 0.47) * 0.32,
      -0.32,
      1.08,
    );
    const direction = directionFromAngles(yaw, pitch);
    const retention = continuation ? 0.53 + continuationBias * 0.2 : 0.48 + (1 - continuationBias) * 0.22;
    const length = node.length * retention * (0.9 + random() * 0.2);
    const end = node.start.clone().addScaledVector(direction, length);
    const crownBottom = recipe.heightM - recipe.crown.heightM;
    end.x = clamp(end.x, recipe.crown.offsetXM - recipe.crown.widthM * 0.52, recipe.crown.offsetXM + recipe.crown.widthM * 0.52);
    end.z = clamp(end.z, -recipe.crown.depthM * 0.52, recipe.crown.depthM * 0.52);
    end.y = clamp(end.y, crownBottom * 0.85, recipe.heightM * 0.993);
    const radius = node.radius * (continuation ? 0.68 : 0.56) * (0.93 + random() * 0.1);
    const curve = loadedCurve(node.start, end, {
      lift: 0.11 + recipe.branches.rise * 0.2,
      sag: recipe.branches.weightSag * 0.76 + recipe.branches.droop * 0.42,
      recovery: recipe.branches.tipRecovery,
      torsion: (random() - 0.5) * recipe.branches.torsion,
    });
    const result = addCurveWood(wood, curve, node.radius, radius, node.order < 3 ? 5 : 3);
    const coverage = coverageFor(recipe);
    if (node.order === 2 && coverage > 0.72) {
      retainAlongCurve(
        context,
        curve,
        `${node.id}/${childIndex}/outer`,
        node.order,
        occupiedStops(recipe, 'outer'),
      );
    }
    growFork(context, {
      id: `${node.id}/${childIndex}`,
      start: result.end,
      direction: result.tangent,
      length,
      radius,
      order: node.order + 1,
      supportCurve: curve,
    });
  }
}

function crownRadiusProfile(t, shoulderPersistence) {
  const juvenile = Math.pow(Math.max(0.02, 1 - t), 0.58) * (0.78 + t * 0.22);
  const mature = 0.58 + Math.sin(Math.PI * clamp(t * 0.9 + 0.08, 0, 1)) * 0.42;
  const topGate = 0.12 + 0.88 * clamp((1 - t) / 0.1, 0, 1);
  return Math.max(0.07, THREE.MathUtils.lerp(juvenile, mature, shoulderPersistence) * topGate);
}

function addLowerLimbs(context, trunk) {
  const { recipe, controls, wood, primaryEvents } = context;
  const count = clamp(Math.round(recipe.branches.lowerPerTrunk ?? 0), 0, 6);
  for (let index = 0; index < count; index += 1) {
    const random = randomFor(recipe, `eucalypt/lower-${index}`);
    const start = trunk.boleCurve.getPoint(0.5 + index / Math.max(1, count) * 0.32);
    const yaw = (index / Math.max(1, count)) * Math.PI * 2 + (random() - 0.5) * 0.6;
    const horizontal = recipe.crown.widthM * (0.16 + random() * 0.1) * recipe.branches.reach;
    const end = new THREE.Vector3(
      start.x + Math.cos(yaw) * horizontal,
      start.y + horizontal * (recipe.branches.rise * 0.34 - recipe.branches.droop * 0.4),
      start.z + Math.sin(yaw) * horizontal * recipe.crown.depthM / recipe.crown.widthM,
    );
    const curve = loadedCurve(start, end, {
      lift: 0.12 + recipe.branches.rise * 0.12,
      sag: recipe.branches.weightSag + recipe.branches.droop * 0.45,
      recovery: recipe.branches.tipRecovery,
      torsion: (random() - 0.5) * recipe.branches.torsion,
    });
    const radius = recipe.trunk.baseRadiusM * (0.13 + random() * 0.05);
    const result = addCurveWood(wood, curve, radius * 1.18, radius * 0.42, 7);
    primaryEvents.push({ type: 'lower-survivor', attachment: start.toArray(), endpoint: end.toArray(), retained: true });
    growFork(context, {
      id: `eucalypt/lower-${index}`,
      start: result.end,
      direction: result.tangent,
      length: horizontal * 0.42,
      radius: radius * 0.42,
      order: 2,
      supportCurve: curve,
    });
  }
}

function addPrimaryScaffolds(context, trunk) {
  const { recipe, controls, wood, primaryEvents } = context;
  const potentialCount = clamp(Math.round(recipe.branches.primaryPerTrunk), 4, 14);
  const survivalRandom = randomFor(recipe, 'eucalypt/primary-survival');
  const crownBottom = recipe.heightM - recipe.crown.heightM;
  const crownSpan = trunk.crownTop - Math.max(crownBottom, trunk.forkHeight);

  for (let index = 0; index < potentialCount; index += 1) {
    const tierT = potentialCount === 1 ? 0.5 : index / (potentialCount - 1);
    const retained = tierT > 0.82 || survivalRandom() <= controls.branchRetention;
    if (!retained) {
      primaryEvents.push({ type: 'primary', index, retained: false });
      continue;
    }
    const random = randomFor(recipe, `eucalypt/scaffold-${index}`);
    const parentIndex = index % trunk.leaderCurves.length;
    const parent = trunk.leaderCurves[parentIndex];
    const attachmentT = clamp(0.08 + tierT * 0.72 + (random() - 0.5) * recipe.branches.attachmentScatterM / Math.max(crownSpan, 1), 0.04, 0.88);
    const start = parent.getPoint(attachmentT);
    const yaw = index * 2.399963229728653 + (random() - 0.5) * (0.45 + recipe.branches.torsion);
    const profile = crownRadiusProfile(tierT, controls.shoulderPersistence);
    const directional = 1
      + Math.cos(yaw) * controls.asymmetry * 0.42
      + Math.sin(yaw * 2.1) * controls.asymmetry * 0.2
      + (random() - 0.5) * controls.asymmetry * 0.72;
    const xReach = recipe.crown.widthM * 0.5 * recipe.branches.reach * profile * directional;
    const zReach = recipe.crown.depthM * 0.5 * recipe.branches.reach * profile * directional;
    const horizontal = Math.hypot(Math.cos(yaw) * xReach, Math.sin(yaw) * zReach);
    const endpointY = start.y + horizontal * (
      recipe.branches.rise * (0.75 + tierT * 0.5)
      - recipe.branches.droop * (0.24 + (1 - tierT) * 0.34)
      + recipe.branches.tipRecovery * recipe.branches.weightSag * 0.18
    );
    const end = new THREE.Vector3(
      recipe.crown.offsetXM + Math.cos(yaw) * xReach,
      clamp(endpointY, crownBottom, recipe.heightM * 0.985),
      Math.sin(yaw) * zReach,
    );
    const radius = recipe.trunk.baseRadiusM * (0.12 + profile * 0.12) * (0.92 + random() * 0.12);
    const curve = loadedCurve(start, end, {
      lift: 0.12 + recipe.branches.rise * 0.2,
      sag: recipe.branches.weightSag * 0.92 + recipe.branches.droop * 0.4,
      recovery: recipe.branches.tipRecovery,
      torsion: (random() - 0.5) * recipe.branches.torsion * 1.4,
    });
    const result = addCurveWood(wood, curve, radius, Math.max(0.012, radius * 0.34), 7);
    primaryEvents.push({
      type: 'primary',
      index,
      retained: true,
      attachment: start.toArray(),
      endpoint: end.toArray(),
      horizontalReachM: Number(horizontal.toFixed(3)),
    });
    if (coverageFor(recipe) > 0.7) {
      retainAlongCurve(
        context,
        curve,
        `eucalypt/scaffold-${index}`,
        1,
        occupiedStops(recipe, 'scaffold'),
      );
    }
    ramifyScaffold(
      context,
      curve,
      `eucalypt/scaffold-${index}`,
      horizontal,
      radius,
      tierT,
    );
    growFork(context, {
      id: `eucalypt/scaffold-${index}`,
      start: result.end,
      direction: result.tangent,
      length: Math.max(0.72, horizontal * (0.26 + recipe.branches.forkSpread * 0.22)),
      radius: Math.max(0.012, radius * 0.34),
      order: 1,
      supportCurve: curve,
    });
  }
}

function barkColor(recipe, controls, position) {
  const heightRatio = clamp(position.y / recipe.heightM, 0, 1);
  const base = new THREE.Color(recipe.bark?.tint ?? recipe.materials.bark ?? '#a79c8b');
  const light = base.clone().lerp(new THREE.Color('#e0d8c9'), 0.46);
  const patch = (Math.sin(position.x * 1.73 + position.y * 0.67 + position.z * 2.19 + recipe.seed * 0.0011)
    + Math.sin(position.x * 4.3 - position.y * 1.09 + position.z * 3.2) * 0.5 + 1.5) / 3;
  if (heightRatio <= controls.roughBarkHeight) {
    const angle = Math.atan2(position.z, position.x);
    const furrow = (Math.sin(angle * (11 + controls.furrowStrength * 15) + position.y * 0.8) + 1) * 0.5;
    const dark = base.clone().multiplyScalar(0.34 + (1 - controls.furrowStrength) * 0.22);
    return dark.lerp(base, patch * 0.22 + furrow * (1 - controls.furrowStrength) * 0.2);
  }
  const warmPatch = patch > 0.72 ? new THREE.Color('#a98f78') : light;
  return light.clone().lerp(warmPatch, 0.18 + patch * 0.34);
}

function colorWoodGeometries(geometries, recipe, controls) {
  const point = new THREE.Vector3();
  for (const geometry of geometries) {
    geometry.deleteAttribute('uv');
    const positions = geometry.getAttribute('position');
    const colors = new Float32Array(positions.count * 3);
    for (let index = 0; index < positions.count; index += 1) {
      point.fromBufferAttribute(positions, index);
      const color = barkColor(recipe, controls, point);
      colors[index * 3] = color.r;
      colors[index * 3 + 1] = color.g;
      colors[index * 3 + 2] = color.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
}

function addLeaf(positions, colors, uvs, indices, center, longAxis, widthAxis, length, width, color) {
  const baseIndex = positions.length / 3;
  const points = [
    center.clone().addScaledVector(longAxis, length * -0.52),
    center.clone().addScaledVector(widthAxis, width * 0.5).addScaledVector(longAxis, -length * 0.04),
    center.clone().addScaledVector(longAxis, length * 0.48),
    center.clone().addScaledVector(widthAxis, width * -0.5).addScaledVector(longAxis, -length * 0.04),
  ];
  for (const point of points) {
    positions.push(point.x, point.y, point.z);
    colors.push(color.r, color.g, color.b);
  }
  indices.push(baseIndex, baseIndex + 1, baseIndex + 3, baseIndex + 1, baseIndex + 2, baseIndex + 3);
  uvs.push(0.5, 1, 1, 0.5, 0.5, 0, 0, 0.5);
}

function addFoliageTwig(positions, colors, uvs, indices, start, end, width, color) {
  const direction = new THREE.Vector3().subVectors(end, start).normalize();
  let side = new THREE.Vector3().crossVectors(direction, UP).normalize();
  if (side.lengthSq() < 0.01) side = new THREE.Vector3(1, 0, 0);
  const baseIndex = positions.length / 3;
  const points = [
    start.clone().addScaledVector(side, width),
    start.clone().addScaledVector(side, -width),
    end.clone().addScaledVector(side, -width * 0.35),
    end.clone().addScaledVector(side, width * 0.35),
  ];
  for (const point of points) {
    positions.push(point.x, point.y, point.z);
    colors.push(color.r, color.g, color.b);
  }
  indices.push(baseIndex, baseIndex + 1, baseIndex + 2, baseIndex, baseIndex + 2, baseIndex + 3);
  uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
}

function buildLeafGeometry(recipe, controls, sprays) {
  const positions = [];
  const colors = [];
  const uvs = [];
  const indices = [];
  const leafControls = resolveEzTreeLeafControls(recipe, {
    count: 24,
    start: 0.12,
    size: 0.42,
    sizeVariance: 0.22,
    angle: 0,
  });
  const leavesPerSpray = leafControls.countIsExplicit ? leafControls.count : 24;
  const dark = new THREE.Color(recipe.leaves?.tint ?? recipe.materials.foliage).multiplyScalar(0.62);
  const tip = new THREE.Color(recipe.materials.foliageTip ?? recipe.leaves?.tint).multiplyScalar(0.78);
  for (const spray of sprays) {
    const random = randomFor(recipe, `${spray.eventId}/leaves`);
    const twigColor = dark.clone().lerp(tip, 0.18);
    const carrierTangent = spray.curve.getTangent(0.62).normalize();
    const twigCount = 4;
    const twigs = [];
    for (let twigIndex = 0; twigIndex < twigCount; twigIndex += 1) {
      const twigRandom = randomFor(recipe, `${spray.eventId}/foliage-twig-${twigIndex}`);
      const start = spray.curve.getPoint(0.28 + twigIndex * 0.17);
      const around = twigIndex / twigCount * Math.PI * 2 + twigRandom() * 0.42;
      const radial = new THREE.Vector3(
        Math.cos(around),
        (twigRandom() - 0.52) * 0.9 - controls.sprayDroop * 0.18,
        Math.sin(around),
      ).normalize();
      const direction = carrierTangent.clone().multiplyScalar(0.46).addScaledVector(radial, 0.86).normalize();
      const length = (0.28 + controls.packetSpreadM * 0.38) * (0.82 + twigRandom() * 0.32);
      const end = start.clone().addScaledVector(direction, length);
      addFoliageTwig(positions, colors, uvs, indices, start, end, 0.009, twigColor);
      twigs.push({ start, end, direction });
    }
    for (let index = 0; index < leavesPerSpray; index += 1) {
      const twig = twigs[index % twigCount];
      const t = leafControls.start + random() * (1 - leafControls.start);
      const attachment = twig.start.clone().lerp(twig.end, t);
      const tangent = twig.direction;
      const hang = controls.sprayDroop * (0.36 + random() * 0.46);
      let longAxis = tangent.clone().multiplyScalar(1 - hang)
        .add(new THREE.Vector3((random() - 0.5) * 0.36, -hang, (random() - 0.5) * 0.36))
        .normalize();
      const faceCrown = random() < 0.3;
      if (faceCrown) longAxis = new THREE.Vector3(tangent.x, (random() - 0.5) * 0.14, tangent.z).normalize();
      const guide = faceCrown ? UP : new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
      let widthAxis = new THREE.Vector3().crossVectors(longAxis, guide).normalize();
      if (widthAxis.lengthSq() < 0.01) widthAxis = new THREE.Vector3(1, 0, 0);
      if (leafControls.angleIsExplicit) widthAxis.applyAxisAngle(longAxis, leafControls.angleRadians);
      const length = variedLeafSize(0.42, leafControls, random);
      const width = length * (0.25 + random() * 0.12);
      const color = dark.clone().lerp(tip, 0.1 + random() * 0.38);
      const center = attachment.clone().addScaledVector(longAxis, length * 0.52);
      addLeaf(positions, colors, uvs, indices, center, longAxis, widthAxis, length, width, color);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  if (recipe.leaves?.roundedNormals !== true) geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function disposeSources(geometries) {
  geometries.forEach((geometry) => geometry.dispose());
}

export function buildEucalyptTree(recipe) {
  if (!['eucalypt-adaptive', 'eucalypt-sympodial', 'eucalypt-irregular-ascending'].includes(recipe.architecture)) {
    throw new Error('buildEucalyptTree requires an eucalypt-adaptive recipe');
  }
  const controls = controlsFor(recipe);
  const wood = [];
  const sprays = [];
  const foliageAnchors = [];
  const primaryEvents = [];
  const context = {
    recipe,
    controls,
    wood,
    sprays,
    foliageAnchors,
    primaryEvents,
    maxOrder: clamp(Math.round(recipe.branches.hierarchyDepth ?? recipe.branches.branchOrders ?? 3), 2, 4),
  };

  const trunk = addTrunkSystem(context);
  addLowerLimbs(context, trunk);
  addPrimaryScaffolds(context, trunk);
  for (let index = 0; index < trunk.leaderCurves.length; index += 1) {
    const leader = trunk.leaderCurves[index];
    retainAlongCurve(
      context,
      leader,
      `eucalypt/leader-${index}`,
      1,
      occupiedStops(recipe, 'leader'),
    );
  }

  colorWoodGeometries(wood, recipe, controls);
  const woodGeometry = mergeGeometries(wood, false);
  const foliageGeometry = buildLeafGeometry(recipe, controls, sprays);
  disposeSources(wood);
  applyRoundedFoliageNormals(foliageGeometry, recipe);
  if (!woodGeometry || !foliageGeometry) throw new Error('Unable to build adaptive Eucalyptus geometry');

  const barkMaterial = createTreeBarkMaterial({
    ...recipe,
    bark: { ...recipe.bark, textured: false },
  }, {
    vertexColors: true,
    roughness: 0.78 + controls.furrowStrength * 0.18,
  });
  const foliageMaterial = createTreeFoliageMaterial(recipe, {
    vertexColors: true,
    roughness: 0.86,
    useAlphaTexture: false,
  });
  const group = new THREE.Group();
  group.name = recipe.id;
  const barkMesh = new THREE.Mesh(woodGeometry, barkMaterial);
  barkMesh.name = `${recipe.id}-eucalypt-wood`;
  barkMesh.castShadow = true;
  barkMesh.receiveShadow = true;
  const foliageMesh = new THREE.Mesh(foliageGeometry, foliageMaterial);
  foliageMesh.name = `${recipe.id}-branch-supported-lanceolate-foliage`;
  foliageMesh.castShadow = false;
  foliageMesh.receiveShadow = true;
  group.add(barkMesh, foliageMesh);

  const retainedPrimaries = primaryEvents.filter((event) => event.type === 'primary' && event.retained).length;
  const activeControls = [
    'heightM',
    'trunk.baseRadiusM', 'trunk.tipRadiusRatio', 'trunk.lean', 'trunk.curve', 'trunk.clearRatio',
    'trunk.leaderPersistence', 'trunk.codominantLeaders',
    'branches.primaryPerTrunk', 'branches.lowerPerTrunk', 'branches.branchRetention',
    'branches.attachmentScatterM', 'branches.reach', 'branches.rise', 'branches.droop',
    'branches.weightSag', 'branches.forkSpread', 'branches.continuationBias',
    'branches.tipRecovery', 'branches.torsion', 'branches.hierarchyDepth', 'branches.branchOrders',
    'crown.widthM', 'crown.depthM', 'crown.heightM', 'crown.offsetXM',
    'crown.shoulderPersistence', 'crown.asymmetry', 'crown.clusterScaleM', 'crown.coverageScale',
    'foliage.sprayDroop',
    'bark.tint', 'bark.flatShading', 'bark.roughBarkHeight', 'bark.furrowStrength',
    'leaves.billboard', 'leaves.tint', 'leaves.angle', 'leaves.count',
    'leaves.start', 'leaves.size', 'leaves.sizeVariance', 'leaves.roundedNormals',
    'materials.foliageTip',
  ];
  const structureStats = {
    groundStemCount: 1,
    firstForkHeightM: Number(trunk.forkHeight.toFixed(2)),
    firstForkHeightRatio: Number((trunk.forkHeight / recipe.heightM).toFixed(3)),
    authoredCrownBaseM: Number((recipe.heightM - recipe.crown.heightM).toFixed(2)),
    leaderPersistence: controls.leaderPersistence,
    codominantLeaderCount: controls.codominantLeaders,
    potentialPrimaryScaffolds: clamp(Math.round(recipe.branches.primaryPerTrunk), 4, 14),
    retainedPrimaryScaffolds: retainedPrimaries,
    lowerSurvivingLimbs: primaryEvents.filter((event) => event.type === 'lower-survivor').length,
  };
  const foliageStats = {
    mode: 'branch-supported-terminal-and-outer-path-allocation',
    supportSemantics: 'every leaf base is attached to a generated terminal or retained outer carrier path',
    coverageScale: coverageFor(recipe),
    retainedTerminalPaths: sprays.length,
    sprayCount: sprays.length,
  };

  group.userData = {
    treeArchitecture: recipe,
    builder: 'eucalypt-adaptive-family-v2',
    family: 'eucalypt',
    eucalyptFamily: 'eucalypt',
    activeControls,
    structureStats,
    primaryEvents,
    foliageCoverage: foliageStats,
  };
  group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group);
  const size = bounds.getSize(new THREE.Vector3());
  structureStats.generatedHeightM = Number(size.y.toFixed(3));
  structureStats.generatedWidthM = Number(size.x.toFixed(3));
  structureStats.generatedDepthM = Number(size.z.toFixed(3));
  structureStats.generatedWidthToHeight = Number((size.x / size.y).toFixed(3));
  structureStats.generatedDepthToHeight = Number((size.z / size.y).toFixed(3));

  const triangleCount = (geometry) => (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3;
  return {
    group,
    recipe,
    triangles: Math.round(triangleCount(woodGeometry) + triangleCount(foliageGeometry)),
    drawCalls: 2,
    trunkTops: [new THREE.Vector3((bounds.min.x + bounds.max.x) * 0.5, bounds.max.y, (bounds.min.z + bounds.max.z) * 0.5)],
    foliageAnchors,
    primaryEvents,
    activeControls,
    structureStats,
    foliageStats,
  };
}
