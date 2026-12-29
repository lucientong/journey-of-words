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
