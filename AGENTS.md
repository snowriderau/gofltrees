# Tree Architecture Lab agent instructions

Operate this repository as a standalone tree-authoring tool. Do not read, run or modify the downstream FairwayFinda world-editor worktree.

## Start here

1. Run `npm run tree -- catalog --json` before choosing a baseline.
2. Use `.codex/skills/tree-architecture-lab/SKILL.md` for image-led authoring work.
3. Validate edited recipes with `npm run tree -- validate <file> --json`.
4. Run `npm test` and `npm run build` after source or catalog changes.

## Evidence rules

- Require at least three independent whole-tree references for a new species/form: signature/front, side/oblique, and aerial/crown footprint where obtainable.
- Record the direct source page, image URL if available, access date, and licence status.
- Treat Google Images as discovery only. Never commit downloaded reference imagery unless its reuse licence is explicit and compatible with the future repository licence.
- Separate species identification confidence from architectural observations. Similar Eucalyptus species are not reliably identified from a distant crown photograph alone.
- Do not advertise a species as supported until its architecture family, foliage type, three-view renders and acceptance notes exist.

## Editing rules

- Preserve built-in iterations; add a new revision instead of silently changing an accepted historical recipe.
- Keep course landmarks separate from reusable species/form presets.
- Foliage must remain attached to generated branch endpoints unless a documented architecture family specifies otherwise.
- Keep the runtime target visible: merged bark and foliage meshes, normally two draw calls.
- Never overwrite an exported recipe. The CLI intentionally creates new files with exclusive-write semantics.

## Agent roles

- Reference research: `.codex/agents/tree-reference-researcher.md`
- Recipe authoring: `.codex/agents/tree-recipe-author.md`
- Visual QA: `.codex/agents/tree-visual-qa.md`
