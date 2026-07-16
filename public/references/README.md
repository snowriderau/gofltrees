# Reference image status

These images are visual QA inputs for matching a specific supplied tree or course context. They are not generated assets and they are not automatically licensed for redistribution with an open-source release.

## User-supplied, review-only

- `bonnie-doon-h12.jpg` — supplied Bonnie Doon course photograph; target is the mature triple Stone Pine.
- `bonnie-doon-h4.png` — supplied Bonnie Doon course capture; target is the twin Stone Pine.
- `diablo-h18-source.png` — supplied Australian Golf Digest page capture; target is the isolated mature oak at Diablo 18.
- `diablo-course-context.jpg` — supplied course context image.
- `prairie-dunes-h12-source.png` — supplied Australian Golf Digest page capture; target is the foreground Cottonwood gate at Prairie Dunes 12.
- `prairie-dunes-h15-context.jpeg` — supplied Chute context image.
- `mpcc-cypress-source.png` — supplied Australian Golf Digest page capture; target is the foreground wind-shaped Monterey Cypress form at MPCC Shore 11.
- `tpc-sawgrass-17-source.png` — supplied course image; target is the single tree on the separate right-hand island.

The browser applies explicit crop/focus metadata from `src/tree-catalog.js` so a human and an LLM review the same target, not the uncropped source page.

Review-only and research-only pixels are excluded by `.gitignore` from the public repository. Local contributors may place authorised references at the documented paths; the UI falls back to a generated silhouette when an image is unavailable. The procedural recipes and exported tree geometry do not contain these raster images.

## Licensed reference

- `river-red-gum-source.jpg` — Mark Marathon, “Eucalyptus camaldulensis tree,” Wikimedia Commons, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), original: <https://commons.wikimedia.org/wiki/File:Eucalyptus_camaldulensis_tree.jpg>. The browser crop is a presentation crop only; the source pixels are unchanged.

## Research-only reference

- `spotted-gum-source.jpg` — City of Glen Eira classified-tree register image for a mature Spotted Gum at Murrumbeena Road: <https://www.gleneira.vic.gov.au/our-city/classified-trees/classified-tree-register/94ctr2021-murrumbeena-road>. It is retained only for local visual comparison and must be excluded from an open-source release unless redistribution permission is confirmed.
