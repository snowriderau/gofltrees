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

function windStrength(recipe) {
  return THREE.MathUtils.clamp(recipe.environment?.windStrength ?? recipe.branches.outwardBias ?? 0.72, 0, 1);
}

function coverage(recipe) {
  return THREE.MathUtils.clamp(recipe.crown.coverageScale ?? recipe.foliage?.coverageScale ?? 1, 0.35, 2.5);
}

function leewardVector(recipe) {
  const authored = recipe.environment?.leewardAxis ?? [1, 0, 0];
  const vector = new THREE.Vector3(authored[0] ?? 1, 0, authored[2] ?? 0);
  return vector.lengthSq() < 0.001 ? new THREE.Vector3(1, 0, 0) : vector.normalize();
}

function clampToCrownFootprint(recipe, point) {
  const wind = leewardVector(recipe);
  const cross = new THREE.Vector3(-wind.z, 0, wind.x);
  const y = point.y;
  const center = recipe.crown.offsetXM ?? 0;
  const along = THREE.MathUtils.clamp(
    point.dot(wind),
    center - recipe.crown.widthM * 0.5,
    center + recipe.crown.widthM * 0.5,
  );
  const across = THREE.MathUtils.clamp(point.dot(cross), -recipe.crown.depthM * 0.51, recipe.crown.depthM * 0.51);
  point.copy(wind).multiplyScalar(along).addScaledVector(cross, across).setY(y);
  return point;
}

function cylinderBetween(start, end, radiusStart, radiusEnd, radialSegments = 7) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = Math.max(direction.length(), 0.001);
  const geometry = new THREE.CylinderGeometry(
    Math.max(0.006, radiusEnd), Math.max(0.008, radiusStart), length, radialSegments, 1, false,
  );
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, direction.clone().normalize()));
  const midpoint = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  geometry.translate(midpoint.x, midpoint.y, midpoint.z);
  return geometry;
}

function loadedCurve(start, end, options = {}) {
  const delta = new THREE.Vector3().subVectors(end, start);
  const horizontal = new THREE.Vector3(delta.x, 0, delta.z);
  const span = Math.max(horizontal.length(), 0.5);
  const perpendicular = horizontal.lengthSq() > 0.001
    ? new THREE.Vector3(-horizontal.z, 0, horizontal.x).normalize()
    : new THREE.Vector3(0, 0, 1);
  const controlA = start.clone()
    .addScaledVector(delta, 0.25)
    .addScaledVector(UP, span * (options.lift ?? 0.1))
    .addScaledVector(perpendicular, span * (options.torsion ?? 0));
  const controlB = end.clone()
    .addScaledVector(delta, -0.23)
    .addScaledVector(UP, -span * ((options.sag ?? 0.18) * 0.72 + (options.recovery ?? 0.14) * 0.38))
    .addScaledVector(perpendicular, -span * (options.torsion ?? 0) * 0.38);
  return new THREE.CubicBezierCurve3(start, controlA, controlB, end);
}

function addCurveWood(wood, curve, radiusStart, radiusEnd, segments, collar = true) {
  if (collar && radiusStart > 0.07) {
    const point = curve.getPoint(0);
    const collarGeometry = new THREE.SphereGeometry(radiusStart * 1.05, 7, 5);
    collarGeometry.scale(1.08, 0.78, 1.08);
    collarGeometry.translate(point.x, point.y, point.z);
    wood.push(collarGeometry);
  }
  let previous = curve.getPoint(0);
  for (let index = 1; index <= segments; index += 1) {
    const t0 = (index - 1) / segments;
    const t1 = index / segments;
    const next = curve.getPoint(t1);
    wood.push(cylinderBetween(
      previous,
      next,
      THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t0, 0.86)),
      THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t1, 0.86)),
      radiusStart > 0.16 ? 9 : 7,
    ));
    previous = next;
  }
  return { end: curve.getPoint(1), tangent: curve.getTangent(1).normalize() };
}

