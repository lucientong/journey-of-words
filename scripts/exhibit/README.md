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

## Offline inspection

Run `node scripts/exhibit/offline.js "$CONFIG_SHA256"` with the same trusted
inputs. Validation finishes before a new private directory under .local is
created. Open its index.html directly from disk. No service is needed.
The document embeds the first-party modules, reference silhouette and
projected JSON, with a policy blocking network fetches. Bibliographic links
still require an explicit click and an internet connection.

Use `shasum -a 256 -c SHA256SUMS` inside that directory to check the three
files. Rebuilding identical inputs produces identical files in a new
directory. Keep this review copy local. It contains restricted material.

## Separate local group review

An explicitly paired local review can add independent topics to the offline
file only. Both configuration digests must come from a trusted review.
The additional ignored .local/groups.json names its root, manifest,
manifestHash, mapping, prior, priorReport, selected groups and firstReview
digest. The latter binds this inspection to a particular first selection.

```sh
node scripts/exhibit/offline.js "$CONFIG_SHA256" --local-groups "$GROUPS_SHA256"
```

The two input contracts are validated separately. Only their projected
readings share a file. Each fragment retains its own review, version, package
digest and record revision. Group membership is atomic, including when
filters match only one relation or date. Open bounds and undated notes are
separate from edition dates. A shared citation does not imply multiple
independent sources. Keep all link credits and free-access conditions.
The option grants no right to publish the output or redistribute sources.

## Immersive offline view

Run the following from the project root to build a synthetic example and
exercise the stage in the Playwright Chromium headless shell. The tests
use software WebGL and require the cached browser for the lockfile version.

```sh
node test/immersive/mock.mjs
node test/immersive/verify.mjs
```

Open `.local/simulation/index.html` directly. The globe can be rotated by
dragging or with arrow keys. Home resets the camera. Choose a document
date to change the selection, then activate a term or an arrow for evidence.
Escape closes the drawer. The list gives keyboard access to all matching
entries in the selected topic. Dates without exact years stay separate.

For a private review with independently verified configuration digests, the
existing offline command accepts an explicit view flag.

```sh
node scripts/exhibit/offline.js --stage "$CONFIG_SHA256" --local-groups "$GROUPS_SHA256"
```

Only the offline builder uses this flag. The default preview, previous HTML
and synthetic site build are unchanged. Control positions are resolved
within each verified selection before composition. Only the positions of
approved controls enter the geometry. A missing, mismatched or cross-slice
endpoint rejects the build. No coordinates or geographic edges are supplied.
The new local directory, screenshots and inputs must stay private.
