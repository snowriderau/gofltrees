# TPC Sawgrass 17th Tree Island baseline — southern live oak

Status: evidence-complete research baseline; generator work not yet implemented  
Target use: course-exact Tree Island landmark plus reusable open-grown southern live oak family  
Research date: 2026-07-16 (Australia/Sydney)

## Baseline decision

The isolated tree in the user's photograph is the southern live oak on **Tree Island**, the small true island southeast of the famous peninsula green at the Stadium Course's 17th hole. It is not one of the tall pines or cypresses behind the green and it is not planted on the putting surface.

Build it with a new species profile on a reusable `broadleaf-sympodial` generator. Do not relabel the existing Stone Pine architecture and do not bake the flower bed, bulkhead, lake or green into the tree geometry. The tree asset and the course-landmark composition must remain separate:

1. `southern-live-oak-open-grown` — the reusable species/form derivative;
2. `tpc-sawgrass-17-tree-island-live-oak` — the maintained, relatively high-clearance landmark recipe;
3. `tpc-sawgrass-17-tree-island` — optional site composition that places the tree on a 50 × 60 ft landscape island.

The course-exact dimensions below are authored estimates, not survey measurements. The supplied image is distant and crops the upper/right crown. They must be revised if a club survey, photogrammetric set or scale-bearing current side view becomes available.

## Identification and confidence

### Placement

- **Exact object:** the single mature tree rooted in the circular/elliptical flower island on the right side of the user's image.
- **Course relationship:** Golf Digest reports Tree Island as 50 × 60 ft and 92 ft southeast of the so-called Island Green.
- **Visible site cues:** wooden bulkhead, dense yellow flower bed around the bole, open water on all sides and a single trunk/crown anchor.
- **Not this object:** the sparse tall pine-like trees behind the green, the broad woodland mass on the far right bank, or any tree on the green itself.

### Species

- **Accepted identification:** southern live oak, `Quercus virginiana` Mill.
- **Species confidence: 0.99 / very high.** Golf Digest's March 2026 history names both the botanical species and common name, reports the Tree Island specimen as about 70 years old, and attributes current-history details to TPC Sawgrass Director of Golf Course Maintenance Operations Lucas Andrews and PGA Tour officials.
- BIGGA's 2019 interview with then Director of Course Maintenance Jeff Plotts independently discusses the 17th's live oaks and maintenance of the flowers on Tree Island. This corroborates site context, though it does not alone identify the individual.
- **Alternatives rejected for this landmark:** bald cypress (`Taxodium distichum`), slash pine (`Pinus elliottii`), loblolly pine (`Pinus taeda`) and laurel oak (`Quercus laurifolia`). All occur plausibly in northeast Florida landscapes, but the course-history source explicitly identifies Tree Island's tree as `Quercus virginiana`.

### Architecture

- **Species-form confidence: 0.92 / high.** Multiple extension and botanical references agree on a broad, spreading, rounded, densely foliated crown, a short or divided trunk, large horizontal arching limbs and drooping branches.
- **Exact current-landmark architecture confidence: 0.58 / medium-low.** The supplied view confirms the isolated single bole, high visible clearance and a large crown, but the crown is cut off at the top and right. The historical views show the tree over time but are not current metric surveys.
- Preserve the landmark's recipe as `provisional-scale: true` until scale-bearing reference capture is obtained. Seed, architecture and placement can still be stable in the first implementation.

## Source and image evidence

No third-party raster has been copied into the repository. All copyrighted images remain research-only unless a specific open licence is stated.

### R1 — user-supplied course photograph

- Local research asset: user-supplied TPC Sawgrass 17th-hole overview (not distributed)
- Original source/licence: unresolved; research-only; do not publish or bundle.
- View: distant oblique over water toward the 17th and Tree Island.
- Evidence extracted:
  - Tree Island is the small bulkheaded island at image right, not the green in the centre-left.
  - The live oak reads as one pale-grey mature bole emerging through the flower bed.
  - The visible trunk is clean for several metres before large divisions, which makes this maintained landmark more upright/high-clearance than the archetypal low-branched lawn live oak.
  - A forked upper structure is visible, but much of the crown overlaps or is cropped by the right/top image boundary. It cannot support a defensible exact crown width.

### R2 — current Tree Island history and lead image

