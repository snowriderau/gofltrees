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

Run `npm run tree -- catalog --json` and choose the closest supported architectural form, not merely the closest colour.

Tune in this order:

1. total height and ground contact;
2. trunk count, spacing, lean, curve and diameter;
3. first-branch band and attachment scatter;
4. primary branch count, reach, direction and weighted sag;
5. terminal forks and interior sprays;
6. crown width, depth, height, offset, asymmetry and profile;
7. foliage-card scale, density, alpha cutoff and colour;
8. deterministic seed for natural variation without losing the form.

Do not use foliage density to hide an incorrect scaffold. Do not force every terminal endpoint to one radius unless the evidence shows a ring crown.

## 5. Iteration and handoff

Save an iteration after a meaningful hypothesis, not after every slider movement. Notes should say what changed visually and why, for example: `Raised outer terminal pads to create the observed convex crown without filling the underside.`

Capture front, side/oblique and top renders at stable cameras. Record triangle and draw-call counts. Export the recipe for editability and GLB only when a portable baked asset is required.