function buildTrunk(recipe, wood) {
  const random = randomFor(recipe, 'cypress/trunk');
  const wind = leewardVector(recipe);
  const strength = windStrength(recipe);
  const base = new THREE.Vector3(0, 0.04, 0);
  const split = wind.clone().multiplyScalar(recipe.heightM * recipe.trunk.lean * (0.22 + strength * 0.3));
  split.y = recipe.heightM * (recipe.trunk.clearRatio * 0.72 + random() * 0.045);
  const lowerControl = wind.clone().multiplyScalar(-recipe.trunk.curve * 0.48);
  lowerControl.y = split.y * 0.42;
  lowerControl.z += (random() - 0.5) * recipe.trunk.curve * 0.7;
  const curve = new THREE.QuadraticBezierCurve3(base, lowerControl, split);
  const segments = 8;
  let previous = base;
  for (let index = 1; index <= segments; index += 1) {
    const t0 = (index - 1) / segments;
    const t1 = index / segments;
    const next = curve.getPoint(t1);
    wood.push(cylinderBetween(
      previous,
      next,
      recipe.trunk.baseRadiusM * THREE.MathUtils.lerp(1.14, 0.68, t0),
      recipe.trunk.baseRadiusM * THREE.MathUtils.lerp(1.14, 0.68, t1),
      10,
    ));
    previous = next;
  }
  const flareHeight = recipe.trunk.baseRadiusM * 1.65;
  const flare = new THREE.CylinderGeometry(
    recipe.trunk.baseRadiusM * 1.08,
    recipe.trunk.baseRadiusM * 1.42,
    flareHeight,
    10,
    2,
    false,
  );
  flare.translate(0, flareHeight * 0.5, 0);
  wood.push(flare);
  return { curve, split };
}

function buildLeaders(context, trunk) {
  const { recipe, wood } = context;
  const wind = leewardVector(recipe);
  const cross = new THREE.Vector3(-wind.z, 0, wind.x);
  const strength = windStrength(recipe);
  const targets = [
    [0.22, 0.7, 0.02],
    [0.35, 0.64, 0.25],
    [0.3, 0.58, -0.3],
  ];
  const count = THREE.MathUtils.clamp(Math.round(recipe.leaders?.count ?? 3), 2, 4);
  const leaders = [];
  for (let index = 0; index < count; index += 1) {
    const random = randomFor(recipe, `cypress/leader-${index}`);
    const target = targets[index % targets.length];
    const start = trunk.curve.getPoint(0.88 + index * 0.035);
    const end = wind.clone().multiplyScalar(recipe.crown.widthM * target[0] * (0.58 + strength * 0.55))
      .addScaledVector(cross, recipe.crown.depthM * target[2]);
    end.y = recipe.heightM * (target[1] + (random() - 0.5) * 0.025);
    const curve = loadedCurve(start, end, {
      lift: 0.24,
      sag: 0.04 + strength * 0.04,
      recovery: 0.26,
      torsion: (random() - 0.5) * recipe.branches.torsion,
    });
    const radiusStart = recipe.trunk.baseRadiusM * (0.6 - index * 0.07);
    const radiusEnd = recipe.trunk.baseRadiusM * (0.23 - index * 0.02);
    const result = addCurveWood(wood, curve, radiusStart, radiusEnd, 8);
    leaders.push({ curve, result, radius: radiusEnd, index });
  }
  return leaders;
}

function retainSpraySite(recipe, id, baseChance) {
  const random = randomFor(recipe, `${id}/retention`);
  return random() < Math.min(1, baseChance * (0.58 + coverage(recipe) * 0.42));
}