- Article: <https://www.golfdigest.com/story/players-championship-tree-island-history-weird-island-tpc-sawgrass-17th-hole-qa>
- Current lead image: <https://golfdigest.sports.sndimg.com/content/dam/images/golfdigest/fullset/2026/3/tree-island-tpc-sawgrass-lead-image.jpg.rend.hgtvcom.966.544.suffix/1773152481188.jpeg>
- Publisher/date: Golf Digest, 10 March 2026.
- Rights: all rights reserved; research-only.
- Evidence: exact species, approximately 70-year age, 50 × 60 ft island, 92 ft southeast placement, current landscape maintenance, birds using the tree as a perch/roost, and a planned replacement policy because the tree is integral to the course identity.
- Architectural use: current landmark silhouette and context. This is the highest-value additional course reference, but it remains a perspective photograph rather than a survey.

### R3 — February 1981 Tree Island archival whole-tree view

- Image: <https://golfdigest.sports.sndimg.com/content/dam/images/golfdigest/fullset/2026/3/tree-island-tpc-sawgrass-february-1981.jpg.rend.hgtvcom.966.644.suffix/1773152076543.jpeg>
- Source page: R2.
- Credit/rights: PGA TOUR Archive via Golf Digest; research-only.
- View value: early near-whole-tree/course view before decades of subsequent growth and maintenance. Useful for persistent trunk divisions and the island's original relation to surrounding earthworks, not for current dimensions.

### R4 — March 1982 Tree Island peninsula-stage whole-tree view

- Image: <https://golfdigest.sports.sndimg.com/content/dam/images/golfdigest/fullset/2026/3/tree-island-1982-tpc-sawgrass-mounds.jpg.rend.hgtvcom.966.644.suffix/1773151825814.jpeg>
- Source page: R2.
- Credit/rights: PGA TOUR Archive via Golf Digest; research-only.
- View value: course-opening context and an independent angle on the young landmark while connected by a land bridge. Do not copy the historical landscape connection into the present-day composition.

### R5 — 1996 and 1997 transition views

- 1996 image: <https://golfdigest.sports.sndimg.com/content/dam/images/golfdigest/fullset/2026/3/tree-island-when-it-was-peninsula-tpc-sawgrass.jpg.rend.hgtvcom.966.773.suffix/1773151233854.jpeg>
- 1997 image: <https://golfdigest.sports.sndimg.com/content/dam/images/golfdigest/fullset/2026/3/tree-island-1997-finally-an-island-tpc-sawgrass.jpg.rend.hgtvcom.966.644.suffix/1773151826079.jpeg>
- Source page: R2.
- Credit/rights: 1996 video screenshot and PGA TOUR Archive via Golf Digest; research-only.
- View value: two time-separated whole-site views bracketing removal of the land bridge. They show the tree as the invariant landmark while the site footprint changes. Use them to distinguish tree identity from landscape-stage identity.

### R6 — licensed mature form, Seminole County, Georgia

- Species page: <https://plants.ces.ncsu.edu/plants/quercus-virginiana/>
- Front/oblique image URL: <https://eit-planttoolbox-prod.s3.amazonaws.com/media/images/Quercus_virginiana_3_dT3uJzhzo7Ar.jpeg>
- Additional mature whole-tree image URL: <https://eit-planttoolbox-prod.s3.amazonaws.com/media/images/Quercus_virginiana_1_xwKhfmEbbRYN.jpeg>
- Photographer: Douglas Goldman, USDA.
- Licence: **CC BY-NC 4.0** as recorded by NC State Extension; attribution and noncommercial restriction apply.
- View value: mature open-grown whole-tree architecture. These references show that the species is normally much broader and lower-branched than the maintained Tree Island expression.

### R7 — licensed mature form and full form

- Species page: <https://plants.ces.ncsu.edu/plants/quercus-virginiana/>
- Mature form image URL: <https://eit-planttoolbox-prod.s3.amazonaws.com/media/images/Quercus_virginiana--_OfQKJ461OYhz.jpe>
- Photographer/licence: Lucy Bradley, **CC0** as recorded by NC State Extension.
- Full-form image URL: <https://eit-planttoolbox-prod.s3.amazonaws.com/media/images/Quercus_virginiana_f_4FvkJcGUviNq.jpe>
- Photographer/licence: Jim Robbins, **CC BY-NC-ND 4.0**; research reference only for a procedural interpretation because no-derivatives terms make modification/repackaging inappropriate.
- View value: independent mature silhouette references with visible crown depth and branch/crown integration.

