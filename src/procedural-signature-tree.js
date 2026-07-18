import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { normaliseRecipe } from './signature-tree-recipes.js';
import {
  buildAustralianBroadleafTree,
  supportsAustralianBroadleafArchitecture,
} from './families/australian-broadleaf-tree.js';
import { buildCottonwoodTree } from './families/cottonwood-tree.js';
import { buildCypressTree } from './families/cypress-tree.js';
import { buildEucalyptTree } from './families/eucalypt-tree.js';
import { buildOakTree, supportsOakRecipe } from './families/oak-tree.js';
import { buildScotsPineTree, supportsScotsPineRecipe } from './families/scots-pine-tree.js';
import { buildYoungNorfolkPineTree } from './families/young-norfolk-pine-tree.js';
import { buildRecursiveTree, supportsRecursiveArchitecture } from './procedural-recursive-tree.js';
import {
  applyRoundedFoliageNormals,
  createTreeBarkMaterial,
  createTreeFoliageMaterial,
  ezTreeTextureControlPaths,
  resolveEzTreeLeafControls,
  resolveTreeMaterialControls,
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

function cylinderBetween(start, end, radiusStart, radiusEnd, radialSegments = 7) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = direction.length();
  const geometry = new THREE.CylinderGeometry(radiusEnd, radiusStart, length, radialSegments, 1, false);
  const midpoint = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  const quaternion = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    direction.normalize(),
  );
  geometry.applyQuaternion(quaternion);
  geometry.translate(midpoint.x, midpoint.y, midpoint.z);
  return geometry;
}

function pointOnQuadratic(start, control, end, t) {
  const inverse = 1 - t;
  return new THREE.Vector3(
    inverse * inverse * start.x + 2 * inverse * t * control.x + t * t * end.x,
    inverse * inverse * start.y + 2 * inverse * t * control.y + t * t * end.y,
    inverse * inverse * start.z + 2 * inverse * t * control.z + t * t * end.z,
  );
}

function pointOnCubic(start, controlA, controlB, end, t) {
  const inverse = 1 - t;
  const inverseSquared = inverse * inverse;
  const tSquared = t * t;
  return new THREE.Vector3(
    inverseSquared * inverse * start.x
      + 3 * inverseSquared * t * controlA.x
      + 3 * inverse * tSquared * controlB.x
      + tSquared * t * end.x,
    inverseSquared * inverse * start.y
      + 3 * inverseSquared * t * controlA.y
      + 3 * inverse * tSquared * controlB.y
      + tSquared * t * end.y,
    inverseSquared * inverse * start.z
      + 3 * inverseSquared * t * controlA.z
      + 3 * inverse * tSquared * controlB.z
      + tSquared * t * end.z,
  );
}

function curvedLimb(geometries, start, end, radius, bend, segments = 4) {
  const control = new THREE.Vector3().lerpVectors(start, end, 0.48).add(bend);
  let previous = start;
  for (let segment = 1; segment <= segments; segment += 1) {
    const t = segment / segments;
    const next = pointOnQuadratic(start, control, end, t);
    const taperStart = radius * (1 - (segment - 1) / segments * 0.78);
    const taperEnd = radius * (1 - segment / segments * 0.78);
    geometries.push(cylinderBetween(previous, next, taperStart, Math.max(radius * 0.13, taperEnd)));
    previous = next;
  }
}

function weightedLimb(geometries, start, end, radius, lift, sag, sideBend, segments = 6) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const perpendicular = new THREE.Vector3(-direction.z, 0, direction.x).normalize();
  const controlA = start.clone()
    .addScaledVector(direction, 0.24)
    .add(new THREE.Vector3(0, lift, 0))
    .addScaledVector(perpendicular, sideBend);
  const controlB = start.clone()
    .addScaledVector(direction, 0.72)
    .add(new THREE.Vector3(0, -sag, 0))
    .addScaledVector(perpendicular, -sideBend * 0.35);
  let previous = start;
  for (let segment = 1; segment <= segments; segment += 1) {
    const t = segment / segments;
    const next = pointOnCubic(start, controlA, controlB, end, t);
    const taperStart = radius * (1 - (segment - 1) / segments * 0.78);
    const taperEnd = radius * (1 - segment / segments * 0.78);
    geometries.push(cylinderBetween(previous, next, taperStart, Math.max(radius * 0.13, taperEnd)));
    previous = next;
  }
}