function addSupportedPad(context, parentCurve, id, options = {}) {
  const { recipe, wood, sprayPaths, foliageAnchors } = context;
  const wind = leewardVector(recipe);
  const cross = new THREE.Vector3(-wind.z, 0, wind.x);
  const strength = windStrength(recipe);
  const padCoverage = coverage(recipe);
  const baseLanes = options.lanes ?? 4;
  const laneCount = THREE.MathUtils.clamp(
    Math.round(baseLanes * (0.68 + padCoverage * 0.32)),
    2,
    8,
  );
  const startRatio = options.startRatio ?? 0.48;
  const endRatio = options.endRatio ?? 0.9;
  const length = options.length ?? 2.4;
  const padLift = options.lift ?? 0.22;
  const depthScale = options.depthScale ?? 1;
  const continuation = THREE.MathUtils.clamp(recipe.branches.continuationBias ?? 0.68, 0.5, 0.84);

  for (let index = 0; index < laneCount; index += 1) {
    const eventId = `${id}/supported-lane-${index}`;
    if (!retainSpraySite(recipe, eventId, 0.97)) continue;
    const random = randomFor(recipe, eventId);
    const lane = laneCount === 1 ? 0 : index / (laneCount - 1) * 2 - 1;
    const t = THREE.MathUtils.lerp(startRatio, endRatio, index / Math.max(1, laneCount - 1));
    const start = parentCurve.getPoint(THREE.MathUtils.clamp(t + (random() - 0.5) * 0.045, 0.08, 0.96));
    const parentTangent = parentCurve.getTangent(t).normalize();
    const laneLength = length * (0.82 + random() * 0.28) * (1 - Math.abs(lane) * 0.08);
    const dome = (1 - Math.abs(lane)) * padLift;
    const direction = parentTangent.clone().multiplyScalar(0.22 + continuation * 0.18)
      .addScaledVector(wind, 0.58 + strength * 0.42)
      .addScaledVector(cross, lane * recipe.branches.forkSpread * depthScale + (random() - 0.5) * 0.16)
      .addScaledVector(UP, dome - 0.08 + (random() - 0.5) * 0.18)
      .normalize();
    const end = start.clone().addScaledVector(direction, laneLength);
    end.y = THREE.MathUtils.clamp(
      end.y + dome * laneLength * 0.55,
      recipe.heightM * 0.36,
      recipe.heightM * 0.96,
    );
    clampToCrownFootprint(recipe, end);
    const curve = loadedCurve(start, end, {
      lift: 0.08 + dome * 0.18,
      sag: recipe.branches.weightSag * (0.45 + Math.abs(lane) * 0.26)
        + recipe.branches.droop * 0.32,
      recovery: (recipe.branches.terminalRecovery ?? 0.18) * (0.82 + random() * 0.28),
      torsion: lane * recipe.branches.torsion * 0.2,
    });
    addCurveWood(wood, curve, 0.036, 0.008, 4, false);
    sprayPaths.push({ curve, id: eventId });
    foliageAnchors.push({ point: curve.getPoint(0.66), tangent: curve.getTangent(0.66), subtreeId: id, strength: 1 });

    for (let twigIndex = 0; twigIndex < 5; twigIndex += 1) {
      const twigId = `${eventId}/pad-twig-${twigIndex}`;
      if (!retainSpraySite(recipe, twigId, 0.94)) continue;
      const twigRandom = randomFor(recipe, twigId);
      const twigT = 0.12 + twigIndex * 0.17 + twigRandom() * 0.06;
      const twigStart = curve.getPoint(twigT);
      const twigTangent = curve.getTangent(twigT).normalize();
      const twigSide = (index + twigIndex) % 2 ? 1 : -1;
      const twigDirection = twigTangent.multiplyScalar(0.25)
        .addScaledVector(wind, 0.06 + strength * 0.08)
        .addScaledVector(cross, twigSide * (0.42 + twigRandom() * 0.28) * depthScale)
        .addScaledVector(UP, [-0.76, -0.34, 0.04, 0.44, 0.86][twigIndex] + (twigRandom() - 0.5) * 0.16)
        .normalize();
      const twigEnd = twigStart.clone().addScaledVector(
        twigDirection,
        laneLength * (0.54 + twigRandom() * 0.16),
      );
      clampToCrownFootprint(recipe, twigEnd);
      const twigCurve = loadedCurve(twigStart, twigEnd, {
        lift: twigIndex === 0 ? 0.08 : 0.03,
        sag: recipe.branches.weightSag * (twigIndex === 0 ? 0.32 : 0.5),
        recovery: recipe.branches.terminalRecovery ?? 0.18,
        torsion: twigSide * recipe.branches.torsion * 0.18,
      });
      addCurveWood(wood, twigCurve, 0.02, 0.005, 3, false);
      sprayPaths.push({ curve: twigCurve, id: twigId });
      foliageAnchors.push({
        point: twigCurve.getPoint(0.68),
        tangent: twigCurve.getTangent(0.68),
        subtreeId: id,
        strength: 0.82,
      });
    }

    // Every second rail forks in depth. This thickens a pad from side and top
    // without placing any disconnected foliage inside a volume.
    if (index % 2 === 0 && retainSpraySite(recipe, `${eventId}/depth-fork`, 0.9)) {
      const forkRandom = randomFor(recipe, `${eventId}/depth-fork`);
      const forkStart = curve.getPoint(0.38 + forkRandom() * 0.16);
      const forkTangent = curve.getTangent(0.48).normalize();
      const forkDirection = forkTangent.multiplyScalar(0.5)
        .addScaledVector(wind, 0.42)
        .addScaledVector(cross, (lane >= 0 ? -1 : 1) * (0.44 + forkRandom() * 0.28) * depthScale)
        .addScaledVector(UP, (forkRandom() - 0.46) * 0.22)
        .normalize();
      const forkEnd = forkStart.clone().addScaledVector(forkDirection, laneLength * (0.62 + forkRandom() * 0.14));
      clampToCrownFootprint(recipe, forkEnd);
      const forkCurve = loadedCurve(forkStart, forkEnd, {
        lift: 0.05,
        sag: recipe.branches.weightSag * 0.42,
        recovery: recipe.branches.terminalRecovery ?? 0.18,
        torsion: (forkRandom() - 0.5) * recipe.branches.torsion,
      });
      addCurveWood(wood, forkCurve, 0.022, 0.006, 3, false);
      sprayPaths.push({ curve: forkCurve, id: `${eventId}/depth-fork` });
      foliageAnchors.push({
        point: forkCurve.getPoint(0.7),
        tangent: forkCurve.getTangent(0.7),
        subtreeId: id,
        strength: 0.86,
      });
    }
  }
}

