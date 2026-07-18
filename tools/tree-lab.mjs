#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { SIGNATURE_PRESETS, cloneRecipe, normaliseRecipe, recipeSummary } from '../src/signature-tree-recipes.js';
import { TREE_CATEGORIES, TREE_PRESET_CATALOG, catalogEntry } from '../src/tree-catalog.js';
import { buildProceduralSignatureTree } from '../src/procedural-signature-tree.js';

const args = process.argv.slice(2);
const command = args.shift() ?? 'help';
const jsonOutput = args.includes('--json');
const positional = args.filter((argument) => !argument.startsWith('--'));

function print(value) {
  if (typeof value === 'string') process.stdout.write(`${value}\n`);
  else process.stdout.write(`${JSON.stringify(value, null, jsonOutput ? 2 : 2)}\n`);
}

function fail(message, details, code = 1) {
  const payload = { ok: false, error: message, ...(details ? { details } : {}) };
  if (jsonOutput) print(payload);
  else process.stderr.write(`tree-lab: ${message}${details ? `\n${JSON.stringify(details, null, 2)}` : ''}\n`);
  process.exit(code);
}

function disposeBuild(build) {
  build?.group.traverse((object) => {
    object.geometry?.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.filter(Boolean).forEach((material) => {
      material.map?.dispose();
      material.dispose();
    });
  });
}

function probeRecipe(inputRecipe) {
  const recipe = normaliseRecipe(cloneRecipe(inputRecipe));
  const build = buildProceduralSignatureTree(recipe);
  const userData = build.group.userData ?? {};
  const activeControls = build.activeControls ?? userData.activeControls ?? userData.consumedControls ?? [];
  const foliage = build.foliageStats ?? userData.foliageCoverage ?? {
    retainedTerminalPaths: build.foliageAnchors?.length ?? 0,
    sprayCount: null,
  };
  const structure = build.structureStats ?? userData.structureStats ?? null;
  const meshes = build.group.children.filter((object) => object.geometry).map((object) => {
    const geometry = object.geometry;
    const count = geometry.index ? geometry.index.count : geometry.getAttribute('position').count;
    return { name: object.name, triangles: Math.round(count / 3) };
  });
  const builderId = userData.builder
    ?? userData.familyBuilder
    ?? userData.eucalyptFamily
    ?? userData.family
    ?? recipe.architecture;
  const result = {
    builderId,
    familyProfile: userData.formProfile ?? userData.form ?? userData.eucalyptFamily ?? userData.family ?? null,
    triangles: build.triangles,
    drawCalls: build.drawCalls,
    meshes,
    activeControls,
    structure,
    foliage,
    warnings: [
      ...(build.triangles > 150000 ? [`Hero-cost asset: ${build.triangles.toLocaleString()} triangles; author a lower LOD before broad placement.`] : []),
      ...(activeControls.length === 0 ? ['Builder does not yet publish a machine-readable active-control contract.'] : []),
    ],
  };
  disposeBuild(build);
  return result;
}

function previewUrls(presetId) {
  const root = `/architecture.html?preset=${encodeURIComponent(presetId)}`;
  return {
    studio: root,
    front: `${root}&view=front`,
    side: `${root}&view=side`,
    top: `${root}&view=top`,
  };
}

function presetRecord(metadata) {
  const recipe = SIGNATURE_PRESETS[metadata.id];
  const summary = recipeSummary(recipe);
  let probe;
  let buildError = null;
  try {
    probe = probeRecipe(recipe);
  } catch (error) {
    buildError = error.message;
  }
  return {
    id: metadata.id,
    label: recipe.label,
    category: metadata.category,
    form: metadata.form,
    species: recipe.species,
    architecture: recipe.architecture,
    description: metadata.description,
    tags: metadata.tags,
    buildable: !buildError,
    supported: !buildError && metadata.reviewState !== 'signature-draft',
    acceptance: metadata.reviewState ?? 'experimental',
    buildError,
    summary,
    probe,
    previewUrls: previewUrls(metadata.id),
  };
}

function differences(before, after, prefix = '') {
  const changes = [];
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  for (const key of keys) {
    const path = prefix ? `${prefix}.${key}` : key;
    const left = before?.[key];
    const right = after?.[key];
    if (left && right && typeof left === 'object' && typeof right === 'object' && !Array.isArray(left) && !Array.isArray(right)) {
      changes.push(...differences(left, right, path));
    } else if (JSON.stringify(left) !== JSON.stringify(right)) {
      changes.push({ path, input: left, normalised: right });
    }
  }
  return changes;
}

