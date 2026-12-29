# Static exhibit preview

This local-only entry point shares the atlas globe and the curatorial evidence
reader. It constructs an in-memory map of static responses and binds only to
127.0.0.1 on port 4180. It never writes to dist. The ordinary build still
contains the synthetic dataset alone.

Run the following from this worktree with a separately verified configuration
digest. Use an ignored .local/config.json with root, manifest, manifestHash,
inputs and optional comparisons as described in ../curation/README.md. This
entry accepts only the independently pinned proposed-content contract. The
local reading contract is ineligible. Exclude all supplementary material.

```sh
node scripts/exhibit/build.js "$CONFIG_SHA256"
```

The projection walks each entry's dependency and required-context sets to
a fixed point, checks both directions of membership and emits only allowed
scalar paths. The only reading material is approved summaries, qualifiers
and bibliographic links. The land silhouette is the atlas orientation layer.
This contract provides no locations, so the globe receives no points or routes.

A digest verifies byte identity only. The caller must already trust the
configuration and review digest. No input grants release permission. Check
destination links and site terms separately before any future publication.
Do not expose the port or archive this snapshot. Run npm run check to
exercise the synthetic contract without any private files.