function buildLeaderCaps(context, leaders) {
  const { recipe, wood } = context;
  const wind = leewardVector(recipe);
  const cross = new THREE.Vector3(-wind.z, 0, wind.x);
  const strength = windStrength(recipe);
  for (const leader of leaders) {
    const id = `cypress/leader-${leader.index}/crown-cap`;
    const random = randomFor(recipe, id);
    const start = leader.result.end;
    const capLength = recipe.crown.widthM * (0.12 + leader.index * 0.018 + random() * 0.018);
    const direction = leader.result.tangent.clone().multiplyScalar(0.25)
      .addScaledVector(wind, 0.44 + strength * 0.42)
      .addScaledVector(cross, (leader.index - 1) * 0.25 + (random() - 0.5) * 0.16)
      .addScaledVector(UP, 0.52 - leader.index * 0.09)
      .normalize();
    const end = start.clone().addScaledVector(direction, capLength);
    end.y = recipe.heightM * (0.84 + random() * 0.045);
    clampToCrownFootprint(recipe, end);
    const curve = loadedCurve(start, end, {
      lift: 0.18,
      sag: recipe.branches.weightSag * 0.32,
      recovery: (recipe.branches.terminalRecovery ?? 0.18) * 1.08,
      torsion: (random() - 0.5) * recipe.branches.torsion,
    });
    addCurveWood(wood, curve, leader.radius, leader.radius * 0.34, 6);
    addSupportedPad(context, curve, `${id}/pad`, {
      startRatio: 0.34,
      endRatio: 0.94,
      lanes: 6,
      length: recipe.crown.widthM * (0.16 + random() * 0.025),
      lift: 0.58 - leader.index * 0.06,
      depthScale: 1.08,
    });
  }
}

