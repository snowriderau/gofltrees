import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import './styles.css';
import './catalog.css';
import { buildProceduralSignatureTree } from './procedural-signature-tree.js';
import { SIGNATURE_PRESETS, cloneRecipe } from './signature-tree-recipes.js';
import { TREE_CATEGORIES, TREE_PRESET_CATALOG, catalogEntry } from './tree-catalog.js';

const byId = (id) => document.getElementById(id);
const categoryLabel = (categoryId) => TREE_CATEGORIES.find((category) => category.id === categoryId)?.label ?? categoryId;
const ACCEPTED_PRESETS = new Set([
  'bonnie-doon-h4-twin-umbrella',
  'bonnie-doon-h12-triple-umbrella',
]);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x141b15);
scene.fog = new THREE.FogExp2(0x141b15, 0.008);

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 300);
const viewer = byId('catalogViewer');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
viewer.append(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minDistance = 7;
controls.maxDistance = 100;
controls.maxPolarAngle = Math.PI * 0.495;

scene.add(new THREE.HemisphereLight(0xdce7d4, 0x263125, 2.2));
const sun = new THREE.DirectionalLight(0xffe9be, 3.2);
sun.position.set(-22, 34, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -28;
sun.shadow.camera.right = 28;
sun.shadow.camera.top = 35;
sun.shadow.camera.bottom = -8;
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(75, 96),
  new THREE.MeshStandardMaterial({ color: 0x2b4126, roughness: 0.98 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

let selectedPresetId = new URLSearchParams(location.search).get('preset');
if (!SIGNATURE_PRESETS[selectedPresetId]) selectedPresetId = 'bonnie-doon-h12-triple-umbrella';
let activeCategory = 'all';
let currentBuild = null;

function disposeBuild(build) {
  if (!build) return;
  scene.remove(build.group);
  build.group.traverse((object) => {
    object.geometry?.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.filter(Boolean).forEach((material) => {
      material.map?.dispose();
      material.dispose();
    });
  });
}

function selectPreset(presetId, updateHistory = true) {
  const recipe = cloneRecipe(SIGNATURE_PRESETS[presetId]);
  const metadata = catalogEntry(presetId);
  if (!recipe || !metadata) return;
  selectedPresetId = presetId;
  const nextBuild = buildProceduralSignatureTree(recipe);
  disposeBuild(currentBuild);
  currentBuild = nextBuild;
  scene.add(currentBuild.group);

  controls.target.set(recipe.crown.offsetXM * 0.18, recipe.heightM * 0.5, 0);
  camera.position.set(
    recipe.crown.offsetXM + recipe.heightM * 1.22,
    recipe.heightM * 0.78,
    recipe.heightM * 1.45,
  );
  controls.update();

  byId('previewCategory').textContent = categoryLabel(metadata.category);
  byId('previewTitle').textContent = recipe.label;
  byId('previewDescription').textContent = metadata.description;
  byId('previewStructure').textContent = `${recipe.trunk.count} ${recipe.trunk.count === 1 ? 'trunk' : 'trunks'} · ${recipe.branches.whorls} whorls`;
  byId('previewEnvelope').textContent = `${recipe.crown.widthM.toFixed(1)} × ${recipe.crown.depthM.toFixed(1)} m crown`;
  byId('previewGeometry').textContent = `${currentBuild.triangles.toLocaleString()} tri · ${currentBuild.drawCalls} calls`;
  const speciesParts = recipe.species.split('-');
  byId('heroSpecies').textContent = speciesParts
    .map((part, index) => index === 0 ? `${part[0].toUpperCase()}${part.slice(1)}` : part)
    .join(' ');
  byId('heroEdit').href = `/architecture.html?preset=${encodeURIComponent(presetId)}`;
  const tags = byId('previewTags');
  tags.replaceChildren(...metadata.tags.map((tag) => Object.assign(document.createElement('span'), { textContent: tag })));
  document.querySelectorAll('.preset-card').forEach((card) => card.classList.toggle('selected', card.dataset.presetId === presetId));
  if (updateHistory) history.replaceState(null, '', `/?preset=${encodeURIComponent(presetId)}`);
}

function createPresetCard(metadata) {
  const recipe = SIGNATURE_PRESETS[metadata.id];
  const card = document.createElement('article');
  card.className = 'preset-card';
  card.dataset.presetId = metadata.id;
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  card.setAttribute('aria-label', `Preview ${recipe.label}`);

  const media = document.createElement('div');
  media.className = metadata.reference ? 'preset-media has-reference' : 'preset-media generated-form';
  if (metadata.reference) {
    const image = document.createElement('img');
    image.src = metadata.reference;
    image.alt = metadata.referenceTarget ?? '';
    image.addEventListener('error', () => {
      image.remove();
      media.classList.remove('has-reference');
      media.classList.add('generated-form');
      const crown = document.createElement('span');
      crown.className = 'generated-crown';
      crown.style.setProperty('--crown-width', `${Math.min(88, 46 + recipe.crown.widthM * 2)}%`);
      crown.style.setProperty('--crown-shift', `${recipe.crown.offsetXM * 3}px`);
      const trunks = document.createElement('span');
      trunks.className = 'generated-trunks';
      trunks.dataset.count = recipe.trunk.count;
      media.prepend(crown, trunks);
    }, { once: true });
    if (metadata.referenceCrop?.scale) {
      image.style.transform = `scale(${metadata.referenceCrop.scale})`;
      const [focusX, focusY] = metadata.referenceCrop.focus ?? [0.5, 0.5];
      image.style.transformOrigin = metadata.referenceCrop.origin ?? `${focusX * 100}% ${focusY * 100}%`;
    }
    media.append(image);
  } else {
    const crown = document.createElement('span');
    crown.className = 'generated-crown';
    crown.style.setProperty('--crown-width', `${Math.min(88, 46 + recipe.crown.widthM * 2)}%`);
    crown.style.setProperty('--crown-shift', `${recipe.crown.offsetXM * 3}px`);
    const trunks = document.createElement('span');
    trunks.className = 'generated-trunks';
    trunks.dataset.count = recipe.trunk.count;
    media.append(crown, trunks);
  }
  const badge = document.createElement('span');
  badge.className = 'preset-category-badge';
  badge.textContent = categoryLabel(metadata.category);
  media.append(badge);
  const qualityBadge = document.createElement('span');
  const accepted = ACCEPTED_PRESETS.has(metadata.id);
  const signatureDraft = metadata.reviewState === 'signature-draft';
  qualityBadge.className = `preset-quality-badge ${accepted ? 'accepted' : 'experimental'}`;
  qualityBadge.textContent = accepted ? 'Accepted' : (signatureDraft ? 'Signature draft' : 'Experimental');
  media.append(qualityBadge);

  const body = document.createElement('div');
  body.className = 'preset-card-body';
  const form = document.createElement('span');
  form.className = 'preset-form';
  form.textContent = `${metadata.form} · ${metadata.maturity}`;
  const title = document.createElement('h3');
  title.textContent = recipe.label;
  const description = document.createElement('p');
  description.textContent = metadata.description;
  const stats = document.createElement('div');
  stats.className = 'preset-card-stats';
  stats.innerHTML = `<span>${recipe.trunk.count}T</span><span>${recipe.heightM.toFixed(1)}m high</span><span>${recipe.crown.widthM.toFixed(1)}m crown</span>`;
  const action = document.createElement('a');
  action.href = `/architecture.html?preset=${encodeURIComponent(metadata.id)}`;
  action.textContent = 'Open in studio →';
  action.addEventListener('click', (event) => event.stopPropagation());
  body.append(form, title, description, stats, action);
  card.append(media, body);
  const choose = () => selectPreset(metadata.id);
  card.addEventListener('click', choose);
  card.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      choose();
    }
  });
  return card;
}

function renderCatalog() {
  const query = byId('catalogSearch').value.trim().toLowerCase();
  const entries = TREE_PRESET_CATALOG.filter((metadata) => {
    if (activeCategory !== 'all' && metadata.category !== activeCategory) return false;
    const recipe = SIGNATURE_PRESETS[metadata.id];
    return !query || [recipe.label, metadata.form, metadata.description, ...metadata.tags]
      .join(' ').toLowerCase().includes(query);
  });
  const grid = byId('presetGrid');
  grid.replaceChildren(...entries.map(createPresetCard));
  if (!entries.length) {
    const empty = document.createElement('p');
    empty.className = 'catalog-empty';
    empty.textContent = 'No procedural presets match that search yet.';
    grid.append(empty);
  }
  document.querySelectorAll('.preset-card').forEach((card) => card.classList.toggle('selected', card.dataset.presetId === selectedPresetId));
}

function renderCategoryFilters() {
  const container = byId('categoryFilters');
  for (const category of TREE_CATEGORIES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = category.label;
    button.classList.toggle('active', category.id === activeCategory);
    button.addEventListener('click', () => {
      activeCategory = category.id;
      container.querySelectorAll('button').forEach((candidate) => candidate.classList.toggle('active', candidate === button));
      byId('categoryDescription').textContent = category.description;
      renderCatalog();
    });
    container.append(button);
  }
  byId('categoryDescription').textContent = TREE_CATEGORIES[0].description;
}

function resize() {
  const width = viewer.clientWidth;
  const height = viewer.clientHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / Math.max(height, 1);
  camera.updateProjectionMatrix();
}

byId('presetCount').textContent = String(TREE_PRESET_CATALOG.length);
byId('catalogSearch').addEventListener('input', renderCatalog);
renderCategoryFilters();
renderCatalog();
selectPreset(selectedPresetId, false);
new ResizeObserver(resize).observe(viewer);
resize();
renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});
