# Local Qwen image-to-recipe workflow

This workflow uses a local vision model to measure visible tree architecture and propose a constrained patch for the live V1 procedural recipe. It does not use the retired V2 workspace, mapping ledger or abstract Tree Engine compiler.

Read [`guided-tree-matching.md`](guided-tree-matching.md) first. That document defines the measurement system, authoring order and acceptance loop.

## The model has two jobs

1. Convert the supplied images into normalized measurements, traced major axes, openings and uncertainty.
2. Given one selected V1 baseline and its current `probe.activeControls`, propose the smallest active-control patch for the earliest visible mismatch.

Do not ask one prompt to identify a species, invent unseen geometry, choose arbitrary controls and declare a finished tree.

## Prepare the model context

Supply:

1. the whole-tree reference images with stable front/side/aerial roles;
2. scale and camera notes;
3. the result of `npm run tree -- catalog --json` for baseline choice;
4. the result of `npm run tree -- show <baseline-id> --json` before recipe editing;
5. after the first build, the fixed-camera render being compared with the matching reference view.

Do not send unlicensed or confidential imagery to a non-local endpoint.

## Pass 1 — image measurement

Use an instruction equivalent to:

```text
You are measuring visible tree architecture, not identifying a species.

For each image, locate ground contact and highest live point. Return the tree
bounding box in pixels. Normalize vertical measurements by total visible tree
height. Record crown width, crown height, crown base, first fork, trunk base
diameter and crown-centre offset as ratios of tree height.

Trace every silhouette-defining trunk or major limb as an ordered polyline from
attachment to endpoint. Record rise, midspan sag and terminal recovery from the
path rather than reducing it to one angle. Locate the largest crown openings.

State what is occluded or unsupported. A front image cannot prove depth or rear
branches. A foliage close-up cannot prove whole-tree proportions.

Return strict JSON only. Do not propose recipe controls in this pass.
```

Expected shape:

```json
{
  "schema": "tree-image-measurements",
  "schemaVersion": 1,
  "views": [
    {
      "viewId": "front-01",
      "role": "front",
      "treeBoxPx": { "left": 0, "right": 0, "top": 0, "ground": 0 },
      "ratios": {
        "crownWidthToTreeHeight": null,
        "crownHeightToTreeHeight": null,
        "crownBaseHeightToTreeHeight": null,
        "firstForkHeightToTreeHeight": null,
        "trunkBaseDiameterToTreeHeight": null,
        "crownCentreOffsetToTreeHeight": null
      },
      "majorAxes": [],
      "largestOpenings": [],
      "occluded": [],
      "unknowns": []
    }
  ],
  "scale": { "heightM": null, "source": "unknown", "evidenceIds": [] },
  "crossViewConflicts": []
}
```

A human or second model pass checks the landmarks against the pixels before recipe mapping.

## Pass 2 — baseline selection

Give the model the catalog records and the reviewed measurements. Ask it to rank no more than three baselines by:

1. ground stem/trunk habit;
2. trunk-to-crown transition;
3. primary scaffold direction and loading;
4. foliage support pattern;
5. crown footprint.

Colour, bark and species name are not selection criteria. A baseline lacking the defining topology is rejected even if its silhouette is superficially similar.

A human chooses the baseline. Then run `show` for that ID.

## Pass 3 — constrained recipe patch

Supply the chosen baseline's complete `show` JSON and use:

```text
Propose a patch for the live V1 recipe.

You may change only geometry paths listed in probe.activeControls. Keep the seed
fixed. Work only on the earliest failing layer in this order: proportions,
trunk/crown transition, primary scaffold, crown openings, foliage support,
leaf packet, materials.

Every patch item must cite one normalized image measurement or traced path and
explain the expected visible effect. Do not include dead, unsupported or merely
stored fields. Do not use foliage to conceal a structural mismatch. Return at
most five related changes for the first proportion pass and at most three for a
later correction pass.

Return strict JSON only.
```

Patch shape:

```json
{
  "schema": "tree-active-control-patch",
  "schemaVersion": 1,
  "baselineId": "river-red-gum-mature-fairway",
  "fixedSeed": 26731,
  "targetLayer": "proportions",
  "changes": [
    {
      "path": "heightM",
      "value": 35,
      "basis": "measured height from front-01 scale note",
      "expectedEffect": "increase total height without widening the crown"
    },
    {
      "path": "crown.widthM",
      "value": 17.6,
      "basis": "0.50 crown-width/tree-height ratio in front-01",
      "expectedEffect": "replace the low broad umbrella with the observed compact upper crown"
    }
  ],
  "unmapped": [],
  "unknowns": ["crown depth lacks a side view"]
}
```

Reject a patch when:

- it changes a path absent from the active-control contract;
- it changes seed during matching;
- its values are unsupported by a measurement or stated authored assumption;
- it mixes structural and cosmetic corrections;
- it contains a full recipe copied from hidden defaults instead of a reviewable patch.

## Pass 4 — render critique

Render the candidate from the fixed front, side and top URLs. Give Qwen the target image and exactly one matching render at a time.

Ask it to return:

```json
{
  "earliestMismatchLayer": "primary-scaffold",
  "improvedSincePrevious": true,
  "ratioErrors": [],
  "axisErrors": [],
  "openingErrors": [],
  "nextChanges": [],
  "doNotChange": ["foliage colour", "seed"]
}
```

The critic must locate mismatches using image coordinates. Statements such as `make it more natural`, `older`, `fuller` or `more tree-like` are rejected unless decomposed into visible measurements or paths.

Only one related control group changes per revision. If the front improves but side/top regress, discard the revision.

## Fast exploration versus accepted work

For play, one image may create a front-view draft immediately:

- use an authored height if scale is missing;
- keep unknown depth from the baseline;
- mark the result `signature-view draft`;
- expose all chosen values for editing;
- never advertise it as a supported species/form.

For an accepted orbitable tree, require independent front/signature, side/oblique and aerial evidence where obtainable, the normal validation/build gates and a human three-view decision.

## Why the old brief failed

The previous instructions deliberately stopped the model at abstract enums and sent those enums through a hard-coded V2 compiler. The most useful information—exact ratios, traced limbs, per-view openings and render errors—remained free text that geometry never consumed. The compiler then filled gaps with generic defaults, producing plausible fragments without one coherent tree architecture.

This workflow removes that information loss: pixels become measurements; measurements become a patch limited to live controls; renders feed the next correction.