function buildPrimaryScaffolds(context, leaders) {
  const { recipe, wood } = context;
  const wind = leewardVector(recipe);
  const cross = new THREE.Vector3(-wind.z, 0, wind.x);
  const strength = windStrength(recipe);
  const bands = recipe.branches.attachmentBands ?? [0.28, 0.42, 0.57, 0.7, 0.82];
  const count = THREE.MathUtils.clamp(Math.round(recipe.branches.primaryPerTrunk ?? 12), 8, 16);
  const majorCount = THREE.MathUtils.clamp(Math.round(count * 0.42), 4, 7);
  const shelfParents = [];
  for (let index = 0; index < majorCount; index += 1) {
    const id = `cypress/primary-${index}`;
    const random = randomFor(recipe, id);
    const leader = leaders[index % leaders.length];
    const band = bands[index % bands.length];
    const t = THREE.MathUtils.clamp(0.34 + band * 0.68 + (random() - 0.5) * 0.06, 0.46, 0.9);
    const start = leader.curve.getPoint(t);
    const windward = index === 1 || index === Math.max(2, majorCount - 2);
    const crossSign = index % 2 ? 1 : -1;
    const reach = recipe.crown.widthM * recipe.branches.reach
      * (windward ? 0.2 + (1 - strength) * 0.1 : 0.22 + strength * 0.16)
      * (0.84 + random() * 0.24);
    const direction = new THREE.Vector3()
      .addScaledVector(wind, windward ? -1 : 1)
      .addScaledVector(cross, crossSign * (0.12 + random() * 0.38))
      .addScaledVector(UP, recipe.branches.rise + 0.06 + band * 0.16 + (random() - 0.5) * 0.14)
      .normalize();
    const end = start.clone().addScaledVector(direction, reach);
    end.addScaledVector(wind, strength * reach * (windward ? 0.02 : 0.1));
    const roof = recipe.heightM * (0.68 + (index % 3) * 0.055 + (random() - 0.5) * 0.035);
    end.y = THREE.MathUtils.clamp(end.y, recipe.heightM * 0.3, roof);
    clampToCrownFootprint(recipe, end);
    const radius = leader.radius * (0.72 - t * 0.18) * (0.88 + random() * 0.18);
    const curve = loadedCurve(start, end, {
      lift: 0.13 + (1 - band) * 0.08,
      sag: recipe.branches.weightSag * (0.9 + random() * 0.42) + recipe.branches.droop * 0.68,
      recovery: (recipe.branches.terminalRecovery ?? 0.18) * (0.88 + random() * 0.34),
      torsion: (random() - 0.5) * recipe.branches.torsion,
    });
    addCurveWood(wood, curve, radius * 1.08, radius * 0.32, 7);
    shelfParents.push({ curve, radius, reach, windward });
    addSupportedPad(context, curve, `${id}/pad`, {
      startRatio: windward ? 0.38 : 0.48,
      endRatio: 0.94,
      lanes: windward ? 4 : 6,
      length: reach * (windward ? 0.46 : 0.44),
      lift: windward ? 0.34 : 0.52,
      depthScale: windward ? 0.72 : 1.08,
    });
  }

  const subordinateCount = count - majorCount;
  for (let index = 0; index < subordinateCount; index += 1) {
    const id = `cypress/subordinate-${index}`;
    const random = randomFor(recipe, id);
    const parent = shelfParents[index % shelfParents.length];
    const attachT = 0.24 + random() * 0.44;
    const start = parent.curve.getPoint(attachT);
    const parentTangent = parent.curve.getTangent(attachT).normalize();
    const side = index % 2 ? 1 : -1;
    const length = parent.reach * (0.24 + random() * 0.12);
    const direction = parentTangent.multiplyScalar(0.42)
      .addScaledVector(wind, parent.windward ? -0.18 : 0.48)
      .addScaledVector(cross, side * (0.34 + random() * 0.34))
      .addScaledVector(UP, (random() - 0.48) * 0.2)
      .normalize();
    const end = start.clone().addScaledVector(direction, length);
    clampToCrownFootprint(recipe, end);
    const curve = loadedCurve(start, end, {
      lift: 0.08,
      sag: recipe.branches.weightSag * (0.62 + random() * 0.24) + recipe.branches.droop * 0.42,
      recovery: (recipe.branches.terminalRecovery ?? 0.18) * (0.82 + random() * 0.3),
      torsion: (random() - 0.5) * recipe.branches.torsion,
    });
    addCurveWood(wood, curve, parent.radius * 0.42, 0.012, 5, false);
    addSupportedPad(context, curve, `${id}/pad`, {
      startRatio: 0.34,
      endRatio: 0.92,
      lanes: 4,
      length: length * (0.8 + random() * 0.14),
      lift: 0.38,
      depthScale: 0.94,
    });
  }
}

