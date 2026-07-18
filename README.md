# Tree Architecture Lab

A standalone Three.js toolkit for designing memorable course trees as compact, deterministic
recipes. It contains a live preset library, a procedural architecture editor, an image-derived
signature-view workflow, iteration tracking, and GLB/JSON export.

The core lab is intentionally product-neutral. FairwayFinda is a possible downstream consumer,
not a dependency of the generator or its catalog.

## Surfaces

- `/` — visual preset library and standalone front door.
- `/architecture.html` — procedural trunk, weighted-limb, crown and foliage authoring.
- `/image-lab.html` — calibrated 2.5D assets derived from reviewed tree imagery.

The catalog separates accepted landmarks from family builders that are still under visual review:

- **Accepted landmarks:** Bonnie Doon H4 twin umbrella and H12 triple umbrella.
- **Dedicated family builders:** Stone Pine, Eucalypt/Spotted Gum, Cottonwood, Oak/live oak,
  Smooth-barked Apple, Moreton Bay Fig, Monterey Cypress and Scots Pine.
- **Current status:** non-Bonnie families have deterministic structural and control-contract tests,
  but remain experimental until their cropped-reference front/side/top review passes.
- **Image-derived workflow:** trees better represented by a controlled signature image than by
  invented procedural structure.

Every procedural catalog card resolves to a real editable recipe. Categories do not advertise
species or forms the current generator cannot produce.

## Run locally

```bash
npm install
npm run dev
```

Production checks:

```bash
npm test
npm run build
```

The development server prints its local URL. The currently shared lab instance is intentionally
kept on the isolated `55273` port; do not reuse a downstream application's port allocation.

## From photographs to an editable tree

The lab treats photographs as evidence, not as a magic one-click reconstruction. A useful result
comes from separating what the images prove from what the artist must author.

1. **Collect the views.** Start with a whole-tree signature view, then find a side or oblique view
   and an aerial/crown-footprint view where possible. A foliage close-up can guide leaf character,
   but it cannot establish overall proportions.
2. **Record provenance.** Keep the direct source page, access date, claimed species, identification
   confidence, scale evidence and image licence status. Google Images is discovery, not a licence.
3. **Extract the architecture.** Normalize total height to one, measure crown width/depth/height,
   crown base, first fork, trunk diameter and crown offset, then trace each silhouette-defining
   trunk or limb as an ordered path. Record crown openings and unknown or occluded structure.
4. **Choose the representation.** Use a procedural recipe for orbitable, reusable trees. Use the
   image-derived lab for a controlled signature silhouette with deliberately shallow depth. Use
   photographs to calibrate either workflow, but do not call a one-view cutout full 3D.
5. **Start from architecture, not colour.** Ask the CLI for the catalog, then run `show` on the
   nearest structural baseline. Patch only paths in `probe.activeControls`, in the order dimensions,
   trunk transition, major scaffolds, crown openings, foliage support, leaf packet and materials.
6. **Iterate in three views.** Keep the seed and cameras fixed. Compare normalized ratios, traced
   paths and openings; change only the control group responsible for the earliest mismatch.
7. **Handoff both forms.** Keep the compact JSON recipe as the editable source of truth. Export GLB
   when a portable baked runtime asset is useful, and retain the research/iteration record beside
   it.

For exact evidence fields and rejection gates, see
[`photo-to-tree.md`](.codex/skills/tree-architecture-lab/references/photo-to-tree.md) and
[`qa-gates.md`](.codex/skills/tree-architecture-lab/references/qa-gates.md). The canonical working
loop is [`guided-tree-matching.md`](docs/guided-tree-matching.md); use
[`qwen-visual-brief.md`](docs/qwen-visual-brief.md) for a local vision model and
[`v1-family-control-mapping.md`](docs/v1-family-control-mapping.md) for verified family semantics.

## CLI and LLM interface

The CLI returns stable JSON for Codex, CI jobs and other agents without requiring a browser:

```bash
npm run tree -- catalog --json
npm run tree -- show stone-pine-mature-single --json
npm run tree -- new stone-pine-mature-single work/my-tree.recipe.json --json
npm run tree -- validate work/my-tree.recipe.json --json
npm run tree -- job stone-pine-mature-single --json
```

`new` uses exclusive creation and never overwrites an iteration. `validate` reports every value the
normaliser changed, allowing an agent to distinguish an exact recipe from a merely accepted one.

Stable comparison cameras can be opened directly with
`/architecture.html?preset=<id>&view=front`, `view=side`, or `view=top`.

Repository-aware Codex sessions should follow `AGENTS.md` and the
`tree-architecture-lab` skill. The three role prompts under `.codex/agents/` separate reference
research, recipe authoring and independent visual QA. The public, short machine entry point is
available at `/llms.txt` when the site is running. An LLM must treat `show` as the live control
contract: schema-valid stored fields are not evidence that a builder consumes them.

## What “supported” means

A named species/form is selectable only after it has:

- a sourced architecture evidence package;
- an implemented generator family and editable recipe;
- front, side/oblique and top comparison renders;
- recorded acceptance notes, geometry cost and draw-call count.

Research-complete species remain on the baseline roadmap until those gates pass. This prevents a
generic crown with a new label being presented as a species asset.

## Runtime model

Procedural trees are generated once, merged into a bark mesh and a foliage-card mesh, and then
render in two draw calls. A recipe is compact and remains editable; a GLB is the portable baked
delivery option. The current architecture includes:

- deterministic seeds;
- single and multi-trunk systems;
- whorled Stone Pine branching;
- staggered attachment bands;
- cubic weighted limb sag and terminal recovery;
- branch-bound interior and terminal foliage sprays;
- an occupied-branch coverage control that retains terminals and allocates more sprays along real
  outer branch paths without changing leaf size;
- radial convex umbrella profiles;
- top- and side-facing alpha-tested needle cards;
- iteration history and recipe/ledger export.

## Project structure

- `src/signature-tree-recipes.js` — procedural recipes and validation envelope.
- `src/tree-catalog.js` — public categories, descriptions and tags.
- `src/procedural-signature-tree.js` — deterministic geometry and foliage generator.
- `src/families/` — dedicated species/form graph builders and machine-readable control contracts.
- `src/catalog.js` — standalone library and live preview.
- `src/architecture.js` — procedural editor, export and iteration ledger.
- `src/image-to-tree.js` / `src/main.js` — image-derived workflow.
- `tests/` — recipe, catalog and image-extraction checks.

## Open-source publication boundary

The UI and core package have been separated from FairwayFinda branding and downstream code. Before
public release, the repository still needs an explicit licence choice, source-image publication
rights review, contribution guidelines, and a stable public recipe schema/versioning decision.
Those decisions should be made deliberately rather than inferred by the prototype.

Course-specific recipes can live in separate catalog packages later. A FairwayFinda adapter should
consume exported recipes or GLBs without changing the standalone generator’s core types.

## Provenance and downstream safety

This lab lives outside the existing FairwayFinda world-editor worktree. No implementation has been
made in that downstream application. The lab uses Three.js `0.169` and Vite `6`, matching the
read-only compatibility information gathered for a possible future integration.
