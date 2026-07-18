# Photo-to-tree workflow

## Contents

1. Evidence collection
2. Workflow choice
3. Image extraction
4. Procedural reconstruction
5. Iteration and handoff

## 1. Evidence collection

Start with a whole-tree signature view. Avoid tight foliage crops, heavily occluded trunks and extreme telephoto compression. Add a side or oblique view to reveal crown depth and branch lean. Add an aerial view with a scale marker when crown footprint matters.

Record for each reference:

- source page and direct image URL;
- access date;
- licence or `research-only` status;
- claimed species and confidence;
- camera direction if known;
- scale evidence;
- which architectural observation the image supports.

Use close images for bark and foliage character, not total crown proportions. Use aerial images for width/depth and canopy gaps, not branch elevation.

## 2. Workflow choice

Choose image-derived extraction when the controlled silhouette is the deliverable, only one trustworthy view exists, or the tree is a distant billboard-scale landmark.

Choose procedural architecture when users will orbit the tree, aerial views matter, branches affect the silhouette, the asset must be reseeded/resized, or a reusable species family is the goal.

Choose a hybrid research process when photographs drive a procedural recipe. The final asset remains procedural; the photos remain evidence.

## 3. Image extraction

Open `/image-lab.html`.

1. Upload PNG, JPEG or WebP.
2. Use `Existing alpha only` for reviewed transparent PNGs.
3. Use `Corner colour estimate` for a quick uniform-background preview.
4. Increase tolerance to remove background remnants; decrease it when fine branches disappear.
5. Enter real height in metres. If unknown, mark the value as authored in downstream metadata.
6. Keep depth conservative. This workflow creates shallow parallax, not unseen rear branches.
7. Use one, three or five layers. More layers improve parallax but increase geometry and cannot repair a bad mask.
8. Set yaw to the course direction from which the tree should read correctly.
9. Orbit the result and inspect edge halos, ground contact and layer separation.
10. Export GLB and metadata together.

Reject the extraction when the mask disconnects major limbs, includes substantial background, or the signature camera cannot be stated.

## 4. Procedural reconstruction

Run `npm run tree -- catalog --json`, choose the closest supported load-bearing architecture, then run `npm run tree -- show <preset-id> --json`. Treat `probe.activeControls` as the live control contract for that baseline. Schema-valid fields absent from that contract may be stored without changing this builder and must not be used in a recipe patch.

Before naming a form, measure image-space ratios against total visible tree height: crown width, crown depth where supported, crown height, crown-base height, first-fork height, trunk-base diameter and crown-centre offset. Trace silhouette-defining trunks and major limbs as attachment-to-endpoint paths. These measurements are the target; words such as `broad`, `mature` or `open` are summaries.

Tune in this order:

1. total height, crown width/depth/height ratios, crown base and ground contact;
2. trunk count, spacing, lean, curve, diameter and crown transition;
3. implemented attachment and first-fork controls;
4. primary branch paths: count within the effective range, reach, direction, weighted sag and recovery;
5. terminal forks and evidenced openings;
6. branch-supported foliage placement and occupied-path coverage;
7. leaf packet, bark, alpha and colour;
8. deterministic seed only after the form is accepted, for controlled variation.

Do not use foliage density to hide an incorrect scaffold. Do not force every terminal endpoint to one radius unless the evidence shows a ring crown.

For every revision, keep the seed and front/side/top cameras fixed. Identify the earliest mismatching layer, change one related control group, and retain the revision only when that mismatch improves without breaking another view. See `docs/guided-tree-matching.md` for the normalized measurement packet, mismatch routing and River Red Gum worked example.

## 5. Iteration and handoff

Save an iteration after a meaningful hypothesis, not after every slider movement. Notes should say what changed visually and why, for example: `Raised outer terminal pads to create the observed convex crown without filling the underside.`

Capture front, side/oblique and top renders at stable cameras. Record triangle and draw-call counts. Export the recipe for editability and GLB only when a portable baked asset is required.

A one-image `signature-view draft` is allowed for fast exploration when missing depth and authored values are labelled. It does not pass orbitable-tree or catalog acceptance.
