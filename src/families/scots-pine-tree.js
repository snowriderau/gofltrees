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

export function supportsScotsPineRecipe(recipe) {
  return recipe?.species === 'pinus-sylvestris'
    || recipe?.architecture === 'scots-pine-decayed-whorls';
}

function cylinderBetween(start, end, radiusStart, radiusEnd, radialSegments = 7) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = Math.max(0.001, direction.length());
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

function curve(points) {
  return new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5);
}

function addWoodPath(parts, path, radiusStart, radiusEnd, segments, order, dead = false) {
  let previous = path.getPoint(0);
  for (let segment = 1; segment <= segments; segment += 1) {
    const t0 = (segment - 1) / segments;
    const t1 = segment / segments;
    const next = path.getPoint(t1);
    const part = cylinderBetween(
      previous,
      next,
      THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t0, 0.86)),
      THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t1, 0.86)),
      order === 0 ? 9 : 7,
    );
    parts.push({ geometry: part, order, dead });
    previous = next;
  }
}

function loadedScaffoldPath(start, angle, reach, rise, sag, recovery, torsion) {
  const forward = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
  const side = new THREE.Vector3(-forward.z, 0, forward.x);
  const p1 = start.clone().addScaledVector(forward, reach * 0.24)
    .add(new THREE.Vector3(0, reach * (0.035 + rise * 0.1), 0));
  const p2 = start.clone().addScaledVector(forward, reach * 0.62)
    .addScaledVector(side, reach * torsion * 0.55)
    .add(new THREE.Vector3(0, -reach * sag, 0));
  const p3 = start.clone().addScaledVector(forward, reach * 0.82)
    .addScaledVector(side, reach * torsion)
    .add(new THREE.Vector3(0, -reach * sag * 0.82, 0));
  const end = start.clone().addScaledVector(forward, reach)
    .addScaledVector(side, reach * torsion * 0.72)
    .add(new THREE.Vector3(0, reach * (-sag * 0.64 + recovery), 0));
  return curve([start.clone(), p1, p2, p3, end]);
}

function ascendingShootPath(start, direction, length, turn, lift) {
  const horizontal = new THREE.Vector3(direction.x, 0, direction.z);
  if (horizontal.lengthSq() < 0.001) horizontal.set(1, 0, 0);
  horizontal.normalize();
  const side = new THREE.Vector3(-horizontal.z, 0, horizontal.x);
  const end = start.clone()
    .addScaledVector(horizontal, length * 0.78)
    .addScaledVector(side, length * turn)
    .add(new THREE.Vector3(0, length * lift, 0));
  return curve([
    start.clone(),
    start.clone().lerp(end, 0.36).add(new THREE.Vector3(0, length * 0.06, 0)),
    start.clone().lerp(end, 0.72).addScaledVector(side, length * turn * 0.25),
    end,
  ]);
}

function addRootFlare(recipe, parts) {
  const random = seeded(subSeed(recipe.seed, 'scots-root-flare'));
  const radius = recipe.trunk.baseRadiusM;
  const flare = new THREE.SphereGeometry(radius * 1.25, 9, 6);
  flare.scale(1, 0.62, 1);
  flare.translate(0, radius * 0.38, 0);
  parts.push({ geometry: flare, order: 0, dead: false });
  for (let index = 0; index < 5; index += 1) {
    const angle = index * Math.PI * 2 / 5 + (random() - 0.5) * 0.4;
    const reach = radius * (1.35 + random() * 0.7);
    const start = new THREE.Vector3(Math.cos(angle) * radius * 0.34, radius * 0.2, Math.sin(angle) * radius * 0.34);
    const end = new THREE.Vector3(Math.cos(angle) * reach, 0.035, Math.sin(angle) * reach);
    addWoodPath(parts, curve([start, start.clone().lerp(end, 0.5), end]), radius * 0.13, radius * 0.025, 2, 0);
  }
}

