---
name: tree-architecture-lab
description: Operate the Tree Architecture Lab to research real tree specimens, turn photographs into calibrated image-derived assets, author or modify deterministic procedural tree recipes, create species/form baselines, validate recipe JSON, render front/side/top comparisons, track iterations, and export GLB or editable recipe artifacts. Use for tree reference analysis, golf-course tree assets, procedural tree generation, foliage and branch tuning, preset catalog work, or photo-to-tree requests in this repository.
---

# Tree Architecture Lab

Use the repository as a standalone authoring tool. Keep FairwayFinda downstream code out of scope.

## Orient

Run these before editing:

```bash
npm run tree -- catalog --json
```

After selecting a baseline, run `npm run tree -- show <preset-id> --json`. Its probe is the live family contract; do not infer implemented behavior from the shared schema.

Use the browser surfaces:

- `/` for catalog selection and live preview.
- `/architecture.html?preset=<id>` for procedural editing and iteration history.
- `/image-lab.html` for photo-derived 2.5D extraction.

Read [references/photo-to-tree.md](references/photo-to-tree.md) for any image-led job. Read [references/recipe-schema.md](references/recipe-schema.md) before editing recipe fields. Read [references/qa-gates.md](references/qa-gates.md) before accepting or publishing a baseline. Use [`docs/guided-tree-matching.md`](../../../docs/guided-tree-matching.md) as the canonical measurement-to-render loop, [`docs/qwen-visual-brief.md`](../../../docs/qwen-visual-brief.md) for a local vision model, and [`docs/v1-family-control-mapping.md`](../../../docs/v1-family-control-mapping.md) only for family semantics verified against the current renderer.

## Choose the workflow

Use procedural architecture when the tree must work from several viewing directions and its trunk, limbs, crown depth or species habit define it.

Use image-derived extraction when one controlled silhouette is the asset truth, rear geometry is unknowable, or a reviewed cutout is more valuable than an invented branch system.

Use both when a photograph supplies measurements and silhouette targets for a procedural tree. Do not merge the two representations silently.

## Research a real species or landmark

1. Collect at least three independent mature whole-tree references: front/signature, side/oblique, and aerial/crown footprint where obtainable.
2. Prefer golf-course specimens. Use botanical gardens, arboreta and authoritative flora sources to confirm traits.
3. Record direct source pages, access date and licence status. Treat Google Images as discovery only.
4. Separate species confidence from visible architecture. Mark ambiguous identification explicitly.
5. Normalize visible dimensions by total tree height. Record crown and fork ratios, trace silhouette-defining axes as ordered image paths, locate the largest openings, and state occluded or unsupported structure.
6. Decide whether an existing architecture family can represent the evidence. Never relabel a Stone Pine recipe as an Eucalyptus approximation.

Use `.codex/agents/tree-reference-researcher.md` for parallel research packages.

## Author a procedural recipe

1. Inspect the candidate baseline and its implemented paths:

   ```bash
   npm run tree -- show <preset-id> --json
   ```

2. Create a non-overwriting copy:

   ```bash
   npm run tree -- new <preset-id> <output.recipe.json> --json
   ```

3. Keep the seed fixed and patch only `probe.activeControls`. Change layers in this order: dimensions, trunk/crown transition, primary traced scaffold, crown openings, branch-supported foliage, leaf packet, materials.
4. Validate after each meaningful change and inspect the returned probe:

   ```bash
   npm run tree -- validate <output.recipe.json> --json
   ```

5. Render fixed front, side/oblique and top cameras. Compare measurements, traced axes and openings, name the earliest mismatch, and change one related control group.
6. Save a new iteration with a specific visual hypothesis. Preserve accepted historical revisions.
7. Run `npm test` and `npm run build` after integrating a preset or changing source/catalog behavior.

Use `.codex/agents/tree-recipe-author.md` for recipe work and `.codex/agents/tree-visual-qa.md` for independent acceptance.

## Extract a photo-derived asset

1. Prefer a transparent, rights-cleared PNG. Use JPEG/WebP corner-colour removal only as a preview aid.
2. Open `/image-lab.html`, upload the image and choose alpha or background extraction.
3. Adjust tolerance until branches remain connected without retaining the sky or turf halo.
4. Enter measured or defensible height, authored depth, parallax layers and signature yaw.
5. Review foreground coverage, contour complexity and the orbit preview.
6. Export GLB and metadata together. The metadata records what is measured, authored and unknown.

Do not describe a one-view extraction as a full 3D reconstruction.

## Publish catalog entries

Add a catalog entry only when its recipe exists and passes three-view QA. Keep course landmarks under `course-landmark` and reusable species/forms under `reusable-form`. Add unsupported species to a roadmap or evidence package, not the selectable preset list.

Run:

```bash
npm run tree -- catalog --json
npm test
npm run build
```

## Preserve licensing boundaries

Do not commit discovered reference images without explicit compatible reuse rights. Store research URLs and observations. Course-owner images require publication approval before an open-source release.
