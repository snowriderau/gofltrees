# Recipe interface

The canonical machine schema is `schemas/tree-architecture-recipe.schema.json`. The runtime validator is `normaliseRecipe()` in `src/signature-tree-recipes.js`.

## Commands

```bash
npm run tree -- catalog --json
npm run tree -- show <preset-id> --json
npm run tree -- new <preset-id> <output.json> --json
npm run tree -- validate <output.json> --json
npm run tree -- job <preset-id> --json
```

`new` never overwrites an existing file. `validate` reports every value changed by normalisation. Treat non-empty changes as author review items, not harmless formatting.

Schema validity proves that a value can be stored. It does not prove that the selected architecture family consumes that path. Before authoring, run `show` and restrict geometry changes to `probe.activeControls`. After editing a recipe, run `validate` and inspect the returned probe to confirm consumption.

Some builders bound or saturate inputs internally. An LLM must not infer effective geometry from the public schema range alone. Use fixed-seed A/B renders when a control's effect is uncertain and record the observed effective range. A recipe full of inactive or saturated values is not an authored tree.

For non-Stone-Pine recipes, the normalizer mirrors several branch controls into `architectureParameters`. When applying a patch programmatically, update the canonical and mirrored value together or remove the stale alias before normalizing. In particular, check branch order, plan torsion, midspan sag and terminal recovery in the `validate` output; an older `architectureParameters` value can otherwise take precedence over a new `branches` value.

## Field groups

- `heightM`: world-space total height.
- `trunk`: count, spacing, base radius, lean, curve and clear-trunk datum.
- `branches`: primary and lower counts, reach/rise/droop, whorls, interior terminal sprays, attachment scatter, weighted sag, fork spread and group bias.
- `crown`: envelope, asymmetry, terminal pad placement, dome profile, cluster count/scale, foliage texture density and alpha cutoff.
- `materials`: six-digit hex bark, foliage and foliage-tip colours.

Architecture-specific fields may be added, but shared controls must retain stable meanings. `species` identifies a biological target; `architecture` identifies implemented geometry behavior. They are not interchangeable.

Image-led work should be handed off as a small path/value delta with evidence for each change, not a complete recipe reconstructed from model defaults. See `docs/qwen-visual-brief.md` for the patch shape.

## Catalog contract

`src/tree-catalog.js` contains public metadata. Every catalog ID must resolve to `SIGNATURE_PRESETS`. A catalog entry is a supported claim and therefore requires a working recipe, architecture implementation and visual QA.
