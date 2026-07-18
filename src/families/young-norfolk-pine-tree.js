import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import {
  createTreeBarkMaterial,
  createTreeFoliageMaterial,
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

function cylinderBetween(start, end, radiusStart, radiusEnd, radialSegments = 7) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = Math.max(direction.length(), 0.001);
  const geometry = new THREE.CylinderGeometry(
    Math.max(radiusEnd, 0.004),
    Math.max(radiusStart, 0.005),
    length,
    radialSegments,
    1,
    false,
  );
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize()));
  geometry.translate(
    (start.x + end.x) * 0.5,
    (start.y + end.y) * 0.5,
    (start.z + end.z) * 0.5,
  );
  return geometry;
}

function addCurveWood(geometries, curve, radiusStart, radiusEnd, segments = 6) {
  let previous = curve.getPoint(0);
  for (let index = 1; index <= segments; index += 1) {
    const t0 = (index - 1) / segments;
    const t1 = index / segments;
    const next = curve.getPoint(t1);
    geometries.push(cylinderBetween(
      previous,
      next,
      THREE.MathUtils.lerp(radiusStart, radiusEnd, t0),
      THREE.MathUtils.lerp(radiusStart, radiusEnd, t1),
    ));
    previous = next;
  }
}

function plumeBetween(start, end, radius, color) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = Math.max(direction.length(), 0.001);
  const tangent = direction.normalize();
  const guide = Math.abs(tangent.dot(UP)) > 0.92 ? new THREE.Vector3(1, 0, 0) : UP;
  const axisA = new THREE.Vector3().crossVectors(tangent, guide).normalize();
  const axisB = new THREE.Vector3().crossVectors(tangent, axisA).normalize();
  const rings = [[0, 0.32], [0.58, 0.3], [1, 0.08]];
  const sides = 5;
  const positions = [];
  const colors = [];
  const indices = [];
  for (let ringIndex = 0; ringIndex < rings.length; ringIndex += 1) {
    const [t, width] = rings[ringIndex];
    const centre = start.clone().addScaledVector(tangent, length * t);
    for (let sideIndex = 0; sideIndex < sides; sideIndex += 1) {
      const angle = sideIndex / sides * Math.PI * 2;
      const point = centre.clone()
        .addScaledVector(axisA, Math.cos(angle) * radius * width)
        .addScaledVector(axisB, Math.sin(angle) * radius * width);
      positions.push(point.x, point.y, point.z);
      colors.push(color.r, color.g, color.b);
      if (ringIndex === 0) continue;
      const current = ringIndex * sides + sideIndex;
      const previous = (ringIndex - 1) * sides + sideIndex;
      const currentNext = ringIndex * sides + (sideIndex + 1) % sides;
      const previousNext = (ringIndex - 1) * sides + (sideIndex + 1) % sides;
      indices.push(previous, current, previousNext, previousNext, current, currentNext);
    }
  }
  const bladeRows = 7;
  const bladesPerRow = 4;
  for (let row = 0; row < bladeRows; row += 1) {
    const t = 0.12 + row / bladeRows * 0.76;
    const centre = start.clone().addScaledVector(tangent, length * t);
    for (let blade = 0; blade < bladesPerRow; blade += 1) {
      const angle = blade / bladesPerRow * Math.PI * 2 + row * 0.47;
      const radial = axisA.clone().multiplyScalar(Math.cos(angle))
        .addScaledVector(axisB, Math.sin(angle));
      const around = new THREE.Vector3().crossVectors(tangent, radial).normalize();
      const baseIndex = positions.length / 3;
      const root = centre.clone().addScaledVector(radial, radius * 0.12);
      const baseA = root.clone().addScaledVector(around, radius * 0.17);
      const baseB = root.clone().addScaledVector(around, -radius * 0.17);
      const tip = centre.clone()
        .addScaledVector(tangent, length * 0.12)
        .addScaledVector(radial, radius * 1.3);
      for (const point of [baseA, baseB, tip]) {
        positions.push(point.x, point.y, point.z);
        colors.push(color.r, color.g, color.b);
      }
      indices.push(baseIndex, baseIndex + 1, baseIndex + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function trunkPoint(recipe, ratio) {
  const lean = recipe.trunk.lean * recipe.heightM * ratio;
  const curve = Math.sin(Math.PI * ratio) * recipe.trunk.curve;
  return new THREE.Vector3(lean + curve, recipe.heightM * ratio, curve * -0.22);
}

function disposeSources(geometries) {
  geometries.forEach((geometry) => geometry.dispose());
}

export function buildYoungNorfolkPineTree(recipe) {
  if (recipe.architecture !== 'young-norfolk-pine-whorled') {
    throw new Error('buildYoungNorfolkPineTree requires a young-norfolk-pine-whorled recipe');
  }

  const random = seeded(recipe.seed);
  const woodParts = [];
  const foliageParts = [];
  const foliageAnchors = [];
  const primaryPaths = [];
  const whorlEvents = [];
  const height = recipe.heightM;
  const trunkSegments = 22;

  const flareHeight = recipe.trunk.baseRadiusM * 1.7;
  woodParts.push(cylinderBetween(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, flareHeight, 0),
    recipe.trunk.baseRadiusM * 1.26,
    recipe.trunk.baseRadiusM * 0.96,
    10,
  ));
  for (let index = 0; index < trunkSegments; index += 1) {
    const t0 = index / trunkSegments;
    const t1 = (index + 1) / trunkSegments;
    const radiusAt = (t) => THREE.MathUtils.lerp(
      recipe.trunk.baseRadiusM,
      recipe.trunk.baseRadiusM * 0.09,
      Math.pow(t, 0.86),
    );
    woodParts.push(cylinderBetween(
      trunkPoint(recipe, t0),
      trunkPoint(recipe, t1),
      radiusAt(t0),
      radiusAt(t1),
      t0 < 0.35 ? 9 : 7,
    ));
  }

  const whorlCount = THREE.MathUtils.clamp(Math.round(recipe.branches.whorls), 4, 18);
  const branchesPerWhorl = THREE.MathUtils.clamp(Math.round(recipe.branches.primaryPerTrunk), 3, 8);
  const crownBase = Math.max(0.12 * height, height - recipe.crown.heightM);
  const crownTop = height * 0.955;
  const whorlBand = Math.max(0.5, crownTop - crownBase);
  const foliageControls = resolveEzTreeLeafControls(recipe, {
    count: 5,
    start: 0.12,
    size: 0.52,
    sizeVariance: 0.12,
    angle: 0,
  });
  const coverage = THREE.MathUtils.clamp(recipe.crown.coverageScale ?? 1, 0.35, 2.5);
  const shootPairs = THREE.MathUtils.clamp(
    Math.round(foliageControls.count * coverage),
    foliageControls.count > 0 ? 2 : 0,
    12,
  );
  const foliageDark = new THREE.Color(recipe.leaves.tint ?? recipe.materials.foliage).multiplyScalar(0.48);
  const foliageTip = new THREE.Color(recipe.materials.foliageTip ?? recipe.leaves.tint).multiplyScalar(0.72).lerp(
    new THREE.Color('#8ca66b'),
    0.18,
  );

  for (let whorlIndex = 0; whorlIndex < whorlCount; whorlIndex += 1) {
    const tierT = whorlCount === 1 ? 0 : whorlIndex / (whorlCount - 1);
    const evenT = Math.pow(tierT, 0.94);
    const scatter = (random() - 0.5) * recipe.branches.attachmentScatterM;
    const y = crownBase + evenT * whorlBand + scatter;
    const yRatio = y / height;
    const start = trunkPoint(recipe, yRatio);
    const phase = whorlIndex * 0.61 + (random() - 0.5) * 0.07;
    const lowerRamp = 0.7 + 0.3 * Math.min(1, tierT / 0.12);
    const upperTaper = Math.min(1, Math.pow(Math.max(0.001, (1 - tierT) / 0.88), 0.73));
    const crownScale = Math.max(0.035, lowerRamp * upperTaper);
    const whorlEvent = {
      index: whorlIndex,
      attachmentHeightM: Number(y.toFixed(3)),
      branches: [],
    };
    whorlEvents.push(whorlEvent);

    for (let branchIndex = 0; branchIndex < branchesPerWhorl; branchIndex += 1) {
      const azimuth = phase + branchIndex / branchesPerWhorl * Math.PI * 2;
      const radialVariation = 0.92 + random() * 0.16;
      const xReach = recipe.crown.widthM * 0.5 * recipe.branches.reach * crownScale * radialVariation;
      const zReach = recipe.crown.depthM * 0.5 * recipe.branches.reach * crownScale * radialVariation;
      const horizontalLength = Math.hypot(Math.cos(azimuth) * xReach, Math.sin(azimuth) * zReach);
      const liftRatio = 0.09 + recipe.branches.rise * 0.42 + tierT * 0.22
        - recipe.branches.droop * 0.34;
      const end = new THREE.Vector3(
        start.x + Math.cos(azimuth) * xReach,
        y + horizontalLength * liftRatio,
        start.z + Math.sin(azimuth) * zReach,
      );
      const radial = new THREE.Vector3(Math.cos(azimuth), 0, Math.sin(azimuth));
      const side = new THREE.Vector3(-Math.sin(azimuth), 0, Math.cos(azimuth));
      const controlA = start.clone()
        .addScaledVector(radial, horizontalLength * 0.23)
        .addScaledVector(UP, horizontalLength * (0.1 + recipe.branches.rise * 0.24));
      const controlB = start.clone()
        .addScaledVector(radial, horizontalLength * 0.72)
        .addScaledVector(UP, horizontalLength * (
          liftRatio - 0.055 - recipe.branches.rise * 0.08 - recipe.branches.weightSag * 0.2
        ))
        .addScaledVector(side, (random() - 0.5) * horizontalLength * 0.025);
      const curve = new THREE.CubicBezierCurve3(start, controlA, controlB, end);
      const branchRadius = recipe.trunk.baseRadiusM * (0.12 * crownScale + 0.035);
      addCurveWood(woodParts, curve, branchRadius, Math.max(0.009, branchRadius * 0.16), 7);
      primaryPaths.push(curve);
      whorlEvent.branches.push({
        index: branchIndex,
        attachment: start.toArray(),
        endpoint: end.toArray(),
        horizontalReachM: Number(horizontalLength.toFixed(3)),
      });

      for (let pairIndex = 0; pairIndex < shootPairs; pairIndex += 1) {
        const pathT = foliageControls.start + (pairIndex + 0.45) / Math.max(shootPairs, 1)
          * (0.92 - foliageControls.start);
        const attachment = curve.getPoint(THREE.MathUtils.clamp(pathT, 0.08, 0.94));
        const tangent = curve.getTangent(pathT).normalize();
        const lateral = new THREE.Vector3().crossVectors(UP, tangent).normalize();
        const baseShootLength = THREE.MathUtils.clamp(horizontalLength * 0.18, 0.24, 0.7);
        const shootLength = variedLeafSize(baseShootLength, foliageControls, random);
        for (const sign of [-1, 1]) {
          const shootDirection = tangent.clone().multiplyScalar(0.22)
            .addScaledVector(lateral, sign * (0.25 + recipe.branches.forkSpread * 0.28))
            .addScaledVector(UP, 0.48 + recipe.branches.rise * 0.35)
            .normalize();
          const shootEnd = attachment.clone().addScaledVector(shootDirection, shootLength);
          const plumeStart = attachment.clone().lerp(shootEnd, 0.1);
          const plumeColor = foliageDark.clone().lerp(foliageTip, 0.16 + pathT * 0.28 + random() * 0.08);
          foliageParts.push(plumeBetween(
            plumeStart,
            shootEnd,
            THREE.MathUtils.clamp(shootLength * 0.28, 0.06, 0.115),
            plumeColor,
          ));
          foliageAnchors.push({
            point: attachment.clone(),
            supportEnd: shootEnd.clone(),
            whorlIndex,
            branchIndex,
          });
        }
        const axialStart = curve.getPoint(THREE.MathUtils.clamp(pathT - 0.025, 0.06, 0.92));
        const axialEnd = curve.getPoint(THREE.MathUtils.clamp(pathT + 0.065, 0.12, 0.985));
        foliageParts.push(plumeBetween(
          axialStart,
          axialEnd,
          THREE.MathUtils.clamp(shootLength * 0.24, 0.055, 0.09),
          foliageDark.clone().lerp(foliageTip, 0.1 + pathT * 0.2),
        ));
      }

      if (shootPairs > 0) {
        const tipStart = curve.getPoint(0.82);
        const tipEnd = end.clone().addScaledVector(curve.getTangent(1).normalize(), Math.min(0.46, horizontalLength * 0.16));
        foliageParts.push(plumeBetween(
          tipStart,
          tipEnd,
          THREE.MathUtils.clamp(horizontalLength * 0.035, 0.035, 0.1),
          foliageTip.clone().lerp(foliageDark, 0.28),
        ));
        foliageAnchors.push({ point: tipStart.clone(), supportEnd: tipEnd.clone(), whorlIndex, branchIndex });
      }
    }
  }

  if (foliageParts.length === 0) {
    foliageParts.push(plumeBetween(
      trunkPoint(recipe, 0.96),
      trunkPoint(recipe, 0.99),
      0.015,
      foliageDark,
    ));
  }

  const woodGeometry = mergeGeometries(woodParts, false);
  const foliageGeometry = mergeGeometries(foliageParts, false);
  disposeSources(woodParts);
  disposeSources(foliageParts);
  if (!woodGeometry || !foliageGeometry) throw new Error('Unable to build Young Norfolk Pine geometry');

  const barkMaterial = createTreeBarkMaterial(recipe, { vertexColors: false, roughness: 0.96 });
  const foliageMaterial = createTreeFoliageMaterial(recipe, {
    vertexColors: true,
    roughness: 0.92,
    useAlphaTexture: false,
  });
  const group = new THREE.Group();
  group.name = recipe.id;
  const wood = new THREE.Mesh(woodGeometry, barkMaterial);
  wood.name = `${recipe.id}-continuous-leader-and-whorls`;
  wood.castShadow = true;
  wood.receiveShadow = true;
  const foliage = new THREE.Mesh(foliageGeometry, foliageMaterial);
  foliage.name = `${recipe.id}-branch-bound-comb-sprays`;
  foliage.castShadow = false;
  foliage.receiveShadow = true;
  group.add(wood, foliage);

  const activeControls = [
    'heightM',
    'trunk.baseRadiusM', 'trunk.lean', 'trunk.curve',
    'branches.primaryPerTrunk', 'branches.whorls', 'branches.reach', 'branches.rise',
    'branches.droop', 'branches.attachmentScatterM', 'branches.weightSag', 'branches.forkSpread',
    'crown.widthM', 'crown.depthM', 'crown.heightM', 'crown.coverageScale',
    'bark.type', 'bark.tint', 'bark.flatShading', 'bark.textured',
    'bark.textureScale.x', 'bark.textureScale.y',
    'leaves.tint', 'leaves.count', 'leaves.start', 'leaves.size', 'leaves.sizeVariance',
  ];
  const firstWhorlHeightM = crownBase;
  const structureStats = {
    groundStemCount: 1,
    persistentLeader: true,
    firstWhorlHeightM: Number((whorlEvents[0]?.attachmentHeightM ?? firstWhorlHeightM).toFixed(2)),
    firstWhorlHeightRatio: Number(((whorlEvents[0]?.attachmentHeightM ?? firstWhorlHeightM) / height).toFixed(3)),
    whorlCount,
    branchesPerWhorl,
    totalPrimaryBranches: primaryPaths.length,
    leaderApexDeviationRatio: Number((Math.hypot(
      trunkPoint(recipe, 1).x,
      trunkPoint(recipe, 1).z,
    ) / height).toFixed(4)),
  };
  const foliageStats = {
    mode: 'branch-bound-comb-sprays',
    supportSemantics: 'every foliage plume begins on a generated primary or secondary shoot',
    coverageScale: coverage,
    retainedTerminalPaths: primaryPaths.length,
    sprayCount: foliageAnchors.length,
  };
  group.userData = {
    treeArchitecture: recipe,
    builder: 'dedicated-young-norfolk-pine-v1',
    family: 'young-norfolk-pine',
    activeControls,
    structureStats,
    whorlEvents,
    foliageCoverage: foliageStats,
  };

  group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group);
  const boundsSize = bounds.getSize(new THREE.Vector3());
  structureStats.generatedHeightM = Number(boundsSize.y.toFixed(3));
  structureStats.generatedWidthM = Number(boundsSize.x.toFixed(3));
  structureStats.generatedDepthM = Number(boundsSize.z.toFixed(3));
  structureStats.generatedWidthToHeight = Number((boundsSize.x / boundsSize.y).toFixed(3));
  structureStats.generatedDepthToHeight = Number((boundsSize.z / boundsSize.y).toFixed(3));

  const triangleCount = (geometry) => (geometry.index
    ? geometry.index.count
    : geometry.getAttribute('position').count) / 3;
  return {
    group,
    recipe,
    triangles: Math.round(triangleCount(woodGeometry) + triangleCount(foliageGeometry)),
    drawCalls: 2,
    trunkTops: [trunkPoint(recipe, 1)],
    foliageAnchors,
    whorlEvents,
    activeControls,
    structureStats,
    foliageStats,
  };
}
