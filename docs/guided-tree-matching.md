# Image to working procedural recipe

This is the canonical image-led workflow for the live V1 Tree Architecture Studio. Its output is not an abstract description of a tree. Its output is a small, validated recipe revision whose front, side and top renders preserve the structure visible in the evidence.

The governing rule is:

> Lock the trunk–fork–crown proportions before adding branch detail, foliage or materials.

A plausible species label, attractive foliage and a high triangle count do not rescue the wrong silhouette.

## Required outputs

An image-led authoring run produces all of these:

1. an evidence record with view roles, scale basis, rights status and uncertainty;
2. normalized image measurements and traced major axes;
3. the selected live V1 baseline and its machine-reported active controls;
4. a recipe patch containing only controls implemented by that baseline;
5. fixed front, side and top renders;
6. a mismatch report naming the earliest failing architectural layer;
7. a new saved iteration with a visual note.

Do not call a visual brief, compiler plan or successful JSON validation a tree. The render is the product under review.

## 1. Inspect the live engine before proposing controls

Run:

```bash
npm run tree -- catalog --json
npm run tree -- show <baseline-id> --json
```

Choose the baseline by load-bearing architecture: ground stems, trunk-to-crown transition, primary scaffold direction and crown support pattern. Ignore bark and leaf colour during selection.

The `show` response is the control contract for that baseline:

- `recipe` is the starting state;
- `probe.activeControls` lists paths that the current builder consumes;
- `probe.foliage` states how foliage is supported;
- `previewUrls` supplies stable comparison cameras.

For the geometry pass, do not patch a recipe path absent from `probe.activeControls`. If a defining visible trait has no implemented control, report it as unmapped and choose another honest baseline or stop. Never substitute an unrelated control because its name sounds close.

Surface controls under `bark.*` and `leaves.*` may be made explicit after the silhouette passes. Run `validate` on the edited recipe and inspect its returned `probe.activeControls` to confirm they are consumed.

Keep the seed fixed while matching. Changing seeds is variation, not correction.

## 2. Convert pixels into normalized measurements

Use the ground contact as vertical zero and the highest live point as one. Use image-left/image-right relative to a named signature camera.

Record these values for every usable whole-tree view:

```json
{
  "viewId": "front-01",
  "role": "front",
  "treeBoxPx": { "left": 112, "right": 846, "top": 45, "ground": 1018 },
  "ratios": {
    "crownWidthToTreeHeight": 0.62,
    "crownHeightToTreeHeight": 0.46,
    "crownBaseHeightToTreeHeight": 0.43,
    "firstForkHeightToTreeHeight": 0.31,
    "trunkBaseDiameterToTreeHeight": 0.035,
    "crownCentreOffsetToTreeHeight": -0.04
  },
  "majorAxes": [
    {
      "attachment": [0.51, 0.31],
      "path": [[0.51, 0.31], [0.45, 0.47], [0.30, 0.63], [0.17, 0.70]],
      "loadedShape": "gentle-sag",
      "tipRecovery": true
    }
  ],
  "largestOpenings": [
    { "centre": [0.55, 0.67], "widthToTreeHeight": 0.12, "heightToTreeHeight": 0.09 }
  ],
  "occluded": ["lower-right trunk edge"],
  "confidence": "medium"
}
```

Coordinates inside `majorAxes` use normalized image coordinates: `[0,0]` is image-left at ground and `[1,1]` is image-right at tree top.

Measure before naming a form. Words such as `mature`, `ancient`, `broad`, `open` and `windswept` are summaries; ratios and traced paths are actionable targets.

### What each view can prove

- Front/signature: visible height ratios, left/right outline, fork positions, major axes and signature gaps.
- Side/oblique: depth, toward/away lean, overlapping axes and whether the crown is a plate or a volume.
- Aerial/top: footprint, displaced mass and openings; not branch elevation.
- Foliage close-up: leaf/spray unit, bark and colour; not whole-tree proportions.

With one view, leave crown depth and rear structure unknown. A single photograph can drive a signature-view draft but cannot prove an orbitable tree.

## 3. Map observations in architectural order

Each pass answers one visual question. Do not proceed while the current pass is visibly wrong.

### Pass A — proportion blockout

Set only the implemented controls needed for:

- total height;
- exact ground stem count and spacing;
- crown width, depth and height;
- crown base/clear-trunk proportion;
- crown offset.

Render flat or restrained foliage. The tree must read correctly as a thumbnail. Reject a crown whose width, height or starting elevation contradicts the image even if individual limbs look attractive.

### Pass B — trunk and crown transition

Match:

- base radius relative to height;
- taper, lean and curve;
- first visible fork elevation;
- continuing leader, codominant split or repeated-fork transition, but only when the family implements it.

Trace the visible trunk through the crown. Do not replace an unresolved transition with extra foliage.

### Pass C — primary scaffold

