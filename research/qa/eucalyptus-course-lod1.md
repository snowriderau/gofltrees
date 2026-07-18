# Eucalyptus Course LOD1 export acceptance

Date: 2026-07-18

Scope: static distant-course exports derived from the four current Eucalyptus signature drafts. This does not change their one-view evidence status or advertise species support.

## Derivation

- Keep the source recipe, seed, trunks, leaders, primary scaffolds, lower limbs, branch orders, foliage carriers and materials unchanged.
- Set leaf units per carrier to `max(8, round(source count * 0.235))`.
- Set leaf size to `source size * 1.5`.
- Keep merged wood plus merged foliage: two draw calls.
- Export the derived recipe and GLB with matching `.lod1` filenames and record both the source and effective recipe hashes.

The 1.5× size cap was selected after comparing 2.06× and 1.5× renders. The larger transform kept approximate aggregate face area but made individual leaf paddles too readable and inflated the young crown depth by 8.9%. The accepted 1.5× transform keeps every measured crown extent within 3% of the detailed source.

## Geometry results

| Draft | Detailed triangles | LOD1 triangles | Remaining | Detailed GLB | LOD1 GLB | Remaining bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Blackbutt-labelled broad open-grown | 247,756 | 123,446 | 49.83% | 21.79 MiB | 9.94 MiB | 45.6% |
| Blackbutt-labelled thin tall | 242,104 | 119,364 | 49.30% | 21.31 MiB | 9.60 MiB | 45.1% |
| Spotted Gum-labelled mature | 205,520 | 108,022 | 52.56% | 17.94 MiB | 8.65 MiB | 48.2% |
| Young red/spotted-gum-labelled | 65,172 | 32,264 | 49.51% | 5.65 MiB | 2.43 MiB | 43.0% |

All eight builds have exactly two draw calls. Detailed and LOD1 wood position buffers are byte-identical. Primary scaffold event arrays, retained-primary counts, lower-limb counts, spray counts and carrier-path counts are identical.

Warm Node build medians for LOD1 were 195 ms broad, 173 ms thin, 155 ms mature and 46 ms young. The studio also reports the actual current build time after every profile switch.

## Envelope continuity

Percent change from the detailed source, measured from generated geometry bounds:

| Draft | Height | Front width | Side depth |
| --- | ---: | ---: | ---: |
| Broad open-grown | 0.0% | -0.2% | +0.8% |
| Thin tall | 0.0% | 0.0% | +0.8% |
| Mature broad shoulder | 0.0% | +1.4% | +1.0% |
| Young upright | -0.6% | +1.8% | +2.9% |

## Fixed-view review

Front detailed/LOD1 comparisons and LOD1 side/top renders were captured at fixed seeded views. The broad form retains its low surviving limbs and open crown windows; the thin form remains tall and vase-like; the mature form retains its broad shoulder without a dominant central spear; and the young form retains its narrow persistent leader. At the full-tree review distance, 1.5× leaves remain legible as foliage rather than coarse paddles.

Acceptance: pass for a static distant-course LOD1 export. Runtime switching should use a distance band or cross-fade; instant replacement at close range will still reveal a foliage-density change.
