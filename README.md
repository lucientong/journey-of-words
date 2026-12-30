# The Journey of Words · 词语的旅行

A bilingual, static concept atlas. This development build contains one **fictional interaction demo**. The forms, dates, people, places, documents, arguments and review states in the demo are invented. It makes no historical claims.

## Run

Use Node.js 22 and npm. This repository uses Git's SHA-256 object format.

```sh
npm ci --ignore-scripts
npm start
```

Open [the atlas](http://127.0.0.1:4173/) or its [text catalog](http://127.0.0.1:4173/text.html). The server binds to loopback and serves only the build allowlist. Restart after edits. Opening the source HTML from disk bypasses the generated data and catalog.

## Explore

Select **导览** for five stops, or browse the globe, timeline and list. Select a record to read a passage and its interpretation. Compare pins a second card. Search by form, language, sense or source. EN switches interface labels. Some source annotations exist only in Chinese.

- The slider sets an inclusive cutoff. The step buttons move between bounded attestation dates. Open dates have a separate list. A shaded interval indicates uncertain dating.
- Solid arrows require explicit evidence. Only a subset with separate geographic support can appear on the globe. Dashed hypotheses are optional and confined to the graph. A double line marks documented continuity. Gaps do not imply disappearance.
- Use Tab and Enter or Space to select controls, arrow keys to rotate a focused globe or move between graph records, Home to recenter the globe and Escape to close the places dialog. The atlas respects reduced motion. A flat map and lists preserve access without WebGL.
- The URL fragment records the dataset version, concept, selected ID, cutoff, language, view, search, hypothesis toggle and comparison. Copying a link also shares the current search text.

## Build and test

```sh
npx playwright install --only-shell chromium
npm run check
```

`npm run build` validates the fixture, copies only listed resources and generates a plain HTML catalog. The total gzip budget for the files in `dist/` is 200 KiB. Builds work offline after dependencies are installed. Runtime code uses browser APIs and local assets. There is no remote API, telemetry or deployment step.

`npm test` checks schema and cross-record rules, chronology, graph and geographic eligibility, projection and asset integrity. `npm run e2e` tests the existing build with headless Chromium at five viewport sizes, including touch emulation, reduced motion, keyboard access, context loss, no WebGL and no JavaScript. Screenshots are local in `test-results/`.

## Evidence boundary

- [Schema 1.0.0](schema/exhibit.json) defines concepts, forms, senses, sources, evidence, attestations, relations and continuity claims. [Semantic checks](scripts/validate.js) run at build time. [Rendering rules](src/model.js) filter edge eligibility without inventing links.
- [The fixture](test/fixtures/atlas.json) is the sole build input for exhibits. The tour, vocabulary and record IDs are scoped to this fixture. Historical import is disabled. Independent source, rights, interpretation and dependency review with a version-bound manifest is still required before adding a historical exhibit.
- The original local prototype and its notes are preserved separately under `prototype/01/` in the originating workspace. They are excluded from the public tree and build.
- [Map data and regeneration instructions](assets/NOTICE.txt) cover the public-domain Natural Earth land layer. Modern shorelines are for orientation only.

Code is provided under the [MIT license](LICENSE).

## Historical intake preflight

This branch has **no approved historical packages**. The browser and the static build still accept only the named synthetic exhibit. Real research files are never discovered by scanning directories. Historical test cases are constructed in memory from invented records. They are never written to the site.

[Review preflight](scripts/review.js) checks a proposed, separately prepared bundle. It cannot promote records or grant permissions.

1. `reviewPlan(data, roots)` validates all records and follows explicit evidence, counterevidence, alternative readings, grouped branches, anchors, earlier loans and source references. Roots are attestation, evidence, relation or continuity IDs from one concept. The plan lists record revisions, dependency fingerprints and excluded IDs. It does not output exhibit text.
2. `checkManifest(data, manifest)` matches schema and dataset version, mode, package digest and sorted roots. There must be exactly one approval per reachable ID. Each binds ID, rev, dependencies, scope (`display`, `excerpt` or `link_only`), reviewer, calendar date and an approved decision. Fingerprints use SHA-256 of UTF-8 JSON.stringify output with dependencies sorted by ID. Changing a shared source invalidates its dependents. Object key order matters. Treat any mismatch as requiring recheck.
3. `preflightHistorical` additionally requires a separately reviewed manifest digest in the code-owned allowlist. It is empty. A digest checks identity only. The independent reviewer must still verify attribution, rights, interpretation and whether the evidence actually supports the claim. There is no publishing command.

The review field describes workflow. Draft or rejected records block the proposed package. Reviewed records still require approval. The status field describes the claim. Contested claims require dissent or reciprocal supported alternatives. Unknown is reserved for bounded evidence gaps as a claim status. A missing or uncertain date is not itself a statement about continuity. Negative evidence alone cannot establish a documented break.

The evidence index works independently of the globe. A standalone evidence record uses its stable ID as `sel`. **Locate evidence** adds the evidence ID as `e` and its source ID as `src` to the owning selection. A mismatched owner, source, version or duplicate parameter clears the display. Missing translations are marked. Only reviewed HTTPS links to public-style DNS names are eligible for display. No remote document is fetched by the app, and the URL check does not validate a site's availability, ownership or redirects.