function blendAngle(angle, target, amount) {
  const x = Math.cos(angle) * (1 - amount) + Math.cos(target) * amount;
  const z = Math.sin(angle) * (1 - amount) + Math.sin(target) * amount;
  return Math.atan2(z, x);
}

function trunkBases(recipe) {
  const result = [];
  const count = recipe.trunk.count;
  if (count === 1) return [new THREE.Vector3(0, 0, 0)];
  for (let index = 0; index < count; index += 1) {
    const t = index / (count - 1) - 0.5;
    const x = t * recipe.trunk.spacingM;
    const z = Math.sin(index * 2.37) * recipe.trunk.spacingM * 0.16;
    result.push(new THREE.Vector3(x, 0, z));
  }
  return result;
}

function makeIrregularCluster(seed) {
  const random = seeded(seed);
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const position = geometry.getAttribute('position');
  for (let index = 0; index < position.count; index += 1) {
    const scale = 0.94 + random() * 0.12;
    position.setXYZ(index, position.getX(index) * scale, position.getY(index) * scale, position.getZ(index) * scale);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

function addFoliageCard(
  geometries,
  center,
  scale,
  angle,
  tilt,
  ao,
  verticalScale = 0.86,
  orientation = 'vertical',
) {
  const geometry = new THREE.PlaneGeometry(2, 2);
  const rotation = orientation === 'horizontal'
    ? new THREE.Euler(-Math.PI / 2 + tilt, angle, 0)
    : new THREE.Euler(tilt, angle, tilt * 0.45);
  const matrix = new THREE.Matrix4().compose(
    center,
    new THREE.Quaternion().setFromEuler(rotation),
    new THREE.Vector3(scale * 1.18, scale * verticalScale, 1),
  );
  geometry.applyMatrix4(matrix);

  const vertexCount = geometry.getAttribute('position').count;
  const aoValues = new Float32Array(vertexCount).fill(ao);
  const clusterValues = new Float32Array(vertexCount * 3);
  for (let index = 0; index < vertexCount; index += 1) {
    clusterValues[index * 3] = center.x;
    clusterValues[index * 3 + 1] = center.y;
    clusterValues[index * 3 + 2] = center.z;
  }
  geometry.setAttribute('aAO', new THREE.BufferAttribute(aoValues, 1));
  geometry.setAttribute('aCluster', new THREE.BufferAttribute(clusterValues, 3));
  geometries.push(geometry);
}

export function buildProceduralSignatureTree(inputRecipe) {
  const recipe = normaliseRecipe(inputRecipe);
  if (recipe.architecture === 'young-norfolk-pine-whorled') return buildYoungNorfolkPineTree(recipe);
  if (recipe.architecture === 'cottonwood-decurrent-tiered') return buildCottonwoodTree(recipe);
  if (['eucalypt-sympodial', 'eucalypt-irregular-ascending'].includes(recipe.architecture)) {
    return buildEucalyptTree(recipe);
  }
  if (supportsOakRecipe(recipe)) return buildOakTree(recipe);
  if (supportsAustralianBroadleafArchitecture(recipe.architecture)) {
    return buildAustralianBroadleafTree(recipe);
  }
  if (supportsScotsPineRecipe(recipe)) return buildScotsPineTree(recipe);
  if (recipe.architecture === 'coastal-cypress-flagged') return buildCypressTree(recipe);
  if (supportsRecursiveArchitecture(recipe.architecture)) return buildRecursiveTree(recipe);
  const random = seeded(recipe.seed);
  const leafControls = resolveEzTreeLeafControls(recipe, {
    count: recipe.crown.clusters,
    start: 0,
    size: recipe.crown.clusterScaleM,
    sizeVariance: 0,
    angle: 0,
  });
  const materialControls = resolveTreeMaterialControls(recipe);
  const explicitBillboard = materialControls.leaves.billboardIsExplicit
    ? materialControls.leaves.billboard
    : null;
  const cardPlaneCount = explicitBillboard === 'single' ? 1 : explicitBillboard === 'double' ? 2 : 3;
  const barkGeometries = [];
  const foliageGeometries = [];
  const foliageCardGeometries = [];
  const bases = trunkBases(recipe);
  const clearY = recipe.heightM * recipe.trunk.clearRatio;
  const crownTop = recipe.heightM;
  const crownBase = Math.max(clearY * 0.92, crownTop - recipe.crown.heightM);
  const crownCentreY = crownBase + (crownTop - crownBase) * (0.48 + recipe.crown.flatness * 0.08);
  const trunkTops = [];
  const foliageAnchors = [];

  for (let trunkIndex = 0; trunkIndex < bases.length; trunkIndex += 1) {
    const base = bases[trunkIndex];
    const side = bases.length === 1 ? random() - 0.5 : trunkIndex / (bases.length - 1) - 0.5;
    const top = new THREE.Vector3(
      base.x + side * recipe.heightM * recipe.trunk.lean + (random() - 0.5) * recipe.trunk.curve,
      recipe.heightM * (0.82 + random() * 0.1),
      base.z + (random() - 0.5) * recipe.heightM * recipe.trunk.lean * 0.35,
    );
    const control = new THREE.Vector3(
      base.x - side * recipe.trunk.curve * 1.6,
      top.y * 0.5,
      base.z + (random() - 0.5) * recipe.trunk.curve * 1.6,
    );
    let previous = base;
    const trunkSegments = 9;
    for (let segment = 1; segment <= trunkSegments; segment += 1) {
      const t = segment / trunkSegments;
      const next = pointOnQuadratic(base, control, top, t);
      const radiusStart = recipe.trunk.baseRadiusM * (1 - (segment - 1) / trunkSegments * 0.72);
      const radiusEnd = recipe.trunk.baseRadiusM * (1 - segment / trunkSegments * 0.72);
      barkGeometries.push(cylinderBetween(previous, next, radiusStart, radiusEnd, 8));
      previous = next;
    }
    trunkTops.push(top);
    const leaderCopies = recipe.architecture === 'stone-pine-whorled'
      ? recipe.crown.leaderPadCopies
      : 1;
    for (let copy = 0; copy < leaderCopies; copy += 1) {
      foliageAnchors.push({
        point: top.clone(),
        strength: recipe.architecture === 'stone-pine-whorled' ? recipe.crown.leaderPadScale : 1,
        kind: 'leader',
      });
    }

    const totalPrimary = recipe.branches.primaryPerTrunk;
    if (recipe.architecture === 'stone-pine-whorled') {
      const whorlCount = Math.min(recipe.branches.whorls, totalPrimary);
      const basePerWhorl = Math.floor(totalPrimary / whorlCount);
      const remainder = totalPrimary % whorlCount;
      for (let whorlIndex = 0; whorlIndex < whorlCount; whorlIndex += 1) {
        const branchesThisWhorl = basePerWhorl + (whorlIndex < remainder ? 1 : 0);
        const whorlT = whorlCount === 1 ? 0.5 : whorlIndex / (whorlCount - 1);
        const whorlStartY = clearY + whorlT * (top.y - clearY) * 0.56;
        for (let localIndex = 0; localIndex < branchesThisWhorl; localIndex += 1) {
          const attachmentOffset = (random() - 0.5) * recipe.branches.attachmentScatterM
            + (localIndex - (branchesThisWhorl - 1) * 0.5) * recipe.branches.attachmentScatterM * 0.08;
          const startY = THREE.MathUtils.clamp(
            whorlStartY + attachmentOffset,
            clearY - recipe.branches.attachmentScatterM * 0.35,
            top.y * 0.9,
          );
          const trunkT = Math.min(0.92, startY / top.y);
          const start = pointOnQuadratic(base, control, top, trunkT);
          const baseAzimuth = (localIndex / branchesThisWhorl) * Math.PI * 2
            + whorlIndex * 0.82 + trunkIndex * 0.47 + (random() - 0.5) * 0.28;
          let targetAzimuth = baseAzimuth;
          let bias = 0;
          if (bases.length > 1 && Math.abs(side) > 0.1) {
            targetAzimuth = side < 0 ? Math.PI : 0;
            bias = recipe.branches.outwardBias;
          } else if (bases.length > 2) {
            targetAzimuth = Math.sin(baseAzimuth) < 0 ? -Math.PI / 2 : Math.PI / 2;
            bias = recipe.branches.outwardBias * 0.24;
          }
          const azimuth = blendAngle(baseAzimuth, targetAzimuth, bias);
          const depthFactor = recipe.crown.depthM / recipe.crown.widthM;
          const radial = recipe.crown.widthM * 0.5 * recipe.branches.reach
            * (0.7 + random() * 0.24) * (1 + Math.abs(side) * recipe.crown.asymmetry * 0.45);
          const mainReach = radial * (0.64 + random() * 0.08);
          const node = new THREE.Vector3(
            start.x + Math.cos(azimuth) * mainReach + recipe.crown.offsetXM * (0.22 + whorlT * 0.14),
            Math.min(
              crownTop * 0.91,
              start.y + mainReach * (0.22 + recipe.branches.rise * 0.5)
                - mainReach * recipe.branches.droop * (1 - whorlT) * 0.34,
            ),
            start.z + Math.sin(azimuth) * mainReach * depthFactor,
          );
          const mainRadius = recipe.trunk.baseRadiusM * (0.31 - whorlT * 0.06);
          if (recipe.branches.weightSag > 0) {
            weightedLimb(
              barkGeometries,
              start,
              node,
              mainRadius,
              mainReach * (0.12 + recipe.branches.rise * 0.18),
              mainReach * (0.06 + recipe.branches.weightSag * (0.72 - whorlT * 0.16)),
              (random() - 0.5) * mainReach * 0.11,
            );
          } else {
            curvedLimb(
              barkGeometries,
              start,
              node,
              mainRadius,
              new THREE.Vector3(0, mainReach * (0.25 + recipe.branches.rise * 0.35), 0),
            );
          }

          for (let sprayIndex = 0; sprayIndex < recipe.branches.interiorSprays; sprayIndex += 1) {
            const spraySide = sprayIndex % 2 === 0 ? -1 : 1;
            const sprayAngle = azimuth + spraySide * (0.5 + random() * 0.25);
            const sprayReach = radial * (0.12 + random() * 0.06);
            const sprayStart = start.clone().lerp(
              node,
              0.34 + sprayIndex * 0.22 + random() * 0.05,
            );
            const sprayTip = new THREE.Vector3(
              sprayStart.x + Math.cos(sprayAngle) * sprayReach,
              Math.min(crownTop * 0.96, sprayStart.y + sprayReach * (0.24 + recipe.branches.rise * 0.2)),
              sprayStart.z + Math.sin(sprayAngle) * sprayReach * depthFactor,
            );
            curvedLimb(
              barkGeometries,
              sprayStart,
              sprayTip,
              mainRadius * 0.34,
              new THREE.Vector3(0, sprayReach * 0.16, 0),
              3,
            );
            foliageAnchors.push({ point: sprayTip, strength: 0.88, kind: 'interior' });
          }

          for (const forkSide of [-1, 1]) {
            const forkAngle = azimuth + forkSide * recipe.branches.forkSpread * (0.72 + random() * 0.5);
            const forkReach = radial * (0.3 + random() * 0.08);
            const tip = new THREE.Vector3(
              node.x + Math.cos(forkAngle) * forkReach,
              Math.min(crownTop * 0.97, node.y + forkReach * (0.2 + recipe.branches.rise * 0.3)),
              node.z + Math.sin(forkAngle) * forkReach * depthFactor,
            );
            if (recipe.branches.weightSag > 0) {
              weightedLimb(
                barkGeometries,
                node,
                tip,
                mainRadius * 0.48,
                forkReach * 0.06,
                forkReach * (0.03 + recipe.branches.weightSag * 0.42),
                forkSide * forkReach * 0.05,
                4,
              );
            } else {
              curvedLimb(
                barkGeometries,
                node,
                tip,
                mainRadius * 0.48,
                new THREE.Vector3(0, forkReach * 0.13, 0),
                3,
              );
            }
            const exposure = 0.86 + whorlT * 0.14 + Math.abs(side) * 0.08;
            foliageAnchors.push({ point: tip, strength: exposure, kind: 'primary' });
          }
        }
      }
    } else {
      for (let branchIndex = 0; branchIndex < totalPrimary; branchIndex += 1) {
        const fraction = totalPrimary === 1 ? 0.5 : branchIndex / (totalPrimary - 1);
        const startY = clearY + fraction * (top.y - clearY) * 0.76;
        const trunkT = Math.min(0.96, startY / top.y);
        const start = pointOnQuadratic(base, control, top, trunkT);
        const azimuth = (branchIndex / totalPrimary) * Math.PI * 2 + trunkIndex * 1.31 + (random() - 0.5) * 0.75;
        const radial = recipe.crown.widthM * 0.5 * recipe.branches.reach * (0.62 + random() * 0.36);
        const depthFactor = recipe.crown.depthM / recipe.crown.widthM;
        const end = new THREE.Vector3(
          recipe.crown.offsetXM + Math.cos(azimuth) * radial * (1 + side * recipe.crown.asymmetry),
          Math.min(crownTop * 0.97, startY + radial * recipe.branches.rise - radial * recipe.branches.droop * fraction),
          Math.sin(azimuth) * radial * depthFactor,
        );
        const bend = new THREE.Vector3(0, radial * (0.15 + recipe.branches.rise), 0);
        curvedLimb(barkGeometries, start, end, recipe.trunk.baseRadiusM * (0.34 - fraction * 0.12), bend);
        foliageAnchors.push({ point: end.clone(), strength: 1, kind: 'primary' });
      }
    }

    for (let lowerIndex = 0; lowerIndex < recipe.branches.lowerPerTrunk; lowerIndex += 1) {
      const stonePine = recipe.architecture === 'stone-pine-whorled';
      const startT = recipe.trunk.clearRatio * (stonePine ? 0.7 + lowerIndex * 0.07 : 0.8 + lowerIndex * 0.08);
      const start = pointOnQuadratic(base, control, top, startT);
      const direction = trunkIndex % 2 === 0 ? -1 : 1;
      const angle = direction * (0.4 + lowerIndex * 0.7) + (random() - 0.5) * 0.35;
      const reach = stonePine
        ? recipe.trunk.baseRadiusM * (1.4 + random() * 1.3)
        : recipe.crown.widthM * (0.25 + random() * 0.1);
      const end = new THREE.Vector3(
        start.x + Math.cos(angle) * reach,
        start.y + reach * (stonePine ? 0.04 : 0.12),
        start.z + Math.sin(angle) * reach * 0.5,
      );
      curvedLimb(
        barkGeometries,
        start,
        end,
        recipe.trunk.baseRadiusM * (stonePine ? 0.16 : 0.24),
        new THREE.Vector3(0, reach * (stonePine ? 0.05 : 0.2), 0),
        stonePine ? 2 : 4,
      );
      if (recipe.crown.includeLowerPads) {
        foliageAnchors.push({ point: end.clone(), strength: 0.68, kind: 'lower' });
      }
    }
  }

  const eligibleFoliageAnchors = leafControls.startIsExplicit
    ? foliageAnchors.filter((anchor) => {
        const crownT = (anchor.point.y - crownBase) / Math.max(0.001, crownTop - crownBase);
        return crownT >= leafControls.start;
      })
    : foliageAnchors;
  const supportedFoliageAnchors = eligibleFoliageAnchors.length
    ? eligibleFoliageAnchors
    : foliageAnchors;
  const requestedClusterCount = leafControls.countIsExplicit
    ? leafControls.count * Math.max(1, supportedFoliageAnchors.length)
    : recipe.crown.clusters;
  const clusterBase = makeIrregularCluster(recipe.seed ^ 0xa8f31);
  if (recipe.crown.coreFill > 0 && recipe.crown.foliageMode !== 'hybrid-cards') {
    for (let lobe = 0; lobe < 2; lobe += 1) {
      const direction = lobe === 0 ? -1 : 1;
      const geometry = makeIrregularCluster(recipe.seed ^ (0x91e7 + lobe * 971));
      const fill = recipe.crown.coreFill;
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(
          recipe.crown.offsetXM + direction * recipe.crown.widthM * 0.15,
          crownCentreY + (lobe === 0 ? 0.08 : -0.04) * recipe.crown.heightM,
          direction * recipe.crown.depthM * 0.025,
        ),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.04 * direction, 0.12 * direction, 0.03 * direction)),
        new THREE.Vector3(
          recipe.crown.widthM * (0.22 + fill * 0.05),
          recipe.crown.heightM * (0.22 + fill * 0.05),
          recipe.crown.depthM * (0.25 + fill * 0.05),
        ),
      );
      geometry.applyMatrix4(matrix);
      foliageGeometries.push(geometry);
    }
  }
  if (
    recipe.crown.coreFill > 0
    && recipe.crown.foliageMode === 'hybrid-cards'
    && recipe.crown.distributionMode !== 'branch-tip-pads'
  ) {
    // Fill the shared crown with more foliage cards, never a solid sphere.
    // The silhouette stays cohesive because cards overlap, while orbiting the
    // tree still reveals needles, gaps and the branch scaffold underneath.
    const coreClusters = Math.round(10 + recipe.crown.coreFill * 26);
    for (let index = 0; index < coreClusters; index += 1) {
      const angle = random() * Math.PI * 2;
      const radial = Math.sqrt(random()) * 0.62;
      const center = new THREE.Vector3(
        recipe.crown.offsetXM + Math.cos(angle) * recipe.crown.widthM * 0.36 * radial,
        crownCentreY + (random() - 0.5) * recipe.crown.heightM * 0.48,
        Math.sin(angle) * recipe.crown.depthM * 0.34 * radial,
      );
      const scale = variedLeafSize(recipe.crown.clusterScaleM * (0.72 + random() * 0.38), leafControls, random);
      for (let plane = 0; plane < cardPlaneCount; plane += 1) {
        addFoliageCard(
          foliageCardGeometries,
          center,
          scale,
          angle + leafControls.angleRadians + plane * Math.PI / Math.max(1, cardPlaneCount),
          (random() - 0.5) * 0.18,
          0.42 + random() * 0.24,
        );
      }
    }
  }
  for (let index = 0; index < requestedClusterCount; index += 1) {
    if (recipe.crown.foliageMode === 'hybrid-cards' && recipe.crown.distributionMode === 'branch-tip-pads') {
      // Terminal foliage pads: every cluster grows from a real limb endpoint.
      // Repeated clusters thicken the pad locally instead of interpolating an
      // unrelated volume across the branch scaffold.
      const anchor = supportedFoliageAnchors[index % supportedFoliageAnchors.length];
      const layer = Math.floor(index / supportedFoliageAnchors.length);
      const angle = random() * Math.PI * 2;
      const padRadius = recipe.crown.clusterScaleM
        * anchor.strength
        * (0.16 + Math.min(layer, 3) * 0.1 + random() * 0.16);
      const endpointY = anchor.point.y
        + recipe.crown.clusterScaleM * (0.2 + (random() - 0.5) * 0.24);
      let centerY;
      if (recipe.crown.terminalPadYMode === 'dome-profile') {
        const normalisedX = (anchor.point.x - recipe.crown.offsetXM) / (recipe.crown.widthM * 0.5);
        const normalisedZ = anchor.point.z / (recipe.crown.depthM * 0.5);
        const radius = Math.min(1, Math.hypot(normalisedX, normalisedZ));
        const arc = Math.sqrt(Math.max(0, 1 - radius * radius));
        const domeRatio = recipe.crown.domeEdgeRatio
          + (0.86 - recipe.crown.domeEdgeRatio) * arc;
        const domeY = crownBase + recipe.crown.heightM * domeRatio;
        centerY = THREE.MathUtils.lerp(endpointY, domeY, recipe.crown.domeStrength);
        centerY = THREE.MathUtils.clamp(
          centerY,
          crownBase + recipe.crown.clusterScaleM * 0.2,
          crownTop - recipe.crown.clusterScaleM * 0.32,
        );
      } else if (recipe.crown.terminalPadYMode === 'endpoint-relative') {
        centerY = Math.min(endpointY, crownTop - recipe.crown.clusterScaleM * 0.32);
      } else {
        centerY = THREE.MathUtils.clamp(
          endpointY,
          crownBase,
          crownTop - recipe.crown.clusterScaleM * 0.42,
        );
      }
      const center = new THREE.Vector3(
        anchor.point.x + Math.cos(angle) * padRadius,
        centerY,
        anchor.point.z + Math.sin(angle) * padRadius * 0.72,
      );
      const legacyScale = recipe.crown.clusterScaleM
        * anchor.strength
        * recipe.crown.terminalPadScale
        * (0.85 + random() * 0.2);
      const scale = variedLeafSize(legacyScale, leafControls, random);
      for (let plane = 0; plane < cardPlaneCount; plane += 1) {
        addFoliageCard(
          foliageCardGeometries,
          center,
          scale,
          angle + leafControls.angleRadians + plane * Math.PI / Math.max(1, cardPlaneCount),
          (random() - 0.5) * 0.12,
          anchor.kind === 'lower' ? 0.72 : 0.58 + random() * 0.34,
          recipe.crown.terminalPadAspect,
        );
      }
      if (!explicitBillboard) {
        addFoliageCard(
          foliageCardGeometries,
          center,
          scale * 0.92,
          angle + leafControls.angleRadians,
          (random() - 0.5) * 0.12,
          0.56 + random() * 0.24,
          recipe.crown.terminalPadAspect,
          'horizontal',
        );
      }
      continue;
    }
    const angle = random() * Math.PI * 2;
    const rimCluster = index < Math.ceil(requestedClusterCount * 0.18);
    const radial = rimCluster
      ? 0.76 + random() * 0.24
      : Math.pow(random(), 0.85 + recipe.crown.cohesion * 0.95);
    const verticalRaw = random() * 2 - 1;
    const vertical = Math.sign(verticalRaw) * Math.pow(Math.abs(verticalRaw), 1.45 - recipe.crown.flatness * 0.55);
    const ellipse = Math.sqrt(Math.max(0, 1 - vertical * vertical));
    const asymmetry = 1 + Math.cos(angle) * recipe.crown.asymmetry;
    const x = recipe.crown.offsetXM + Math.cos(angle) * recipe.crown.widthM * 0.5 * radial * ellipse * asymmetry;
    const z = Math.sin(angle) * recipe.crown.depthM * 0.5 * radial * ellipse;
    let y = crownCentreY + vertical * recipe.crown.heightM * 0.5;
    const underside = crownBase + recipe.crown.heightM * (0.02 + (1 - radial) * 0.08 * (1 - recipe.crown.flatness));
    y = Math.max(y, underside);
    y = Math.min(y, crownTop - recipe.crown.clusterScaleM * 0.12);

    const scale = variedLeafSize(recipe.crown.clusterScaleM * (0.72 + random() * 0.58), leafControls, random);
    if (recipe.crown.foliageMode === 'hybrid-cards') {
      for (let plane = 0; plane < cardPlaneCount; plane += 1) {
        addFoliageCard(
          foliageCardGeometries,
          new THREE.Vector3(x, y, z),
          scale * (0.92 + random() * 0.18),
          angle + leafControls.angleRadians + plane * Math.PI / Math.max(1, cardPlaneCount),
          (random() - 0.5) * 0.2,
          0.58 + random() * 0.38,
        );
      }
    } else {
      const geometry = clusterBase.clone();
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(random() * 0.4, random() * Math.PI, random() * 0.3)),
        new THREE.Vector3(scale * (1.05 + random() * 0.28), scale * (0.65 + random() * 0.25), scale * (0.78 + random() * 0.3)),
      );
      geometry.applyMatrix4(matrix);
      foliageGeometries.push(geometry);
    }
  }
  clusterBase.dispose();

  const barkGeometry = mergeGeometries(barkGeometries, false);
  let foliageGeometry = foliageGeometries.length ? mergeGeometries(foliageGeometries, false) : null;
  const foliageCardGeometry = foliageCardGeometries.length ? mergeGeometries(foliageCardGeometries, false) : null;
  if (!foliageGeometry && !foliageCardGeometry) {
    // Keep the runtime's stable wood + foliage mesh contract even when an
    // authored recipe deliberately requests zero leaves.
    foliageGeometry = new THREE.BufferGeometry();
    foliageGeometry.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  }
  barkGeometries.forEach((geometry) => geometry.dispose());
  foliageGeometries.forEach((geometry) => geometry.dispose());
  foliageCardGeometries.forEach((geometry) => geometry.dispose());
  barkGeometry.computeBoundingSphere();
  foliageGeometry?.computeBoundingSphere();
  foliageCardGeometry?.computeBoundingSphere();
  applyRoundedFoliageNormals(foliageCardGeometry, recipe);

  const barkMaterial = createTreeBarkMaterial(recipe, { roughness: 0.94 });
  const foliageMaterial = createTreeFoliageMaterial(recipe, {
    roughness: 0.9,
    useAlphaTexture: false,
  });
  const foliageCardMaterial = foliageCardGeometry ? createTreeFoliageMaterial(recipe) : null;
  const group = new THREE.Group();
  group.name = recipe.id;
  const bark = new THREE.Mesh(barkGeometry, barkMaterial);
  bark.name = `${recipe.id}-trunks-branches`;
  bark.castShadow = true;
  bark.receiveShadow = true;
  group.add(bark);
  if (foliageGeometry) {
    const foliage = new THREE.Mesh(foliageGeometry, foliageMaterial);
    foliage.name = `${recipe.id}-crown-core`;
    foliage.castShadow = true;
    foliage.receiveShadow = false;
    group.add(foliage);
  } else {
    foliageMaterial.dispose();
  }
  if (foliageCardGeometry) {
    const cards = new THREE.Mesh(foliageCardGeometry, foliageCardMaterial);
    cards.name = `${recipe.id}-foliage-cards`;
    cards.castShadow = true;
    cards.receiveShadow = false;
    group.add(cards);
  }
  group.userData = {
    treeArchitecture: recipe,
    activeControls: ezTreeTextureControlPaths(recipe),
    treeTextureControls: materialControls,
  };

  const geometries = [barkGeometry, foliageGeometry, foliageCardGeometry].filter(Boolean);
  const triangles = geometries.reduce((total, geometry) => {
    const count = geometry.index ? geometry.index.count : geometry.getAttribute('position').count;
    return total + count / 3;
  }, 0);
  return {
    group,
    recipe,
    triangles: Math.round(triangles),
    drawCalls: geometries.length,
    trunkTops,
    foliageAnchors,
  };
}
