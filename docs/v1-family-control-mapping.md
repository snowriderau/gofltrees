# Live V1 family control mapping

This document records image observations that have been traced to controls actually consumed by the live V1 builders. It is deliberately narrower than the recipe schema. A field may be valid JSON, visible in the editor and preserved in an export while doing nothing in a particular family.

For every authoring run, use the generated contract as authority:

```bash
npm run tree -- show <preset-id> --json
```

Patch structural geometry only through `probe.activeControls`. `probe.structure` reports generated structural facts when a family publishes them. After editing a recipe file, use `validate` and inspect its returned probe.

## Adaptive Eucalyptus: verified mapping

Builder `eucalypt-adaptive-family-v2`, architecture `eucalypt-adaptive`. River Red Gum, Spotted Gum and the image-led Blackbutt/young-gum drafts all use this one builder. Species strings do not select a hidden profile.

| Visible observation | Live recipe path | What the current builder does |
|---|---|---|
| Total height | `heightM` | Sets the bole and crown height target. |
| Crown envelope | `crown.widthM`, `crown.depthM`, `crown.heightM`, `crown.offsetXM` | Sets the three-dimensional target envelope; never infer depth from one front image. |
| First load-bearing fork | `trunk.clearRatio` | Literal height ratio: generated fork height is `heightM × clearRatio`. |
| Persistent central axis versus divided crown | `trunk.leaderPersistence` | Changes leader dominance and how far codominant axes spread. |
| Number of rising crown axes | `trunk.codominantLeaders` | Generates one to five deterministic leader axes from the first fork. |
| Potential major scaffolds | `branches.primaryPerTrunk` | Rounded and clamped to 4–14 potential events; `branchRetention` decides which survive. |
| Retained versus open crown | `branches.branchRetention` | Retains major and secondary bearer events without changing leaf size. |
| Low survivor limbs | `branches.lowerPerTrunk` | Generates the exact authored number of low retained limbs, clamped to 0–6. |
| Irregular attachment band | `branches.attachmentScatterM` | Jitters scaffold attachments vertically. |
| Reach and direction | `branches.reach`, `branches.rise`, `branches.droop` | Separately control lateral reach, upward direction and downward direction. |
| Loaded limbs | `branches.weightSag`, `branches.tipRecovery` | Shape sag and recovered outer tips on generated paths. |
| Recursive crown | `branches.forkSpread`, `branches.continuationBias`, `branches.hierarchyDepth` | Control division angle, continued axes and two to four visible branch orders. |
| Upper shoulder | `crown.shoulderPersistence` | Blends a tapered young crown toward a broad mature shoulder and shifts low mature foliage outward. |
| Plan irregularity | `crown.asymmetry`, `branches.torsion` | Change directional reach and curve torsion; verify in front, side and top. |
| Occupied support paths | `crown.coverageScale` | Adds occupied carrier positions and terminal sprays; leaf size is unchanged. |
| Foliage packet spread | `crown.clusterScaleM` | Lengthens real terminal carrier twigs and their attached foliage twigs; it does not resize leaves. |
| Foliage hang | `foliage.sprayDroop` | Lowers carrier tips and leaf axes. |
| Explicit leaf geometry | `leaves.count/start/size/sizeVariance/angle` | Controls attached lanceolate leaves on each supported foliage unit. |
| Leaf shading | `leaves.tint/billboard/roundedNormals`, `materials.foliageTip` | Controls colour, sidedness and normals. `leaves.type` and `leaves.alphaTest` are intentionally disabled because this family does not use an alpha texture. |
| Bark stocking | `bark.roughBarkHeight`, `bark.furrowStrength`, `bark.tint`, `bark.flatShading` | Controls the rough lower-bark height, furrow contrast/roughness and upper smooth-bark patches. |

The shared family currently supports one rooted source stem. `trunk.count`, `trunk.spacingM`, whorls, dome controls, generic crown cohesion/core fill and environment wind are not Eucalyptus controls and remain disabled in the studio.

Author in this order: height and envelope; first fork and leader outcome; retained major scaffolds; reach/rise/load; shoulder and asymmetry; occupied paths; foliage packet and leaf detail; bark. Do not use foliage to conceal incorrect topology.

## Other families

Dedicated Oak, Cottonwood, Scots Pine and Cypress builders publish their own active-control arrays. Use their `show` result rather than borrowing River semantics. A path is added to this document only after an A/B render proves the visible effect and the result survives front, side and top review.

Generic Stone Pine recipes currently use a compatibility control set because their builder publishes only material controls. Treat those mappings as provisional until the Stone Pine builder publishes a complete structural contract.
