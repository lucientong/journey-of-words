# Local curatorial reader

This is a separate, loopback-only draft reader. The production build has no
entry point into it. Run `npm run check` for the synthetic examples, including
the bilingual browser tests. CI needs no review files.

For an independently checked local review, keep the configuration under
`.local/config.json` in the worktree. The configuration takes an absolute
`root`, relative `manifest` and `report` paths, their independently verified
SHA-256 values in `manifestHash` and `reportHash`, the relative directory
`inputs` for the manifest's review inputs, and a `focus` object mapping each
package version to an ordered subset of its allowed claim IDs. Membership
determines the initial selection. The manifest controls the reading order.

From the worktree root, run the following command with the verified byte
digest of that configuration.

```sh
node scripts/curation/serve.js "$CONFIG_SHA256"
```

Open http://127.0.0.1:4176/ directly on this machine. Stop with Ctrl+C.
The reader verifies the pinned snapshot at startup. Restart after changes.
Hashes detect changes to a trusted input set. They cannot establish reviewer
identity or grant publication rights.

The reader accepts only a partial local review against unmodified draft
records. A mismatch stops the server before it binds. Each entry contains
its entire approved context. Source links leave the reader only on explicit
navigation. No draft, projection or screenshot belongs in Git or `dist`.
Keep local checks and captures under the ignored `.local/` directory.
Do not forward the port, serve the workspace, or share private review links.