### R8 — University of Florida full-form and canopy reference

- Source: <https://ask.ifas.ufl.edu/publication/ST564>
- Authoring body: UF/IFAS Extension.
- Rights: no open image-reuse licence located; research-only.
- View value: species-authenticated full-form and canopy images supporting the characteristic broad, dense, rounded spread and sinuous trunks/branches.

## Botanical and maintenance evidence

- **Golf Digest Tree Island history:** <https://www.golfdigest.com/story/players-championship-tree-island-history-weird-island-tpc-sawgrass-17th-hole-qa>
  - Names `Quercus virginiana`, reports the specimen at about 70 years old, and explains why the island and tree are maintained as a linked course identity.
- **BIGGA interview with TPC Sawgrass maintenance:** <https://www.bigga.org.uk/news-listing/just-how-do-they-mow-that-island-green.html>
  - Reports live-oak leaf shed in late February and 3,500 flowers on Tree Island in 2019; useful seasonal and site-management context.
- **UF/IFAS Southern Live Oak:** <https://ask.ifas.ufl.edu/publication/ST564>
  - Published mature range 60–80 ft high and 60–120 ft spread; broad spreading round dense crown; many sinuously curved trunks and branches; branches droop; mature bark grey to almost black, rough, deeply furrowed and blocky; leaves dark glossy green above and paler below.
- **NC State Extension:** <https://plants.ces.ncsu.edu/plants/quercus-virginiana/>
  - Published range 40–80 ft high × 30–100 ft wide; rounded spreading evergreen habit; alternate leathery leaves 2–5 in long; dark red-brown slightly furrowed bark description.
- **Clemson Cooperative Extension:** <https://hgic.clemson.edu/factsheet/live-oak/>
  - Independently characterises mature live oak as massive, picturesque and wide-spreading with large horizontal arching branches.
- **Missouri Botanical Garden:** <https://www.missouribotanicalgarden.org/PlantFinder/PlantFinderDetails.aspx?basic=Quercus+virginiana&isprofile=1&taxonid=280730>
  - Gives 40–80 ft height and 60–100 ft spread, with short trunk, low branching and a broad rounded crown.
- **Virginia Tech Extension:** <https://www.pubs.ext.vt.edu/content/pubs_ext_vt_edu/en/2901/2901-1056/2901-1056.html>
  - Describes a massive spreading evergreen shade tree and explicitly notes the need for a large branch/root spread area.

## Architecture extraction

### Trunk and root plate

- Species default: a short, massive, tapering bole with a wide root plate and major limbs beginning low. The trunk is an architectural mass, not a narrow pole under a floating crown.
- Tree Island modifier: maintain a single readable bole with first retained large scaffold around 24–30% of height. This reconciles the user image's high clearance with the species' broad mature form.
- The trunk should divide into 2–4 unequal codominant axes. One axis may remain visually dominant but must not continue as a straight conifer leader to the apex.
- Use non-linear taper, local swelling at attachments and a root flare extending 1.8–2.5 trunk radii. Do not generate freestanding buttress fins; this is not a Moreton Bay fig.
- Mature bark must transition from grey-brown to charcoal-grey, with deep longitudinal/blocky furrows on the bole and large scaffolds. Small outer limbs lighten toward muted grey-brown.

### Scaffold mechanics

- 6–9 primary structural axes, of which 2–4 act as codominant leaders.
- Attachments occur in an irregular vertical band rather than one clean branch-start plane. The Tree Island form should preserve 1–2 smaller retained/reiterated branches below the main fork so its clear-trunk transition is not linear.
- Lower primaries begin with lift, extend horizontally, sag under accumulated branch/crown weight, and turn upward at outer secondaries. The species signature is the combination of arch and load, not uniformly drooping endpoints.
- Use at least four branch orders at hero LOD: main axis → primary scaffold → secondary arch → tertiary/twig bearer.
- Forks are unequal. The continuation child should retain 58–76% of parent radius while one or two divergent children take the remaining visual mass.
- Add azimuthal torsion and independent sag planes. A front-correct limb that collapses into a straight line from the side fails.
- Tree Island modifier: reduce the longest low limb spans and increase lower-canopy clearance to reflect intensive course/flower-bed maintenance, while keeping broad outer arches in the mid crown.