async function parseRecipe(fileName) {
  if (!fileName) fail('A recipe JSON path is required.', null, 2);
  const absolutePath = resolve(process.cwd(), fileName);
  try {
    return { absolutePath, recipe: JSON.parse(await readFile(absolutePath, 'utf8')) };
  } catch (error) {
    fail(`Unable to read recipe: ${fileName}`, error.message);
  }
}

if (command === 'help' || command === '--help' || command === '-h') {
  print(`Tree Architecture Lab CLI

Usage:
  npm run tree -- catalog [--json]
  npm run tree -- show <preset-id> [--json]
  npm run tree -- validate <recipe.json> [--json]
  npm run tree -- new <preset-id> <output.json> [--json]
  npm run tree -- job <preset-id> [--json]

The CLI performs deterministic geometry probes but does not render. Use the supplied browser URLs for visual QA.`);
  process.exit(0);
}

if (command === 'catalog') {
  const records = TREE_PRESET_CATALOG.map(presetRecord);
  if (jsonOutput) print({ ok: true, categories: TREE_CATEGORIES, presets: records });
  else print(records.map((record) => `${record.id.padEnd(38)} ${record.form.padEnd(22)} ${record.summary.trunks}T  ${record.summary.heightM.toFixed(1)}m`).join('\n'));
  process.exit(0);
}

if (command === 'show') {
  const presetId = positional[0];
  const recipe = SIGNATURE_PRESETS[presetId];
  if (!recipe) fail(`Unknown preset: ${presetId}`, { available: Object.keys(SIGNATURE_PRESETS) }, 2);
  print({
    ok: true,
    metadata: catalogEntry(presetId),
    summary: recipeSummary(recipe),
    probe: probeRecipe(recipe),
    previewUrls: previewUrls(presetId),
    recipe,
  });
  process.exit(0);
}

if (command === 'validate') {
  const { absolutePath, recipe } = await parseRecipe(positional[0]);
  try {
    const normalised = normaliseRecipe(recipe);
    const changes = differences(recipe, normalised);
    const probe = probeRecipe(normalised);
    print({
      ok: true,
      file: absolutePath,
      valid: true,
      exact: changes.length === 0,
      changes,
      summary: recipeSummary(normalised),
      probe,
      normalised,
    });
  } catch (error) {
    fail('Recipe does not satisfy the required structure.', error.message);
  }
  process.exit(0);
}

if (command === 'new') {
  const [presetId, outputName] = positional;
  if (!SIGNATURE_PRESETS[presetId]) fail(`Unknown preset: ${presetId}`, null, 2);
  if (!outputName) fail('An output JSON path is required.', null, 2);
  const outputPath = resolve(process.cwd(), outputName);
  const recipe = cloneRecipe(SIGNATURE_PRESETS[presetId]);
  await writeFile(outputPath, `${JSON.stringify(recipe, null, 2)}\n`, { flag: 'wx' }).catch((error) => {
    fail(`Could not create ${outputName}. Existing files are never overwritten.`, error.message);
  });
  print({ ok: true, output: outputPath, presetId, recipeHashInput: recipe });
  process.exit(0);
}

if (command === 'job') {
  const presetId = positional[0];
  const recipe = SIGNATURE_PRESETS[presetId];
  const metadata = catalogEntry(presetId);
  if (!recipe || !metadata) fail(`Unknown preset: ${presetId}`, null, 2);
  print({
    ok: true,
    task: 'image-led-tree-authoring',
    presetId,
    species: recipe.species,
    architecture: recipe.architecture,
    evidenceRequired: {
      minimumIndependentImages: 3,
      views: ['front-or-signature', 'side-or-oblique', 'aerial-or-crown-footprint'],
      sourceUrlPerImage: true,
      licenceStatusPerImage: true,
      speciesConfidence: true,
    },
    acceptanceRenders: ['front', 'side', 'top'],
    baseline: { metadata, recipe },
    commands: {
      validate: 'npm run tree -- validate <recipe.json> --json',
      ...previewUrls(presetId),
    },
  });
  process.exit(0);
}

fail(`Unknown command: ${command}`, null, 2);
