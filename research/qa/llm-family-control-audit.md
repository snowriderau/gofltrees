# LLM family-control audit

Date: 2026-07-16

Scope: hands-on audit of the integrated editor and CLI contract for Plains Cottonwood, English Oak, River Red Gum, Spotted Gum and Scots Pine. This is a control-integrity and operator-discoverability audit, not visual approval of the presets.

## Verdict

The dedicated builders are deterministic and their core architectural controls mostly work, but the system is not ready to claim that every selectable tree is optimised. Three contract defects remain serious:

1. Some controls advertised as active do not change geometry for the canonical preset.
2. Several concepts have two or three writable aliases, so the value shown by the editor is not necessarily the value preferred by a builder.
3. Coverage is botanically meaningful, but it is also an unbounded polygon multiplier. An LLM can make a tree substantially more expensive without an explicit asset budget.

The editor now reads `activeControls` / `consumedControls` from a completed build and disables most irrelevant fields. That is the correct direction. The family declarations and canonical paths must now become testable contracts rather than advisory metadata.

## Method

For each canonical recipe, I built a baseline through `buildProceduralSignatureTree`, changed one authoring value at a time, rebuilt it and fingerprinted position, colour and index buffers. I also recorded triangle count, foliage anchors, retained terminal paths and Scots Pine whorl events where available.

The audit used the same aliases currently written by `collectRecipe`, including writing both `branches.planTorsion` and `branches.torsion`. Values were moved far enough to avoid rounding, except where a preset default itself exposed a clamp or threshold plateau. `assetId` is treated as an expected metadata-only exception.

All four existing family test files passed, and `npm run build` passed. Those tests establish deterministic and structural invariants; they do not establish visual fidelity.

## Control results by family

### Plains Cottonwood

Baseline: 136,084 triangles, 2 draw calls, 156 foliage anchors, 245 retained terminal paths and 832 sprays.

The common structural, crown and foliage controls changed geometry. In particular, `needleDensity`, `coverageScale`, crown dimensions, droop, weighted sag, plan torsion and terminal recovery all responded.

Defects:

- `hierarchyDepth` is shown as active but changing the editor value from the canonical order 4 to 2 produced byte-identical geometry. The recipe also contains `branches.branchOrders: 4`; the builder reads that path before `branches.hierarchyDepth`, while the editor writes `hierarchyDepth` and `architectureParameters.branchOrders`. This is a concrete alias-precedence bug.
- `primaryPerTrunk` is capped by an eight-entry lobe template. The canonical value 10 cannot grow upward: 10 to 12 is a no-op, while 10 to 8 changes geometry and removes 4,890 triangles. The UI range promises more variation than the builder can provide.
- `attachmentScatterM` is already at the global normaliser maximum of 3 m. Increasing it is clamped and appears broken; reducing it works.
- `interiorSprays` is probabilistic and too weak at the canonical seed. Moving 2 to 1 made no change; only 2 to 0 crossed a retention threshold, removing 720 triangles and three retained paths. A one-step editor move can therefore be a deterministic no-op.

Required correction: establish one branch-order path, constrain family-specific ranges to meaningful values, and replace single-threshold stochastic controls with a monotonic allocation rule or a displayed discrete outcome.

### English Oak

Baseline: 55,620 triangles, 2 draw calls and 407 foliage anchors.

Every geometry control currently exposed by the builder contract changed the canonical tree, including leader count, branch orders, loaded droop, torsion, terminal recovery and crown controls. Coverage 1.0 to 1.8 added 7,568 triangles and 152 anchors.

Discoverability gaps:

- The family declares `branches.attachmentBandM`, but no editor control maps to it. The generic `attachmentScatter` field is correctly disabled, yet the actual attachment band remains source-only.
- `crown.terminalPadScale` and material controls are also declared but have no editor representation.
- The Oak result does not publish the standard foliage-coverage statistics available from Cottonwood and Eucalypt builders, so an LLM cannot compare requested coverage with retained paths and spray count through one stable result schema.

This is the cleanest audited family contract, but the canonical recipe still carries unused generic fields that make raw JSON look more configurable than the builder really is.

### River Red Gum

Baseline: 136,108 triangles, 2 draw calls, 1,067 foliage anchors and 935 retained terminal paths.

The main sympodial scaffold controls responded: primary count, hierarchy depth, reach, rise, droop, weighted sag, fork spread, continuation, recovery and torsion. Coverage is implemented as terminal retention/path allocation rather than leaf scaling.

Contract defect:

- `crown.heightM` is declared active and therefore enabled, but changing it by 20% produced byte-identical geometry.

The generic recipe contains clusters, cluster scale, asymmetry, lower branch count, attachment scatter and core fill, but the dedicated builder correctly does not declare these active. They should remain disabled until implemented.

### Spotted Gum

Baseline: 82,856 triangles, 2 draw calls, 651 foliage anchors and 555 retained terminal paths.

The main ascending scaffold controls responded, as did crown width/depth, branch orders, continuation, torsion, terminal recovery and coverage.

Contract defects:

- `trunk.clearRatio` is declared active but produced byte-identical geometry.
- `crown.heightM` is declared active but produced byte-identical geometry.
- `crown.offsetXM` is declared active but produced byte-identical geometry for Spotted Gum, although the same field works for River Red Gum.

These fields must either be wired into the Spotted form or removed from its active contract. Keeping them enabled directly reproduces the user's report that sliders do nothing.

### Scots Pine

Baseline: 90,086 triangles, 2 draw calls, 161 terminal needle shoots and 11 modelled whorl events.