### Crown topology

- Natural species derivative: crown wider than high, with a rounded upper envelope, irregular scalloped lower edge and 11–16 overlapping foliage lobes.
- Tree Island derivative: broad rounded-oval rather than monumental flat spread; provisional target 19.2 m width × 16.8 m depth on a 17.3 m tree.
- Crown density is high, but it must contain 3–5 irregular windows around major forks and beneath outer arches. A single opaque sphere loses the identifying limb structure.
- Do not make an umbrella ring. Foliage occupies secondary and tertiary branch volumes from inner-middle crown to tips, with local gaps corresponding to actual scaffold separations.
- Keep the lower crown asymmetric and scalloped. The top should contain several uneven lobe peaks rather than a Stone Pine dome arc or a generic smooth ball.

### Foliage

- Evergreen/semi-evergreen small broadleaf texture; in late-winter course imagery it can be temporarily sparse during leaf exchange, but the default course preset should be healthy and fully foliated.
- Leaves are alternate, leathery, elliptic to oblong, approximately 0.05–0.13 m long, dark glossy green above and paler grey-green below.
- Hero foliage should be generated as branch-aligned twig sprays with individually instanced or batched leaf quads near the camera. Distant LODs should replace leaves with lobe-following spray cards.
- Orient most leaf faces within 15–55° of horizontal, then add local twig-aligned pitch and roll. Preserve two-sided shading; a pure vertical cross-card treatment will vanish or form stars from above.
- Neutral-daylight palette:
  - main foliage `#304536`;
  - deep interior `#1d2b24`;
  - middle variation `#445b45`;
  - restrained tip light `#66785a`;
  - underside `#929989`.

## Exact proposed landmark recipe

Every field marked `NEW` requires a shared schema/generator capability. Values are deterministic authored targets, not inferred measurements.

```js
{
  schema: 'ff-tree-architecture',
  schemaVersion: 2,
  id: 'tpc-sawgrass-17-tree-island-live-oak',
  label: 'TPC Sawgrass 17 · Tree Island live oak',
  seed: 171982,
  architecture: 'broadleaf-sympodial',           // NEW shared family
  species: 'quercus-virginiana',
  form: 'maintained-island-landmark',             // NEW profile/modifier
  provisionalScale: true,                         // NEW provenance flag
  heightM: 17.3,

  trunk: {
    count: 1,
    spacingM: 0,
    baseRadiusM: 0.74,
    lean: 0.025,
    curve: 0.18,
    clearRatio: 0.27,
    forkHeightRatio: 0.31,                        // NEW
    forkHeightScatterM: 1.8,                      // NEW
    codominantLeaders: 3,                         // NEW
    flareRadiusM: 1.62,                           // NEW
    flareHeightM: 1.05,                           // NEW
    taperExponent: 1.46,                          // NEW
    localForkSwelling: 0.24,                      // NEW
    trunkPersistence: 0.44,                       // NEW
    barkFurrowDepth: 0.31,                        // NEW
    barkBlockScaleM: [0.12, 0.38]                 // NEW
  },

  branches: {
    primaryPerTrunk: 8,
    lowerPerTrunk: 2,
    reach: 1.08,
    rise: 0.29,
    droop: 0.18,
    whorls: 1,                                    // ignored by this family
    interiorSprays: 4,
    attachmentScatterM: 2.25,
    weightSag: 0.34,
    forkSpread: 0.54,
    outwardBias: 0.06,
    hierarchyDepth: 4,                            // NEW
    childrenPerFork: [2, 3],                      // NEW
    continuationBias: 0.67,                       // NEW
    departureAngleDeg: [36, 82],                  // NEW
    lowerScaffoldFraction: 0.24,                  // NEW maintained form
    gravityResponse: 0.74,                        // NEW
    tipRecovery: 0.43,                            // NEW
    torsion: 0.27,                                // NEW
    reiterationChance: 0.24,                      // NEW
    deadTerminalCount: 1                          // NEW restrained course form
  },

  crown: {
    widthM: 19.2,
    depthM: 16.8,
    heightM: 13.4,
    offsetXM: 0.55,
    flatness: 0.31,
    asymmetry: 0.19,
    cohesion: 0.76,
    coreFill: 0.42,
    foliageMode: 'broadleaf-twig-sprays',         // NEW
    distributionMode: 'branch-volume-lobes',      // NEW
    lobeCount: 14,                                // NEW
    lobeScaleVariance: 0.29,                      // NEW
    projectedOccupancyFront: 0.76,                // NEW
    projectedOccupancyTop: 0.81,                  // NEW
    crownWindows: 4,                              // NEW
    lowerEdgeScallop: 0.32,                       // NEW
    topPeakVarianceM: 1.15,                       // NEW
    clusters: 360,
    clusterScaleM: 0.92,
    leafCount: 3200,                              // NEW LOD0 target
    leafLengthM: [0.05, 0.13],                    // NEW
    leafWidthM: [0.022, 0.055],                   // NEW
    leafPitchDeg: [15, 55],                       // NEW
    leafTwistDeg: 42,                             // NEW half-range
    alphaTest: 0.31
  },

  materials: {
    bark: '#55534b',
    barkShadow: '#292c29',                        // NEW
    barkRidge: '#777066',                         // NEW
    youngBranch: '#756f62',                       // NEW
    foliage: '#304536',
    foliageShade: '#1d2b24',                      // NEW
    foliageMid: '#445b45',                        // NEW
    foliageTip: '#66785a',
    foliageUnderside: '#929989',                  // NEW
    roughness: 0.91,                              // NEW
    leafRoughness: 0.74                           // NEW
  },

  provenance: {                                   // NEW
    identificationConfidence: 0.99,
    architectureConfidence: 0.58,
    scaleConfidence: 0.42,
    referenceId: 'tpc-sawgrass-tree-island-2026'
  }
}
```

