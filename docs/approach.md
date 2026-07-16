# Investigation: course-specific signature trees

## Decision

Proceed with a staged **photo-derived 2.5D asset** workflow for landmark trees. Do not treat
single-image generation as measured 3D, do not replace the canonical tree record, and do not add
each landmark as a new species.

The recognisable asset and the gameplay truth serve different jobs:

| Concern | Authority |
|---|---|
| location, ground height | canonical course tree record |
| physical height, crown radius, footprint/collision | measured or operator-authored tree record |
| species and procedural fallback | existing closed species vocabulary |
| silhouette, colour, distinctive lean/branch profile | signature GLB |
| orientation toward the meaningful course view | explicit appearance yaw on the tree record |
| source ownership and transformation evidence | signature metadata record |

## Why 2.5D is the first production candidate

| Route | Signature view | Other angles | Capture burden | Runtime fit | Recommendation |
|---|---:|---:|---:|---:|---|
| ordinary species archetype | low | good | none | excellent | fallback only |
| crossed photo billboard | high | fair | one photo | excellent | lowest-cost LOD |
| silhouette extrusion/layers | high | fair–good near authored view | one photo + height | good | prototype and first candidate |
| artist-built model | excellent | excellent | reference set + modelling | good | premium landmark |
| photogrammetry/NeRF/splats | excellent with enough capture | excellent | controlled multi-view capture | mixed | separate later investigation |
| generative single-image 3D | variable | invented | one photo | variable | never auto-publish as measured truth |

Trees contain fine leaves, wind motion, transparency and self-occlusion. Those are particularly
unforgiving for single-view reconstruction. At golf-course camera distances, retaining the key
silhouette and colour usually contributes more recognition per byte than fabricating hidden
branches.

## Proposed production pipeline

### 1. Select and capture

- Choose only course-defining trees: aiming marks, forced-carry obstacles, tee frames, approach
  landmarks, or historically named specimens.
- Capture the exact view golfers recognise and record camera bearing relative to course north.
- Include a scale source: measured height, surveyed crown, known nearby object, or operator value
  explicitly labelled as such.
- Record source rights before processing. A photograph with unclear rights does not enter the
  pipeline.

### 2. Segment

- Produce a reviewed RGBA cut-out at 1–2K, retaining meaningful canopy gaps.
- Keep the source image hash and the final cut-out hash.
- Store the mask confidence/review state. The lab's corner-colour method is preview-only.

### 3. Build representations

- Near: shallow silhouette extrusion or 3–5 angled layers, authored in metres with base at Y=0.
- Far: one or two crossed alpha cards using the same reviewed cut-out.
- Optional premium: reviewed multi-view model for trees visible from all sides.
- Preserve a procedural species fallback for loading, rights, or validation failure.

### 4. Calibrate

- Scale visual height from the canonical record; do not copy a guessed height back into that
  record.
- Derive texture width from the photo silhouette, then compare it with measured crown radius.
  Flag disagreements rather than silently changing either value.
- Author yaw so the signature plane faces the known tee/approach bearing. Random yaw is invalid for
  a landmark appearance.

### 5. Package

- GLB carries visual geometry, material, texture and minimal `asset.extras` metadata.
- JSON evidence record carries course slug, tree record ID, hashes, rights, capture bearing,
  extraction method, dimensions, review verdict and GLB path/catalog ID.
- Course data points to the asset by stable ID. It never persists a physical URL.

### 6. Render downstream

The downstream adapter should resolve the optional appearance ID once, validate the asset, and
fall back to the existing procedural archetype on every failure path. The existing tree record
continues to drive placement, scaling, selection, editing, shot interaction and save semantics.

Signature assets should batch separately from procedural `(species, variant)` buckets. If the GLB
is a single compatible mesh/material pair it can use `InstancedMesh` for repeated landmarks; a
unique landmark can remain a regular mesh without affecting the rest of the forest.

## Acceptance gates

An asset is publishable only when all relevant gates pass:

- **Identity:** reviewed side-by-side from the authored gameplay camera, not just in an orbit
  viewer.
- **Orientation:** authored course yaw reproduces the recognisable source view.
- **Scale:** height agrees with the canonical record; crown disagreement is surfaced.
- **Integrity:** base is Y=0, metre scale is declared, bounds are finite, no NaNs, texture alpha is
  present, GLB validates.
- **Performance:** near and far representations have measured triangle, texture-memory and draw-call
  costs on the entry-level target device.
- **Fallback:** missing/corrupt/unlicensed assets visibly fall back to the canonical species tree;
  no tree record disappears.
- **Provenance:** course, record ID, source/cut-out hashes and usage rights are complete.
- **Freshness:** changing source bytes, cut-out, geometry or calibration changes the asset version
  or content hash.

## Prototype gaps before integration

1. Replace preview background removal with a reviewed segmentation step that preserves internal
   canopy gaps. The current row-envelope geometry preserves the outside silhouette only; the alpha
   texture retains internal gaps in signature-facing surfaces.
2. Test GLB export against the downstream loader and asset validator without changing downstream
   code.
3. Measure appearance from the real gameplay camera at near/mid/far distances.
4. Decide and ratify the optional tree-record appearance schema.
5. Define per-course AssetCatalog storage, validation and publication for the GLB and evidence JSON.
6. Add a golden set: at least one broad gum, narrow pine/casuarina, palm and irregular leaning tree,
   with bad-background and partial-crop failure cases.