Match the load-bearing limbs using implemented controls such as:

- primary count within the builder's effective range;
- reach and rise;
- droop and weighted midspan sag;
- fork spread and continuation bias;
- torsion and terminal recovery.

Compare the rendered attachment and endpoint of each important limb with the traced image path. A limb with sag and recovered tip is a path, not an average angle.

### Pass D — crown mass and openings

Use the generated scaffold to place mass. Preserve the largest openings and unequal lobes in every evidenced view. Do not fill a gap merely because the generic baseline is denser.

If the builder does not expose a structural crown control, do not write a dead recipe field. Record the missing mechanic.

### Pass E — foliage support

First match where foliage is carried: terminal tips, outer paths, along branches, shelves or curtains. Then tune occupied-path coverage. Only after support and coverage are right should leaf count, start, size, variance, angle, tint and alpha be changed.

Foliage may enlarge or occupy supported branch paths. It may not float in an envelope or hide the wrong scaffold.

### Pass F — bark, colour and light

Apply bark type, texture scale, leaf type, colour and material response last. Compare them under the same daylight and camera. Colour is never a structural correction.

## 4. Use a render-correction loop

For every revision:

1. keep the seed and cameras fixed;
2. render front, side and top;
3. compare normalized ratios, traced axes and openings;
4. name the earliest failing pass;
5. change no more than one related control group;
6. save a new iteration with the visual hypothesis;
7. keep the revision only when the targeted mismatch improves without breaking another view.

Useful iteration note:

`Raised crown base and reduced crown-height ratio so the first persistent foliage begins above the photographed main fork.`

Useless iteration note:

`Looks better.`

## 5. Mismatch routing

| Visible failure | Return to | Do not use as the repair |
|---|---|---|
| Tree reads as a shrub or low mushroom | height, crown height, crown base, clear trunk | leaf density |
| Crown is too wide or too deep | crown width/depth ratios | smaller leaves |
| Tree reads as a pole with a ball | crown base, crown transition, scaffold reach/forks | a solid crown core |
| Major branches form a starburst | attachments, primary count, rise, torsion, hierarchy | random seed search |
| Limbs are straight spokes | weight sag, droop, recovery, traced paths | crown asymmetry |
| Crown is a topiary slab | scaffold/lobe placement and openings | alpha cutoff |
| Foliage is detached | foliage support paths | more clusters |
| Crown is sparse on correct branches | occupied-path coverage, then leaf packet | crown dimensions |
| Only the front matches | side depth and top footprint | accepting the front render |

## 6. Acceptance thresholds

Use these as review tolerances, not proof of species identity:

- ground stem count: exact;
- tree height and crown dimensions: within evidence uncertainty, normally 5–10%;
- crown-base and first-fork elevation: within `0.05 × tree height`;
- crown centre offset: correct direction and within `0.05 × tree height`;
- important major-axis attachment and endpoint: correct quadrant and within `0.08 × tree height`;
- largest evidenced opening: correct quadrant and still visibly open;
- side/top footprint: no unsupported depth or card-wall failure;
- foliage: generated branch support, documented occupied paths, normally two draw calls.

Validation is necessary but not acceptance:

```bash
npm run tree -- validate work/tree.r0001.recipe.json --json
npm test
npm run build
```

## 7. Worked lesson — River Red Gum

The original River Red Gum preset was visually inferior despite similar runtime cost. The successful human iteration changed the governing proportions first:

| Control/ratio | Original | Better iteration |
|---|---:|---:|
| Height | 28 m | 35 m |
| Crown width / height | 0.96 | 0.50 |
| Crown depth / height | 0.86 | 0.37 |
| Crown height / height | 0.77 | 0.46 |
| Clear trunk | 0.23 | 0.42 |
| Branch reach | 1.02 | 1.35 |
| Fork spread | 0.48 | 0.64 |
| Leaf size | 0.535 | 1.0 |
| Triangles | 142,540 | 141,640 |

The better tree reads as a tall trunk, high structural fork and compact supported crown. The original reads as a low, broad foliage arrangement.

Several changed fields were not responsible: the eucalypt builder did not consume lower-branch count, attachment scatter, crown core fill or cluster scale. Primary count also saturated inside the builder. This is why the active-control contract and fixed-view render comparison are mandatory: a recipe can contain impressive-looking numbers that do nothing.

## 8. Required handoff

Return:

```json
{
  "baselineId": "river-red-gum-mature-fairway",
  "fixedSeed": 26731,
  "measurements": "work/tree.measurements.json",
  "recipe": "work/tree.r0003.recipe.json",
  "changedActiveControls": ["heightM", "trunk.clearRatio", "crown.widthM"],
  "unmappedObservations": [],
  "renders": { "front": "...", "side": "...", "top": "..." },
  "earliestRemainingMismatch": null,
  "accepted": true
}
```

If `unmappedObservations` contains a defining trait, `accepted` must be false.