## Reusable species derivative

Create the generic library preset by applying these deltas to the landmark recipe, not by duplicating its generator:

```js
{
  id: 'southern-live-oak-open-grown',
  label: 'Southern live oak · mature open-grown',
  seed: 86441,
  form: 'open-grown',
  provisionalScale: false,
  heightM: 18.5,
  trunk: {
    baseRadiusM: 0.92,
    clearRatio: 0.18,
    forkHeightRatio: 0.23,
    flareRadiusM: 2.05,
    codominantLeaders: 4
  },
  branches: {
    primaryPerTrunk: 9,
    lowerPerTrunk: 3,
    reach: 1.24,
    lowerScaffoldFraction: 0.38,
    weightSag: 0.39
  },
  crown: {
    widthM: 25.0,
    depthM: 22.0,
    heightM: 15.2,
    lobeCount: 16,
    crownWindows: 5,
    projectedOccupancyFront: 0.78,
    projectedOccupancyTop: 0.83
  }
}
```

This 18.5 × 25 m derivative sits inside published mature ranges and yields a height-to-spread ratio of 1:1.35, appropriate for an open-grown but not record-setting specimen. Variation should be expressed through seed and bounded modifiers rather than unconstrained per-field randomisation.

## Generator and schema requirements

1. **Architecture dispatcher** — route `broadleaf-sympodial` separately from Stone Pine, eucalypt, fig, cottonwood and columnar-conifer logic.
2. **Recursive unequal forks** — generate 3–4 orders with continuation bias, child radius conservation, variable departure and local fork swelling.
3. **Four-phase weighted curves** — lift, outward load run, sag and terminal recovery, with independent torsion. A quadratic arch is insufficient for long live-oak scaffolds.
4. **Persistent trunk/codominant axes** — allow the bole to continue irregularly into the crown while losing conifer-like apical dominance.
5. **Branch-volume crown lobes** — lobes must be assigned to actual secondary/tertiary branch volumes; foliage cannot be a free-floating envelope fill.
6. **Crown-window constraints** — reserve spatial voids around selected major forks and beneath arches; enforce occupancy targets in front and top projections.
7. **Broadleaf spray primitive** — support small elliptic leaves, upper/underside colour, varied pitch and twig alignment. The pine-needle canvas and crossed terminal pads are unsuitable.
8. **Mature furrowed bark** — triplanar/noise or procedural UV treatment with deep dark furrows and lighter block ridges, continuing onto major branches without obvious texture stretching.
9. **Provenance fields** — persist identification, architecture and scale confidence independently so an LLM cannot mistake an authored dimension for a measured value.
10. **Form modifiers** — `open-grown`, `maintained-high-clearance`, `coastal-wind`, `storm-recovered`, `late-winter-leaf-exchange`, `veteran-hollow` and `young-course-tree` must be bounded, composable modifiers.
11. **Environment separation** — site composition references a tree recipe by ID and owns island/bulkhead/flower/water placement. GLB tree export excludes the site unless explicitly exporting a scene composition.
12. **Deterministic validation metrics** — compute height, crown width/depth, first-branch band, trunk count, branch order, projected occupancy, window count, triangles, draw calls and recipe hash.