The enabled whorl, branch-order, crown footprint, foliage-detail and loaded-branch controls all changed geometry. Reducing authored whorls from 5 to 4 changed 11 modelled events to 9, removed 26 terminal shoots and removed 14,384 triangles. Reducing branch orders from 4 to 2 removed 62,880 triangles. `needleDensity` also works: a 28% reduction removed 17,388 triangles.

Contract gaps:

- `branches.attachmentScatterM` changes within-whorl geometry, but the Scots active-control declaration omits it, so the editor disables a working parameter.
- `architectureParameters.modeledWhorlEvents`, `whorlBandRatio` and `whorlIntervalJitter` are declared active but are source-only. The LLM-facing editor exposes only the coarser authored-whorls value.
- The result lacks the common foliage coverage statistics schema, despite returning terminal shoots and scaffold events.

## Determinism and variation cost

Same-recipe/same-seed output is deterministic in the existing family tests. Adjacent seeds changed geometry in all five audited families. However, a seed is not cost-neutral because retention decisions change the amount of generated geometry.

| Family | Baseline triangles | Seed +1 delta | Coverage to 1.8 | Coverage delta |
| --- | ---: | ---: | ---: | ---: |
| Cottonwood | 136,084 | +3,840 (+2.8%) | 172,044 | +26.4% |
| English Oak | 55,620 | -976 (-1.8%) | 63,188 | +13.6% |
| River Red Gum | 136,108 | -14,320 (-10.5%) | 185,896 | +36.6% |
| Spotted Gum | 82,856 | -328 (-0.4%) | 112,984 | +36.4% |
| Scots Pine | 90,086 | +8,376 (+9.3%) | 125,282 | +39.1% |

Node rebuilds in this diagnostic run ranged roughly from 50 ms to 280 ms after module warm-up, with River Red Gum the most expensive. These figures are not a browser benchmark, but they are enough to show that interactive changes and batch generation need an explicit geometry budget.

Coverage semantics are basically correct: it retains terminal paths and allocates real sprays/tufts rather than inflating leaf cards. The authoring model should nevertheless separate three concepts:

- botanical occupancy: how much viable branch structure carries foliage;
- foliage detail: leaves/needle marks per retained shoot;
- delivery budget: target triangles or LOD tier.

The editor should show the projected triangle and retained-path delta before an iteration is accepted.

## Alias and schema problems

The following concepts currently have competing paths:

| Concept | Competing paths |
| --- | --- |
| Branch orders | `branches.branchOrders`, `branches.hierarchyDepth`, `architectureParameters.branchOrders` |
| Plan torsion | `branches.planTorsion`, `branches.torsion`, `architectureParameters.planTorsion` |
| Terminal recovery | `branches.tipRecovery`, `branches.terminalRecovery`, `architectureParameters.terminalRecovery` |
| Loaded sag | `branches.weightSag`, `branches.midspanSag`, `architectureParameters.midspanSag` |

The editor currently writes several aliases to work around builder differences. That helps interactively but makes hand-authored or LLM-authored JSON ambiguous. Normalisation should resolve aliases once into a documented canonical schema, reject conflicting simultaneous values, and pass only canonical values to family builders.

Family result metadata also needs one schema. At minimum every build should return:

- `builderId` and `familyProfile`;
- canonical `activeControls` with editor ranges;
- triangle and draw-call totals split into wood and foliage;
- retained terminal paths, foliage sprays/tufts and leaf primitive size;
- deterministic seed and recipe hash;
- warnings for saturation, clamping and inactive supplied fields.

## CLI and LLM-operator audit

What works:

- `npm run tree -- catalog --json` makes canonical preset IDs easy to discover.
- `show <id> --json` returns metadata, summary and recipe.
- `job <id> --json` clearly requests front, side and top evidence.
- `new` is exclusive and the skill correctly tells an LLM not to overwrite work.

What is misleading or missing:

- Catalog output sets `supported: true` unconditionally. It does not build the preset or verify the declared family dispatch.
- `validate` normalises JSON but does not build it, identify the effective builder, list effective controls, report ignored fields, or return triangle/foliage metrics.
- `show` does not expose the canonical source location, effective builder or active-control contract.
- `job.commands.open` returns only one relative Studio URL and does not provide ready front/side/top URLs.
- The README still describes the initial catalog as Stone-Pine-only and omits the dedicated family modules. An LLM following README examples receives a materially stale picture of current capability.
- The skill tells an operator to tune through the editor or source, but it has no control-sensitivity check before accepting an iteration.

## Concrete core fixes, in order

1. Add a family contract test that builds every catalog preset and perturbs every declared editor control in both directions. A declared control passes only if at least one in-range perturbation changes geometry; plateaus and clamp warnings must be explicit.
2. Fix the current declaration defects: Cottonwood branch-order aliasing; River crown height; Spotted clear ratio, crown height and crown offset; Scots attachment scatter exposure.
3. Replace the four multi-path concepts with canonical fields during schema normalisation. Reject conflicting aliases instead of silently preferring one.
4. Give each family meaningful min/max/step metadata. Do not reuse global ranges where the builder has a smaller template or discrete capacity.
5. Split occupancy, foliage detail and LOD/triangle budget. Add a budget gate for generated variations because adjacent seeds can change cost by more than 10%.
6. Standardise build statistics and return them from editor, CLI validation and future automation interfaces.
7. Make `catalog` and `validate` execute a safe build probe. Return `builderId`, active controls, ignored supplied fields, triangle totals and the front/side/top preview URLs.
8. Require cropped-reference front/side/top visual review for every catalog baseline. Passing deterministic unit tests must never be represented as visual approval.

Only after these fixes should broad preset-by-preset visual optimisation be treated as durable work; otherwise each new family adds more undocumented aliases, dead ranges and inconsistent budget behaviour.