function barkColor(recipe, position) {
  const patch = (Math.sin(position.x * 3.17 + position.y * 1.29 + position.z * 2.73 + recipe.seed * 0.001)
    + Math.sin(position.x * 8.1 - position.y * 2.43 + position.z * 6.2) * 0.38 + 1.38) / 2.76;
  const low = new THREE.Color('#342d27');
  const face = new THREE.Color(recipe.materials.bark ?? '#625447');
  const plate = new THREE.Color('#78695a');
  if (patch < 0.2) return low;
  if (patch > 0.72) return plate;
  return face.clone().lerp(plate, patch * 0.28);
}

function colorWood(geometries, recipe) {
  const point = new THREE.Vector3();
  for (const geometry of geometries) {
    geometry.deleteAttribute('uv');
    const positions = geometry.getAttribute('position');
    const colors = new Float32Array(positions.count * 3);
    for (let index = 0; index < positions.count; index += 1) {
      point.fromBufferAttribute(positions, index);
      const color = barkColor(recipe, point);
      colors[index * 3] = color.r;
      colors[index * 3 + 1] = color.g;
      colors[index * 3 + 2] = color.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
}

function addScaleFrond(positions, colors, indices, center, tangent, widthAxis, length, width, baseColor, tipColor) {
  const baseIndex = positions.length / 3;
  const base = center.clone().addScaledVector(tangent, -length * 0.42);
  const mid = center.clone().addScaledVector(tangent, -length * 0.05);
  const outer = center.clone().addScaledVector(tangent, length * 0.28);
  const tip = center.clone().addScaledVector(tangent, length * 0.58);
  const points = [
    base,
    mid.clone().addScaledVector(widthAxis, width * 0.42),
    mid.clone().addScaledVector(widthAxis, -width * 0.42),
    outer.clone().addScaledVector(widthAxis, width * 0.5),
    outer.clone().addScaledVector(widthAxis, -width * 0.5),
    tip,
  ];
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];
    const color = index >= 3 ? tipColor : baseColor;
    positions.push(point.x, point.y, point.z);
    colors.push(color.r, color.g, color.b);
  }
  indices.push(
    baseIndex, baseIndex + 1, baseIndex + 2,
    baseIndex + 1, baseIndex + 3, baseIndex + 4,
    baseIndex + 1, baseIndex + 4, baseIndex + 2,
    baseIndex + 3, baseIndex + 5, baseIndex + 4,
  );
}