## Variation system for thousands of assets

Expose a species-safe variation vector rather than letting an LLM mutate every numeric field directly:

```js
{
  age: 0.72,                 // scales bole, dimensions, fork complexity
  openness: 0.28,            // 0 dense to 1 porous; bounded by live-oak profile
  clearance: 0.64,           // pruning modifier, not a hard branch-start plane
  crownAsymmetry: 0.21,
  lowLimbReach: 0.38,
  stormHistory: 0.08,
  coastalWind: 0.12,
  leafExchange: 0.0,
  maintenanceIntensity: 0.71,
  orientationDeg: 18,
  seed: 171982
}
```

The profile compiler should map these normalised controls to validated recipe ranges. Reject incompatible combinations such as high `stormHistory` with zero scars/deadwood, `clearance: 1` with an abrupt ruler-straight attachment line, or a crown spread smaller than 0.75 × height for the mature open-grown form. Tree Island should be a locked named recipe plus explicitly versioned iterations, not an untraceable random sample.

## Course-landmark composition and placement

Tree geometry stays reusable. The optional composition should be stored independently:

```js
{
  id: 'tpc-sawgrass-17-tree-island',
  type: 'landmark-composition',
  treeRecipeId: 'tpc-sawgrass-17-tree-island-live-oak',
  treeTransform: {
    positionM: [0, 0, 0],
    yawDeg: 18,
    scale: 1
  },
  island: {
    footprintM: [18.29, 15.24],       // 60 × 50 ft, reported
    shape: 'maintained-irregular-ellipse',
    surface: 'pine-straw-and-seasonal-flowers',
    bulkhead: 'timber',
    flowers: { countReportedCurrent: 3000, seasonal: true }
  },
  relationToGreen: {
    direction: 'southeast',
    distanceM: 28.04                  // 92 ft, reported; verify datum before survey use
  },
  collision: {
    trunkRadiusM: 0.82,
    branchClearanceHeightM: 4.4,
    crownRadiusM: [9.6, 8.4],
    siteIsPenaltyArea: true
  }
}
```

Do not imply the reported 92 ft identifies a surveyed centre-to-centre datum; the article gives a relationship, not a coordinate specification. For a world-editor landmark, require a surveyed/orthophoto anchor before course-exact placement.

## Acceptance cameras and visual gates

All views use the same recipe, seed, materials and growth state.

### 1. Course-identification front three-quarter

- Perspective camera, eye height 1.7 m, distance 42–52 m, 45–55 mm equivalent field of view.
- Orient so the clear bole, at least two upper codominant axes and one long loaded lateral are readable.
- Target silhouette: 17.3 m high, approximately 19.2 m broad; rounded-oval, dense and uneven, not columnar.
- The tree must remain recognisable without the flowers or island.

### 2. Opposite side / depth proof

- Rotate tree exactly 90° relative to the front test; eye 1.7 m, distance 42–52 m.
- Crown depth target: 16.8 m, at least 84% of front width.
- Long branches must show out-of-plane torsion, sag and recovery. Reject flat fan geometry authored only for one photograph.

### 3. Orthographic top

- Camera centred over tree at 26–30 m, orthographic frame 24 × 24 m.
- Target footprint: irregular 19.2 × 16.8 m union of approximately 14 lobes.
- Reject a hollow ring, radial star, repeated circular pads or foliage that collapses to thin edge-on strips.
- Four major internal windows should be irregular and tied to branch gaps, not evenly spaced holes.

### 4. Under-crown architecture

- Eye 1.5 m, distance 8–12 m, angled toward the principal fork.
- Validate deeply furrowed bole, local fork swelling, diameter conservation, four-phase loaded limbs and non-linear attachment band.
- Foliage should be darker overhead with occasional paler undersides, not luminous lime cards.

### 5. Landmark-context view