function makeTrunkPaths(recipe, parts) {
  const random = seeded(subSeed(recipe.seed, 'scots-bole'));
  const height = recipe.heightM;
  const points = [new THREE.Vector3(0, 0, 0)];
  for (let index = 1; index <= 7; index += 1) {
    const ratio = index / 7 * 0.77;
    const bend = Math.sin(index * 1.71 + random() * 0.5) * recipe.trunk.curve * (0.3 + ratio);
    points.push(new THREE.Vector3(
      recipe.crown.offsetXM * ratio * 0.18 + bend + height * recipe.trunk.lean * ratio * 0.4,
      height * ratio,
      Math.cos(index * 1.43 + random() * 0.5) * recipe.trunk.curve * (0.28 + ratio),
    ));
  }
  const main = curve(points);
  addWoodPath(parts, main, recipe.trunk.baseRadiusM * 1.08, recipe.trunk.baseRadiusM * 0.17, 17, 0);

  // One stable old leader-loss event. The narrow dead continuation exposes the
  // history; an unequal lateral replacement carries the principal orange top.
  const damageStart = main.getPoint(0.69);
  const damagedEnd = main.getPoint(1).add(new THREE.Vector3(
    (random() - 0.5) * 0.4,
    height * 0.055,
    (random() - 0.5) * 0.35,
  ));
  addWoodPath(parts, curve([damageStart, damageStart.clone().lerp(damagedEnd, 0.6), damagedEnd]),
    recipe.trunk.baseRadiusM * 0.19, recipe.trunk.baseRadiusM * 0.075, 4, 0, true);

  const replacementStart = main.getPoint(0.64);
  const replacementRandom = seeded(subSeed(recipe.seed, 'scots-replacement-leader'));
  const replacementEnd = new THREE.Vector3(
    recipe.crown.offsetXM + (replacementRandom() - 0.42) * recipe.crown.widthM * 0.12,
    height,
    (replacementRandom() - 0.5) * recipe.crown.depthM * 0.1,
  );
  const replacement = curve([
    replacementStart,
    replacementStart.clone().lerp(replacementEnd, 0.32).add(new THREE.Vector3(-0.35, 0.2, 0.22)),
    replacementStart.clone().lerp(replacementEnd, 0.68).add(new THREE.Vector3(0.24, -0.12, -0.18)),
    replacementEnd,
  ]);
  addWoodPath(parts, replacement, recipe.trunk.baseRadiusM * 0.2, recipe.trunk.baseRadiusM * 0.045, 8, 0);
  return { main, replacement, damagedEnd, replacementEnd };
}

function eventAttachment(trunk, ratio) {
  if (ratio <= 0.74) return trunk.main.getPoint(ratio / 0.77);
  return trunk.replacement.getPoint(THREE.MathUtils.clamp((ratio - 0.64) / 0.36, 0.15, 0.94));
}

function barkColor(recipe, order, dead, point) {
  if (dead) return new THREE.Color('#51483f').multiplyScalar(0.78 + Math.sin(point.y * 8.2) * 0.08);
  const ratio = THREE.MathUtils.clamp(point.y / recipe.heightM, 0, 1);
  const lower = new THREE.Color('#4d4842');
  const lowerRidge = new THREE.Color('#746657');
  const upper = new THREE.Color('#a65e36');
  const upperLit = new THREE.Color('#c47945');
  const mottle = (Math.sin(point.x * 13.7 + point.y * 7.9 + point.z * 11.1) + 1) * 0.5;
  const orangePhase = THREE.MathUtils.smoothstep(ratio + Math.min(order, 2) * 0.08, 0.34, 0.58);
  const lowColor = lower.clone().lerp(lowerRidge, mottle * 0.6);
  const highColor = upper.clone().lerp(upperLit, mottle * 0.56);
  return lowColor.lerp(highColor, orangePhase);
}