function buildFoliageGeometry(recipe, sprayPaths) {
  const positions = [];
  const colors = [];
  const indices = [];
  const leafControls = resolveEzTreeLeafControls(recipe, {
    count: 48,
    start: 0.08,
    size: 0.35,
    sizeVariance: 0,
    angle: 0,
  });
  const body = new THREE.Color(recipe.materials.foliage ?? '#24483a').multiplyScalar(0.72);
  const shadow = new THREE.Color('#17352d');
  const lit = new THREE.Color(recipe.materials.foliageTip ?? '#3b6049').multiplyScalar(0.78);
  for (const spray of sprayPaths) {
    const random = randomFor(recipe, `${spray.id}/fronds`);
    const frondCount = leafControls.countIsExplicit ? leafControls.count : 48;
    for (let index = 0; index < frondCount; index += 1) {
      const t = leafControls.start + (index / Math.max(1, frondCount - 1)) * (0.94 - leafControls.start) + (random() - 0.5) * 0.05;
      const center = spray.curve.getPoint(THREE.MathUtils.clamp(t, 0.04, 0.98));
      const tangent = spray.curve.getTangent(THREE.MathUtils.clamp(t, 0.04, 0.98)).normalize();
      const horizontal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
      const planeMode = index % 3;
      let widthAxis;
      if (planeMode === 0) widthAxis = horizontal;
      else if (planeMode === 1) widthAxis = new THREE.Vector3().crossVectors(tangent, horizontal).normalize();
      else widthAxis = horizontal.clone().lerp(UP, 0.42).normalize();
      if (leafControls.angleIsExplicit) widthAxis.applyAxisAngle(tangent, leafControls.angleRadians);
      const spreadAxis = new THREE.Vector3().crossVectors(tangent, widthAxis).normalize();
      center
        .addScaledVector(widthAxis, (random() - 0.5) * 0.42)
        .addScaledVector(spreadAxis, (random() - 0.5) * 0.38);
      const length = variedLeafSize(0.26 + random() * 0.18, leafControls, random);
      const width = length * (0.28 + random() * 0.14);
      const baseColor = shadow.clone().lerp(body, 0.42 + random() * 0.46);
      const tipColor = body.clone().lerp(lit, 0.16 + random() * 0.38);
      addScaleFrond(positions, colors, indices, center, tangent, widthAxis, length, width, baseColor, tipColor);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function buildCypressTree(recipe) {
  const wood = [];
  const sprayPaths = [];
  const foliageAnchors = [];
  const trunkTops = [];
  const context = {
    recipe,
    wood,
    sprayPaths,
    foliageAnchors,
  };
  const trunk = buildTrunk(recipe, wood);
  const leaders = buildLeaders(context, trunk);
  buildLeaderCaps(context, leaders);
  buildPrimaryScaffolds(context, leaders);

  colorWood(wood, recipe);
  const woodGeometry = mergeGeometries(wood, false);
  const foliageGeometry = buildFoliageGeometry(recipe, sprayPaths);
  applyRoundedFoliageNormals(foliageGeometry, recipe);
  if (!woodGeometry) {
    throw new Error('Unable to build Monterey Cypress geometry');
  }
  const barkMaterial = createTreeBarkMaterial(recipe, {
    vertexColors: true,
    roughness: 0.94,
  });
  const foliageMaterial = createTreeFoliageMaterial(recipe, {
    vertexColors: true,
    roughness: 0.9,
    useAlphaTexture: false,
  });
  const group = new THREE.Group();
  group.name = recipe.id;
  const bark = new THREE.Mesh(woodGeometry, barkMaterial);
  bark.name = `${recipe.id}-cypress-wood`;
  bark.castShadow = true;
  bark.receiveShadow = true;
  const foliage = new THREE.Mesh(foliageGeometry, foliageMaterial);
  foliage.name = `${recipe.id}-branch-bound-scale-sprays`;
  foliage.castShadow = false;
  foliage.receiveShadow = true;
  group.add(bark, foliage);
  const activeControls = [
    'heightM', 'environment.windStrength', 'trunk.baseRadiusM', 'trunk.lean',
    'trunk.curve', 'trunk.clearRatio', 'leaders.count', 'branches.primaryPerTrunk',
    'branches.reach', 'branches.rise', 'branches.droop', 'branches.weightSag',
    'branches.forkSpread', 'branches.continuationBias', 'branches.torsion',
    'branches.terminalRecovery', 'crown.widthM', 'crown.depthM',
    'crown.offsetXM', 'crown.coverageScale',
    ...ezTreeTextureControlPaths(recipe),
  ];
  const foliageStats = {
    mode: 'branch-supported-pad-retention',
    coverageScale: coverage(recipe),
    supportSemantics: 'every spray is carried by a generated twig rail',
    retainedTerminalPaths: sprayPaths.length,
    sprayCount: sprayPaths.length,
  };
  group.userData = {
    treeArchitecture: recipe,
    family: 'monterey-cypress',
    activeControls,
    foliageCoverage: foliageStats,
  };

  const box = new THREE.Box3().setFromObject(group);
  trunkTops.push(new THREE.Vector3((box.min.x + box.max.x) * 0.5, box.max.y, (box.min.z + box.max.z) * 0.5));
  const triangles = [woodGeometry, foliageGeometry].reduce((total, geometry) => {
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
    activeControls,
    foliageStats,
  };
}
