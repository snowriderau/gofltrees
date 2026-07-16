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

## Field groups

- `heightM`: world-space total height.
- `trunk`: count, spacing, base radius, lean, curve and clear-trunk datum.
- `branches`: primary and lower counts, reach/rise/droop, whorls, interior terminal sprays, attachment scatter, weighted sag, fork spread and group bias.
- `crown`: envelope, asymmetry, terminal pad placement, dome profile, cluster count/scale, foliage texture density and alpha cutoff.
- `materials`: six-digit hex bark, foliage and foliage-tip colours.

Architecture-specific fields may be added, but shared controls must retain stable meanings. `species` identifies a biological target; `architecture` identifies implemented geometry behavior. They are not interchangeable.

## Catalog contract

`src/tree-catalog.js` contains public metadata. Every catalog ID must resolve to `SIGNATURE_PRESETS`. A catalog entry is a supported claim and therefore requires a working recipe, architecture implementation and visual QA.