function applyWoodColors(part, recipe) {
  const geometry = part.geometry;
  geometry.deleteAttribute('uv');
  const positions = geometry.getAttribute('position');
  const colors = new Float32Array(positions.count * 3);
  const point = new THREE.Vector3();
  for (let index = 0; index < positions.count; index += 1) {
    point.fromBufferAttribute(positions, index);
    const color = barkColor(recipe, part.order, part.dead, point);
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function addNeedleQuad(buffers, center, direction, halfLength, halfWidth, color) {
  const normal = new THREE.Vector3(
    direction.z * 0.7,
    0.45,
    -direction.x * 0.7,
  ).normalize();
  const longAxis = direction.clone().normalize();
  const wideAxis = new THREE.Vector3().crossVectors(normal, longAxis).normalize();
  const offset = buffers.positions.length / 3;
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
  buffers.indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
}

function addNeedleTuft(buffers, center, tangent, recipe, random, shade, leafControls) {
  const body = new THREE.Color(recipe.materials.foliage);
  const tip = new THREE.Color(recipe.materials.foliageTip);
  const tuftRadius = recipe.crown.clusterScaleM * (0.9 + random() * 0.36);
  const legacyNeedles = THREE.MathUtils.clamp(Math.round((recipe.crown.needleDensity ?? 460) / 17), 24, 40);
  const needles = leafControls.countIsExplicit ? leafControls.count : legacyNeedles;
  for (let index = 0; index < needles; index += 1) {
    const angle = random() * Math.PI * 2;
    const along = (random() - 0.45) * tuftRadius * 0.7;
    const radial = Math.pow(random(), 0.55) * tuftRadius;
    const radialDirection = new THREE.Vector3(
      Math.cos(angle),
      (random() - 0.35) * 0.62,
      Math.sin(angle),
    ).normalize();
    const needleCenter = center.clone()
      .addScaledVector(tangent, along)
      .addScaledVector(radialDirection, radial * 0.48);
    const needleDirection = radialDirection.clone().lerp(tangent, 0.22 + random() * 0.22).normalize();
    if (leafControls.angleIsExplicit) needleDirection.applyAxisAngle(tangent, leafControls.angleRadians);
    const length = variedLeafSize(tuftRadius * (0.3 + random() * 0.2), leafControls, random);
    const color = body.clone().lerp(tip, 0.12 + random() * 0.46).multiplyScalar(0.7 + shade * 0.34);
    addNeedleQuad(buffers, needleCenter, needleDirection, length, length * 0.085, color);
  }
}

function foliageGeometry(recipe, terminalShoots) {
  const buffers = { positions: [], colors: [], indices: [] };
  const leafControls = resolveEzTreeLeafControls(recipe, {
    count: THREE.MathUtils.clamp(Math.round((recipe.crown.needleDensity ?? 460) / 17), 24, 40),
    start: 0.62,
    size: recipe.crown.clusterScaleM * 0.4,
    sizeVariance: 0,
    angle: 0,
  });
  const coverage = THREE.MathUtils.clamp(recipe.crown.coverageScale ?? 1, 0.35, 2.5);
  const density = THREE.MathUtils.clamp(recipe.crown.clusters / 340, 0.45, 2.2);
  for (const shoot of terminalShoots) {
    const random = seeded(subSeed(recipe.seed, `scots-foliage-${shoot.id}`));
    const tuftCount = Math.max(2, Math.round((2.4 + coverage * 1.9) * Math.sqrt(density)));
    const legacyStartT = THREE.MathUtils.clamp(0.62 - Math.max(0, coverage - 1) * 0.12 + Math.max(0, 1 - coverage) * 0.2, 0.36, 0.82);
    const startT = leafControls.startIsExplicit ? leafControls.start : legacyStartT;
    for (let tuft = 0; tuft < tuftCount; tuft += 1) {
      const t = THREE.MathUtils.lerp(startT, 0.99, tuft / Math.max(1, tuftCount - 1));
      addNeedleTuft(
        buffers,
        shoot.path.getPoint(t),
        shoot.path.getTangent(t),
        recipe,
        random,
        shoot.shade,
        leafControls,
      );
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(buffers.positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(buffers.colors, 3));
  geometry.setIndex(buffers.indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function buildScotsPineTree(recipe) {
  if (!recipe?.trunk || !recipe?.branches || !recipe?.crown || !recipe?.materials) {
    throw new TypeError('buildScotsPineTree requires a complete normalized tree recipe');
  }
  const parts = [];
  const terminalShoots = [];
  const scaffoldEvents = [];
  const coverage = THREE.MathUtils.clamp(recipe.crown.coverageScale ?? 1, 0.35, 2.5);
  const params = recipe.architectureParameters ?? {};
  const eventCount = THREE.MathUtils.clamp(
    Math.round(params.modeledWhorlEvents ?? recipe.branches.whorls * 2 + 1),
    5,
    17,
  );
  const band = params.whorlBandRatio ?? [0.17, 0.9];
  const branchOrders = THREE.MathUtils.clamp(Math.round(params.branchOrders ?? 4), 2, 4);

  addRootFlare(recipe, parts);
  const trunk = makeTrunkPaths(recipe, parts);

  for (let eventIndex = 0; eventIndex < eventCount; eventIndex += 1) {
    const random = seeded(subSeed(recipe.seed, `scots-whorl-${eventIndex}`));
    const baseT = eventIndex / Math.max(1, eventCount - 1);
    const intervalJitter = (random() - 0.5) * (params.whorlIntervalJitter ?? 0.22) / eventCount;
    const ratio = THREE.MathUtils.clamp(THREE.MathUtils.lerp(band[0], band[1], baseT + intervalJitter), band[0], band[1]);
    const start = eventAttachment(trunk, ratio);
    const initiated = 3 + Math.floor(random() * 3);
    const clearRatio = recipe.trunk.clearRatio;
    let liveCount = ratio < clearRatio * 0.88
      ? 0
      : (ratio < 0.48 ? 1 : (ratio < 0.7 ? 2 : initiated - (eventIndex % 3 === 0 ? 1 : 0)));
    // Lower and middle events always preserve a missing sector. In the upper
    // crown some small whorls can survive fully, which prevents the mature
    // tree becoming a bare ladder while keeping decay legible below.
    liveCount = Math.min(ratio < 0.7 ? initiated - 1 : initiated, liveCount);
    const candidates = Array.from({ length: initiated }, (_, branchIndex) => {
      const branchRandom = seeded(subSeed(recipe.seed, `scots-whorl-${eventIndex}-branch-${branchIndex}`));
      return {
        branchIndex,
        random: branchRandom,
        survival: branchRandom(),
        angle: eventIndex * 2.399963 + branchIndex * Math.PI * 2 / initiated
          + (branchRandom() - 0.5) * 0.52,
      };
    }).sort((a, b) => b.survival - a.survival);
    const liveSet = new Set(candidates.slice(0, liveCount).map((candidate) => candidate.branchIndex));
    const event = { id: eventIndex, ratio, initiated, live: 0, dead: 0, missing: 0 };

    for (const candidate of candidates) {
      const { branchIndex, random: branchRandom, angle } = candidate;
      const branchStart = start.clone();
      branchStart.y += (branchRandom() - 0.5) * (params.withinWhorlJitterM ?? recipe.branches.attachmentScatterM ?? 0.08) * 2;
      if (!liveSet.has(branchIndex)) {
        const retainDead = ratio < 0.54 && branchRandom() < 0.68;
        if (!retainDead) {
          event.missing += 1;
          continue;
        }
        const stubLength = recipe.trunk.baseRadiusM * (0.7 + branchRandom() * 2.3);
        const stubEnd = branchStart.clone().add(new THREE.Vector3(
          Math.cos(angle) * stubLength,
          stubLength * (0.12 - branchRandom() * 0.25),
          Math.sin(angle) * stubLength,
        ));
        addWoodPath(parts, curve([branchStart.clone(), branchStart.clone().lerp(stubEnd, 0.55), stubEnd]),
          recipe.trunk.baseRadiusM * (0.11 + (1 - ratio) * 0.06),
          recipe.trunk.baseRadiusM * 0.055,
          2,
          1,
          true);
        event.dead += 1;
        continue;
      }

      const heightShape = 0.58 + (1 - Math.abs(ratio - 0.58)) * 0.38;
      const reach = recipe.crown.widthM * 0.45 * recipe.branches.reach * heightShape
        * (0.72 + branchRandom() * 0.34) * (ratio > 0.72 ? 0.68 : 1);
      const authoredSag = params.midspanSag ?? 0.15;
      const interactiveSag = recipe.branches.midspanSag ?? recipe.branches.weightSag ?? authoredSag;
      const sag = (authoredSag * 0.45 + interactiveSag * 0.55)
        * (ratio > 0.68 ? 0.42 : 1) + recipe.branches.droop * 0.12;
      const authoredRecovery = params.terminalRecovery ?? 0.24;
      const interactiveRecovery = recipe.branches.terminalRecovery
        ?? recipe.branches.tipRecovery
        ?? authoredRecovery;
      const recovery = (authoredRecovery * 0.42 + interactiveRecovery * 0.58)
        * (0.34 + ratio * 0.42);
      const authoredTorsion = params.planTorsion ?? 0.29;
      const interactiveTorsion = recipe.branches.planTorsion
        ?? recipe.branches.torsion
        ?? authoredTorsion;
      const torsion = (branchRandom() - 0.5) * (authoredTorsion * 0.42 + interactiveTorsion * 0.58);
      const primary = loadedScaffoldPath(branchStart, angle, reach, recipe.branches.rise, sag, recovery, torsion);
      const primaryRadius = recipe.trunk.baseRadiusM * (0.18 - ratio * 0.07) * (0.9 + branchRandom() * 0.2);
      addWoodPath(parts, primary, primaryRadius, primaryRadius * 0.12, 8, 1);
      event.live += 1;

      // Retained interior foliage belongs to real fine shoots on the outer
      // primary, not to an envelope card. This supplies the observed 15–25%
      // of needles inside the terminal outline.
      for (let bearerIndex = 0; bearerIndex < 2; bearerIndex += 1) {
        const bearerRandom = seeded(subSeed(
          recipe.seed,
          `scots-whorl-${eventIndex}-branch-${branchIndex}-outer-bearer-${bearerIndex}`,
        ));
        const survivalThreshold = THREE.MathUtils.clamp(0.42 + coverage * 0.3, 0.5, 0.94);
        if (bearerRandom() > survivalThreshold) continue;
        const bearerT = 0.68 + bearerIndex * 0.2;
        const bearerStart = primary.getPoint(bearerT);
        const bearerDirection = primary.getTangent(bearerT);
        const bearer = ascendingShootPath(
          bearerStart,
          bearerDirection,
          reach * (0.12 + bearerRandom() * 0.07),
          (bearerRandom() - 0.5) * 0.24,
          0.2 + bearerRandom() * 0.16,
        );
        const bearerRadius = primaryRadius * 0.24;
        addWoodPath(parts, bearer, bearerRadius, bearerRadius * 0.08, 3, 3);
        terminalShoots.push({
          id: `${eventIndex}-${branchIndex}-outer-${bearerIndex}`,
          path: bearer,
          shade: 0.48 + ratio * 0.43,
        });
      }

      if (branchOrders < 2) continue;
      const secondaryCount = ratio > 0.78 ? 3 : 3 + (branchRandom() > 0.56 ? 1 : 0);
      for (let secondaryIndex = 0; secondaryIndex < secondaryCount; secondaryIndex += 1) {
        const secondaryRandom = seeded(subSeed(
          recipe.seed,
          `scots-whorl-${eventIndex}-branch-${branchIndex}-secondary-${secondaryIndex}`,
        ));
        const attachT = 0.48 + secondaryIndex * 0.17;
        const secondaryStart = primary.getPoint(Math.min(0.84, attachT));
        const primaryTangent = primary.getTangent(Math.min(0.84, attachT));
        const turn = (secondaryIndex % 2 ? 1 : -1) * (0.18 + secondaryRandom() * 0.26);
        const secondary = ascendingShootPath(
          secondaryStart,
          primaryTangent,
          reach * (0.24 + secondaryRandom() * 0.12),
          turn,
          0.16 + ratio * 0.18,
        );
        const secondaryRadius = primaryRadius * (0.38 + secondaryRandom() * 0.1);
        addWoodPath(parts, secondary, secondaryRadius, secondaryRadius * 0.09, 4, 2);

        if (branchOrders < 3) continue;
        for (let shootIndex = 0; shootIndex < 3; shootIndex += 1) {
          const shootRandom = seeded(subSeed(
            recipe.seed,
            `scots-whorl-${eventIndex}-branch-${branchIndex}-secondary-${secondaryIndex}-shoot-${shootIndex}`,
          ));
          // coverageScale changes actual terminal survival; shoot geometry and
          // foliage disappear together rather than leaving floating needles.
          const survivalThreshold = THREE.MathUtils.clamp(0.48 + coverage * 0.28, 0.5, 0.96);
          if (shootRandom() > survivalThreshold) continue;
          const shootT = 0.42 + shootIndex * 0.25;
          const shootStart = secondary.getPoint(shootT);
          const shootDirection = secondary.getTangent(shootT);
          const shoot = ascendingShootPath(
            shootStart,
            shootDirection,
            reach * (0.17 + shootRandom() * 0.09),
            (shootRandom() - 0.5) * 0.32,
            0.24 + shootRandom() * 0.2,
          );
          const shootRadius = secondaryRadius * 0.36;
          addWoodPath(parts, shoot, shootRadius, shootRadius * 0.08, 3, 3);
          terminalShoots.push({
            id: `${eventIndex}-${branchIndex}-${secondaryIndex}-${shootIndex}`,
            path: shoot,
            shade: 0.52 + ratio * 0.45,
          });
        }
      }
    }
    scaffoldEvents.push(event);
  }

  // Unequal living crown at the replacement leader. These are not a final
  // radial belt: sector loss and different attachment heights remain visible.
  for (let index = 0; index < 5; index += 1) {
    const random = seeded(subSeed(recipe.seed, `scots-top-shoot-${index}`));
    if (index > 0 && random() > THREE.MathUtils.clamp(0.56 + coverage * 0.2, 0.6, 0.94)) continue;
    const start = trunk.replacement.getPoint(0.62 + index * 0.075);
    const direction = new THREE.Vector3(
      Math.cos(index * 2.1 + random() * 0.4),
      0.36 + random() * 0.24,
      Math.sin(index * 2.1 + random() * 0.4),
    ).normalize();
    const shoot = ascendingShootPath(start, direction, recipe.crown.widthM * (0.11 + random() * 0.06), (random() - 0.5) * 0.18, 0.42);
    const radius = recipe.trunk.baseRadiusM * 0.035;
    addWoodPath(parts, shoot, radius, radius * 0.08, 3, 3);
    terminalShoots.push({ id: `top-${index}`, path: shoot, shade: 0.96 });
  }

  if (terminalShoots.length === 0) throw new Error('Scots Pine recipe produced no living terminal shoots');
  for (const part of parts) applyWoodColors(part, recipe);
  const woodGeometry = mergeGeometries(parts.map((part) => part.geometry), false);
  const needlesGeometry = foliageGeometry(recipe, terminalShoots);
  applyRoundedFoliageNormals(needlesGeometry, recipe);
  for (const part of parts) part.geometry.dispose();
  woodGeometry.computeBoundingSphere();

  const woodMaterial = createTreeBarkMaterial(recipe, {
    vertexColors: true,
    roughness: 0.96,
  });
  const needleMaterial = createTreeFoliageMaterial(recipe, {
    vertexColors: true,
    roughness: 0.9,
    emissive: recipe.materials.foliage,
    emissiveIntensity: 0.12,
    useAlphaTexture: false,
  });
  const group = new THREE.Group();
  group.name = recipe.id;
  const wood = new THREE.Mesh(woodGeometry, woodMaterial);
  wood.name = `${recipe.id}-decayed-whorl-wood`;
  wood.castShadow = true;
  wood.receiveShadow = true;
  const needles = new THREE.Mesh(needlesGeometry, needleMaterial);
  needles.name = `${recipe.id}-terminal-needle-shoots`;
  needles.castShadow = false;
  needles.receiveShadow = true;
  group.add(wood, needles);

  const activeControls = [
    'heightM',
    'trunk.baseRadiusM', 'trunk.lean', 'trunk.curve', 'trunk.clearRatio',
    'branches.reach', 'branches.rise', 'branches.droop', 'branches.whorls',
    'branches.attachmentScatterM',
    'branches.weightSag', 'branches.torsion', 'branches.terminalRecovery',
    'architectureParameters.modeledWhorlEvents', 'architectureParameters.whorlBandRatio',
    'architectureParameters.whorlIntervalJitter', 'architectureParameters.branchOrders',
    'architectureParameters.planTorsion', 'architectureParameters.midspanSag',
    'architectureParameters.terminalRecovery',
    'crown.widthM', 'crown.depthM', 'crown.offsetXM', 'crown.clusters',
    'crown.clusterScaleM', 'crown.needleDensity', 'crown.coverageScale',
    'materials.foliage', 'materials.foliageTip',
    ...ezTreeTextureControlPaths(recipe),
  ];
  const foliageStats = {
    mode: 'terminal-retention-and-shoot-allocation',
    coverageScale: coverage,
    retainedTerminalPaths: terminalShoots.length,
    sprayCount: terminalShoots.length,
  };
  group.userData = {
    treeArchitecture: recipe,
    builder: 'dedicated-scots-pine-family-v1',
    activeControls,
    scaffoldEvents,
    foliageCoverage: foliageStats,
  };
  const triangles = [woodGeometry, needlesGeometry].reduce((total, geometry) => {
    const count = geometry.index ? geometry.index.count : geometry.getAttribute('position').count;
    return total + count / 3;
  }, 0);
  return {
    group,
    recipe,
    triangles: Math.round(triangles),
    drawCalls: 2,
    trunkTops: [trunk.replacementEnd, trunk.damagedEnd],
    foliageAnchors: terminalShoots.map((shoot) => shoot.path.getPoint(0.8)),
    terminalShoots,
    scaffoldEvents,
    activeControls,
    foliageStats,
  };
}
