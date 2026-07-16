import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

import './styles.css';
import {
  applyMaskToImage,
  contourToWorld,
  createForegroundMask,
  extractSilhouette,
} from './image-to-tree.js';

const byId = (id) => document.getElementById(id);
const viewer = byId('viewer');
const status = byId('status');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x182019);
scene.fog = new THREE.FogExp2(0x182019, 0.011);

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
camera.position.set(26, 14, 30);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
viewer.append(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 8, 0);
controls.minDistance = 7;
controls.maxDistance = 90;
controls.maxPolarAngle = Math.PI * 0.49;

scene.add(new THREE.HemisphereLight(0xdde7d0, 0x283126, 2.2));
const sun = new THREE.DirectionalLight(0xffedc3, 3.1);
sun.position.set(-18, 30, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -25;
sun.shadow.camera.right = 25;
sun.shadow.camera.top = 30;
sun.shadow.camera.bottom = -8;
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(70, 96),
  new THREE.MeshStandardMaterial({ color: 0x273c24, roughness: 0.96, metalness: 0 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const grid = new THREE.GridHelper(80, 80, 0x65795d, 0x364132);
grid.position.y = 0.015;
grid.material.opacity = 0.22;
grid.material.transparent = true;
scene.add(grid);

let sourceCanvas = createReferenceTree();
let sourceName = 'Built-in reference';
let treeAsset = null;
let latestMetadata = null;
let rebuildTimer = null;

function setStatus(message, isError = false) {
  status.textContent = message;
  status.classList.toggle('error', isError);
}

function createReferenceTree() {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 960;
  const context = canvas.getContext('2d');
  context.clearRect(0, 0, canvas.width, canvas.height);

  const trunk = context.createLinearGradient(285, 0, 420, 0);
  trunk.addColorStop(0, '#665845');
  trunk.addColorStop(0.5, '#b7aa91');
  trunk.addColorStop(1, '#71624d');
  context.strokeStyle = trunk;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.lineWidth = 64;
  context.beginPath();
  context.moveTo(340, 925);
  context.bezierCurveTo(315, 700, 390, 555, 350, 330);
  context.stroke();

  context.lineWidth = 27;
  const branches = [
    [360, 520, 470, 350, 585, 290],
    [350, 600, 225, 465, 118, 420],
    [355, 420, 285, 300, 205, 240],
    [365, 470, 445, 390, 485, 250],
  ];
  for (const [x1, y1, cx, cy, x2, y2] of branches) {
    context.beginPath();
    context.moveTo(x1, y1);
    context.quadraticCurveTo(cx, cy, x2, y2);
    context.stroke();
  }

  const leafClusters = [
    [160, 330, 175, 120], [270, 235, 185, 145], [430, 220, 205, 145],
    [565, 310, 145, 115], [485, 410, 175, 105], [240, 435, 190, 115],
    [105, 455, 120, 92], [370, 335, 220, 135],
  ];
  for (let index = 0; index < leafClusters.length; index += 1) {
    const [x, y, rx, ry] = leafClusters[index];
    const gradient = context.createRadialGradient(x - rx * 0.22, y - ry * 0.3, 8, x, y, rx);
    gradient.addColorStop(0, index % 2 ? '#a2ad72' : '#92a268');
    gradient.addColorStop(0.55, index % 2 ? '#687b50' : '#607349');
    gradient.addColorStop(1, '#40533a');
    context.fillStyle = gradient;
    context.beginPath();
    context.ellipse(x, y, rx, ry, -0.15 + index * 0.04, 0, Math.PI * 2);
    context.fill();
  }
  return canvas;
}

function canvasImageData(canvas) {
  return canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
}

async function sha256(imageData) {
  if (!crypto?.subtle) return 'unavailable';
  const digest = await crypto.subtle.digest('SHA-256', imageData.data);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function disposeAsset(asset) {
  if (!asset) return;
  scene.remove(asset);
  const geometries = new Set();
  const materials = new Set();
  asset.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
    objectMaterials.filter(Boolean).forEach((material) => materials.add(material));
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => {
    material.map?.dispose();
    material.dispose();
  });
}

function cropCutout(imageData, mask, bounds) {
  const masked = applyMaskToImage(imageData, mask);
  const full = document.createElement('canvas');
  full.width = imageData.width;
  full.height = imageData.height;
  full.getContext('2d').putImageData(masked, 0, 0);
  const crop = document.createElement('canvas');
  crop.width = bounds.width;
  crop.height = bounds.height;
  crop.getContext('2d').drawImage(
    full,
    bounds.minX, bounds.minY, bounds.width, bounds.height,
    0, 0, bounds.width, bounds.height,
  );
  return crop;
}

function updateUvs(geometry, worldWidth, worldHeight) {
  const positions = geometry.getAttribute('position');
  const uvs = geometry.getAttribute('uv');
  for (let index = 0; index < positions.count; index += 1) {
    uvs.setXY(
      index,
      THREE.MathUtils.clamp(positions.getX(index) / worldWidth + 0.5, 0, 1),
      THREE.MathUtils.clamp(positions.getY(index) / worldHeight, 0, 1),
    );
  }
  uvs.needsUpdate = true;
}

async function rebuild() {
  try {
    setStatus('Extracting silhouette and rebuilding asset…');
    const imageData = canvasImageData(sourceCanvas);
    const mode = byId('maskMode').value;
    const tolerance = Number(byId('tolerance').value);
    const heightM = Number(byId('heightM').value);
    const depthM = Number(byId('depthM').value);
    const layers = Number(byId('layers').value);
    const yawDeg = Number(byId('yawDeg').value);
    const assetId = byId('assetId').value.trim() || 'untitled-signature-tree';

    const extraction = createForegroundMask(imageData, { mode, tolerance });
    const silhouette = extractSilhouette(extraction.mask, imageData.width, imageData.height);
    const worldContour = contourToWorld(silhouette.contour, silhouette.bounds, heightM);
    const worldWidth = (silhouette.bounds.width / silhouette.bounds.height) * heightM;
    const cutout = cropCutout(imageData, extraction.mask, silhouette.bounds);

    const shape = new THREE.Shape(worldContour.map(({ x, y }) => new THREE.Vector2(x, y)));
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.08, depthM / layers),
      bevelEnabled: true,
      bevelSegments: 1,
      bevelSize: Math.min(0.09, depthM * 0.04),
      bevelThickness: Math.min(0.09, depthM * 0.04),
      curveSegments: 2,
      steps: 1,
    });
    geometry.translate(0, 0, -Math.max(0.08, depthM / layers) / 2);
    updateUvs(geometry, worldWidth, heightM);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const texture = new THREE.CanvasTexture(cutout);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const faceMaterial = new THREE.MeshStandardMaterial({
      map: texture,
      transparent: true,
      alphaTest: 0.18,
      roughness: 0.88,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    const edgeMaterial = new THREE.MeshStandardMaterial({
      color: 0x536143,
      roughness: 0.96,
      metalness: 0,
      side: THREE.DoubleSide,
    });

    const group = new THREE.Group();
    group.name = assetId;
    const spreadDeg = layers === 1 ? 0 : Math.min(34, 84 / (layers - 1));
    for (let index = 0; index < layers; index += 1) {
      const mesh = new THREE.Mesh(geometry, [faceMaterial, edgeMaterial]);
      mesh.name = `${assetId}-layer-${index + 1}`;
      mesh.rotation.y = THREE.MathUtils.degToRad((index - (layers - 1) / 2) * spreadDeg);
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      group.add(mesh);
    }
    group.rotation.y = THREE.MathUtils.degToRad(yawDeg);
    group.userData = {
      signatureTree: {
        schema: 'ff-signature-tree',
        schemaVersion: 1,
        assetId,
        heightM,
        crownWidthM: Number(worldWidth.toFixed(3)),
        authoredDepthM: depthM,
        signatureViewYawDeg: yawDeg,
      },
    };

    disposeAsset(treeAsset);
    treeAsset = group;
    scene.add(treeAsset);

    const hash = await sha256(imageData);
    const trianglesPerLayer = geometry.index ? geometry.index.count / 3 : geometry.getAttribute('position').count / 3;
    const triangles = Math.round(trianglesPerLayer * layers);
    latestMetadata = {
      schema: 'ff-signature-tree',
      schemaVersion: 1,
      assetId,
      assetClass: 'course-specific',
      courseSlug: null,
      treeRecordId: null,
      source: {
        fileName: sourceName,
        sha256: hash,
        rights: { holder: null, kind: null, acquiredAt: null },
        capture: { signatureViewYawDeg: yawDeg, notes: null },
      },
      dimensions: {
        heightM,
        crownWidthM: Number(worldWidth.toFixed(3)),
        authoredDepthM: depthM,
      },
      rendering: {
        format: 'glb',
        representation: 'photo-silhouette-extrusion',
        parallaxLayers: layers,
        recommendedViewOffsetDeg: 45,
        triangles,
        threeRevision: THREE.REVISION,
      },
      extraction: {
        method: extraction.usedAlpha ? 'source-alpha' : 'corner-colour-preview',
        tolerance,
        foregroundCoverage: Number(silhouette.coverage.toFixed(5)),
        contourPoints: silhouette.contour.length,
        backgroundRgb: extraction.background,
      },
      collision: {
        source: 'explicit-tree-record',
        note: 'Do not derive gameplay collision or tree location from this visual asset.',
      },
    };

    byId('hudAsset').textContent = assetId;
    byId('hudGeometry').textContent = `${layers} layer${layers === 1 ? '' : 's'} · ${triangles.toLocaleString()} tri`;
    byId('hudSource').textContent = sourceName;
    byId('metricWidth').textContent = `${worldWidth.toFixed(1)} m`;
    byId('metricCoverage').textContent = `${(silhouette.coverage * 100).toFixed(1)}%`;
    byId('metricPoints').textContent = String(silhouette.contour.length);
    byId('metricTriangles').textContent = triangles.toLocaleString();
    byId('metricHash').textContent = hash.slice(0, 12);
    setStatus(extraction.usedAlpha
      ? 'Ready · source transparency used · orbit to check the authored viewing range.'
      : 'Preview ready · corner-colour background removal is approximate; use a reviewed cut-out for production.');
  } catch (error) {
    console.error(error);
    setStatus(error.message, true);
  }
}

function scheduleRebuild() {
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(rebuild, 80);
}

function download(data, name, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

byId('referenceFile').addEventListener('change', async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  try {
    const bitmap = await createImageBitmap(file);
    const maximum = 1400;
    const scale = Math.min(1, maximum / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    sourceCanvas = canvas;
    sourceName = file.name;
    await rebuild();
  } catch (error) {
    setStatus(`Could not read ${file.name}: ${error.message}`, true);
  }
});

for (const id of ['assetId', 'maskMode', 'tolerance', 'heightM', 'depthM', 'layers', 'yawDeg']) {
  byId(id).addEventListener('input', () => {
    byId('toleranceOut').value = byId('tolerance').value;
    byId('layersOut').value = byId('layers').value;
    scheduleRebuild();
  });
}

byId('exportGlb').addEventListener('click', async () => {
  if (!treeAsset) return;
  try {
    setStatus('Encoding binary glTF…');
    const result = await new GLTFExporter().parseAsync(treeAsset, {
      binary: true,
      onlyVisible: true,
      maxTextureSize: 2048,
      includeCustomExtensions: true,
    });
    download(result, `${latestMetadata.assetId}.glb`, 'model/gltf-binary');
    setStatus('GLB exported. Keep its metadata JSON beside it as the evidence record.');
  } catch (error) {
    setStatus(`GLB export failed: ${error.message}`, true);
  }
});

byId('exportMeta').addEventListener('click', () => {
  if (!latestMetadata) return;
  download(`${JSON.stringify(latestMetadata, null, 2)}\n`, `${latestMetadata.assetId}.json`, 'application/json');
});

function resize() {
  const width = viewer.clientWidth;
  const height = viewer.clientHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / Math.max(1, height);
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(viewer);

renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});

resize();
rebuild();