- Place the tree on a neutral 18.29 × 15.24 m proxy island with the course composition disabled by default and enabled only for this gate.
- At 80–140 m, tree, island and water should read as a single memorable aiming/context landmark.
- The island flower colour must not tint the tree asset or hide a weak trunk silhouette.

### 6. Late-winter foliage check

- Apply `leafExchange: 0.35` as a temporary modifier.
- Reduce leaves in irregular branch-local patches and expose real twig structure; do not globally lower alpha or turn the whole crown translucent.
- Default exported library asset remains full healthy foliage unless the seasonal variant is requested.

## Runtime and LOD contract

The numbers below are target budgets to verify in the lab, not measured claims.

| Level | Geometry | Target triangles | Draw calls | Suggested distance |
| --- | --- | ---: | ---: | ---: |
| LOD0 hero | trunk + four branch orders + 2,800–3,600 instanced leaves | 24k–36k | 2–3 | 0–30 m |
| LOD1 course | trunk + three branch orders + 420–620 branch-aligned spray cards | 9k–15k | 2 | 25–85 m |
| LOD2 gameplay | trunk/major scaffold + 28–44 lobe cards | 2k–4k | 2 | 75–180 m |
| LOD3 distance | baked tree impostor, 4–8 azimuth frames | 2–16 | 1 | 160 m+ |

- Desktop target for first uncached LOD0 generation: **≤35 ms** in a worker on a current mid-range CPU; LOD1 ≤15 ms. Measure P50 and P95, never report a single warm run.
- Main-thread commit target: ≤4 ms by transferring prepared typed arrays or loading a cached GLB/geometry bundle.
- Cache key: generator version + species profile version + recipe hash + seed + LOD + material-atlas version.
- For hundreds/thousands of variants, compile recipes and geometry off the render thread, share bark/foliage materials, instance identical seed/LOD geometry, and retain only nearby hero geometry.
- Default GLB export should include LOD0 plus recipe/provenance metadata. A course runtime pack may store LOD1/2 and impostors separately rather than forcing every consumer to load hero leaves.

## Failure signatures

Reject an iteration if it shows any of the following:

- species labelled live oak but rendered with Stone Pine needle pads or a conifer whorl system;
- a tall straight trunk continuing cleanly to a central apex;
- all branches beginning at one horizontal clear-trunk line;
- evenly spaced radial branches or mirrored left/right scaffolds;
- a flat umbrella ring, smooth sphere, broccoli pads or hollow donut from above;
- crown narrower than height for the mature open-grown derivative;
- long limbs that rise continuously with no load sag, or droop continuously with no tip recovery;
- side view collapsing to a thin fan;
- bright, large generic leaves rather than dense small dark evergreen texture;
- vertical crossed cards forming starbursts in top view;
- smooth pale bark, eucalypt mottling or fig buttresses instead of dark mature furrows;
- tree geometry depending on flower/island scenery to be recognisable;
- background pines/cypresses accidentally included in the single-tree asset;
- current Tree Island landmark represented by the historical 1982 land bridge;
- exact scale claimed as surveyed when it is only authored from distant imagery.

## Course-library categorisation

- **region:** southeastern United States / warm temperate and subtropical coastal landscapes;
- **species:** `Quercus virginiana`;
- **leaf retention:** evergreen to semi-evergreen with late-winter leaf exchange;
- **architecture:** broadleaf sympodial, spreading/arching;
- **course roles:** signature landmark, target tree, lateral hazard, green/tee backdrop, shade tree, route divider;
- **specific landmark role:** isolated visual anchor on Tree Island beside the 17th at TPC Sawgrass;
- **placement warning:** very broad root and branch spread; generic mature variants require a large protected rooting zone and should not be placed against paths or tightly maintained play surfaces without an explicit maintained-form modifier.

## First implementation order

1. Implement and visually accept `southern-live-oak-open-grown` against the licensed whole-tree references.
2. Validate its front, exact 90° side and top footprint before adding course modifiers.
3. Apply `maintained-high-clearance` and reduced low-limb reach to create the Tree Island form.
4. Iterate the landmark only against current Tree Island references; keep the provisional scale flag visible in the UI.
5. Add the separate site composition and verify the 50 × 60 ft island read at course distance.
6. Benchmark all LODs and store the recipe hash, generator version, screenshots and measured metrics in the iteration record.

This order makes the result a reusable species generator first and a faithful course landmark second, while preventing the site's flowers and isolation from masking weak live-oak architecture.
