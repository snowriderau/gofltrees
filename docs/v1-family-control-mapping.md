# Live V1 family control mapping

This document records image observations that have been traced to controls actually consumed by the live V1 builders. It is deliberately narrower than the recipe schema. A field may be valid JSON, visible in the editor and preserved in an export while doing nothing in a particular family.

For every authoring run, use the generated contract as authority:

```bash
npm run tree -- show <preset-id> --json
```

Patch structural geometry only through `probe.activeControls`. `probe.structure` reports generated structural facts when a family publishes them. After editing a recipe file, use `validate` and inspect its returned probe.

## River Red Gum: verified mapping

Builder family: `river` eucalypt, architecture `eucalypt-sympodial`.

| Visible observation | Live recipe path | What the current builder does |
|---|---|---|
| Total tree height | `heightM` | Scales vertical targets and the bole; verify generated height in renders. |
| Crown front width | `crown.widthM` | Sets scaffold endpoint spread before reach multiplication. |
| Crown side depth | `crown.depthM` | Sets front/back scaffold endpoint spread. Do not infer it from one front image. |
| Crown vertical span/base | `crown.heightM` | Crown bottom is `heightM - crown.heightM`; set this directly from the measured crown-base ratio. |
| Crown horizontal displacement | `crown.offsetXM` | Shifts authored leader and scaffold targets left/right. |
| Trunk weight | `trunk.baseRadiusM` | Sets bole, leader and scaffold radii. Map it from base-diameter/tree-height ratio. |
| Trunk lean | `trunk.lean` | Adds deterministic lateral displacement to the bole top. |
| Trunk curvature | `trunk.curve` | Bends the bole control point; it does not add independent trunks. |
| First structural fork | `trunk.clearRatio` | A bounded proxy, not a literal crown-base ratio. River fork height is `heightM × (0.265 + clearRatio × 0.12)`. Read the generated result from `probe.structure.firstForkHeightM`. |
| Number of major scaffolds | `branches.primaryPerTrunk` | Quantized to `clamp(round(value × 0.62), 5, 7)`: inputs 2–8 produce 5, 9–10 produce 6, and 11–18 produce 7. |
| Overall limb reach | `branches.reach` | Multiplies major endpoint spread and secondary length. |
| Rising direction | `branches.rise` | Raises the inner control point of major loaded spans. |
| Downward load | `branches.droop`, `branches.weightSag` | Increase downward loading; match the full traced path, not one average angle. |
| Fork openness | `branches.forkSpread` | Separates child directions inside recursive forks. |
| Continued versus divided axis | `branches.continuationBias` | Biases child direction toward the parent tangent. |
| Recovered outer tip | `branches.tipRecovery` | Pulls the outer tangent upward after sag. |
| Plan-view irregularity | `branches.torsion` | Rotates path controls in plan; confirm in front, side and top. |
| Visible hierarchy | `branches.hierarchyDepth` / `branches.branchOrders` | Rounded and clamped to 2–4 generated orders. |
| Occupied branch paths | `crown.coverageScale` | Allocates more foliage on generated support paths without resizing leaves. |
| Leaf packet | explicit `leaves.angle/count/start/size/sizeVariance` | Applied only when authored explicitly; otherwise family defaults remain in force. |
| Leaf material | `leaves.type/tint/billboard/alphaTest/roundedNormals` | Changes texture/material behavior, not crown structure. |
| Bark shading | `bark.flatShading` | Changes surface shading. Eucalypt bark colour is vertex-authored and its geometry has no UVs. |

### River controls that must not be used as corrections

The current River builder does not consume `trunk.count`, `trunk.spacingM`, `branches.lowerPerTrunk`, `branches.whorls`, `branches.interiorSprays`, `branches.attachmentScatterM`, `branches.outwardBias`, `crown.clusters`, `crown.clusterScaleM`, `crown.needleDensity`, `crown.domeStrength`, `crown.domeEdgeRatio`, `crown.flatness`, `crown.asymmetry`, `crown.cohesion`, `crown.coreFill`, `trunk.codominantLeaders`, `branches.lowerScaffoldFraction` or `environment.windStrength`.

Those fields may remain in a normalized recipe for cross-family schema compatibility. They are not evidence of an implemented River Red Gum feature.

The current builder also cannot represent multiple River Red Gum ground stems, independent traced scaffold attachment coordinates, or explicitly authored crown voids. If any is silhouette-defining, record it as `unmapped` and do not accept the result.

### Proven order from the better saved Red Gum

The stronger human iteration succeeded by changing the governing layers in this order:

1. raise total height;
2. reduce crown width, depth and height relative to the tree;
3. raise the visible structural transition;
4. extend and open the supported scaffolds;
5. enlarge the leaf packet only after the crown reads correctly.

Its runtime cost was essentially unchanged. The improvement came from proportion and topology, not additional triangles.

## Other families

Dedicated Oak, Cottonwood, Scots Pine and Cypress builders publish their own active-control arrays. Use their `show` result rather than borrowing River semantics. A path is added to this document only after an A/B render proves the visible effect and the result survives front, side and top review.

Generic Stone Pine recipes currently use a compatibility control set because their builder publishes only material controls. Treat those mappings as provisional until the Stone Pine builder publishes a complete structural contract.
