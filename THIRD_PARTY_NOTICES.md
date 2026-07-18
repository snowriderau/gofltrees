# Third-party notices

## EZ-Tree kernel adaptation

Portions of `src/vendor/ez-tree-kernel/` are adapted from
[`@dgreenheck/ez-tree`](https://github.com/dgreenheck/ez-tree) version 1.1.0,
pinned to commit `dcf309bd86bd521083d9c70f01f2de45fdc7c457`.

Copyright (c) 2024 Daniel Greenheck

MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

Tree Architecture Lab modifications are documented beside the snapshot in
`src/vendor/ez-tree-kernel/README.md`. In summary, the adaptation separates
deterministic skeleton growth from meshing, exposes stable branch and foliage
identifiers, removes app/DOM/texture-loader dependencies, adds repeatable LOD
meshing, selects safe index widths, merges output to two meshes, and defines
explicit geometry/material disposal ownership.

## EZ-Tree texture assets

`public/textures/ez-tree/` contains texture assets from the published
`@dgreenheck/ez-tree` 1.1.0 npm package.

- The ash, aspen, oak and pine leaf cutouts are distributed under the EZ-Tree
  MIT licence reproduced above.
- The birch and pine bark map sets originate from TextureCan; the oak and
  willow bark map sets originate from Poly Haven. All four bark sets are
  released under the Creative Commons CC0 1.0 Universal dedication.

Exact source links, file groupings and the asset-level licence notice are in
`public/textures/ez-tree/LICENSE.md`.
