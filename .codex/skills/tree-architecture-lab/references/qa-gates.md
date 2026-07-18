# Visual acceptance gates

## Evidence gate

- Three independent whole-tree references or a documented reason one view is unavailable.
- Direct source and licence status for every reference.
- Species confidence separated from architectural confidence.
- Scale evidence or explicit authored dimensions.

## Structure gate

- Ground stem count is exact; total height and crown dimensions fall within recorded evidence uncertainty, normally 5–10%.
- Trunk separation, taper, lean and curve match normalized image landmarks.
- Crown base and first fork are within `0.05 × tree height` of the target.
- Silhouette-defining limb attachments and endpoints occupy the correct quadrant and are normally within `0.08 × tree height` of traced targets.
- Major limbs lift, sag, fork and recover along the evidenced path rather than one average angle.
- Foliage originates at supported endpoints for the architecture family.

## Three-view gate

- Front/signature silhouette matches the memorable form.
- Side/oblique view has defensible depth and no card-wall failure.
- Top view matches crown width/depth, mass distribution and meaningful voids.
- One view is not improved by breaking another.

## Draft and candidate gate

- A one-image `signature-view draft` may use authored depth and remain fully editable.
- An `orbitable candidate` requires side/oblique and top evidence or explicit unresolved limitations.
- A defining observation with no active implemented control keeps the candidate unaccepted.
- JSON validation, compilation, resemblance and a front-only match are not acceptance.

## Runtime gate

- Geometry and materials dispose cleanly during rebuilds.
- Recipe generation is deterministic for a fixed seed.
- Draw calls remain documented; the common target is merged bark plus foliage.
- `npm run tree -- validate`, `npm test` and `npm run build` pass.

## Publication gate

- Reference imagery is excluded unless reuse rights are explicit.
- Course landmarks are labelled separately from reusable forms.
- Unsupported species remain roadmap entries, not selectable presets.
