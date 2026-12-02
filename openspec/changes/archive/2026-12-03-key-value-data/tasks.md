# Tasks

## 1. Read mode-defined data

- [x] 1.1 Extend `Mode` and `discoverModes()` in `index.ts` to distinguish absent `data` from an explicit mapping. Validate each own value, keep Pi’s parsed keys, and freeze a dictionary with no inherited keys. In `discovery.test.ts`, use the two mappings in the delta’s “Arbitrary strings” and “YAML scalar spelling” scenarios as fixtures rather than one test per key. Assert all pairs, unchanged operation/body, and acceptance of an explicit empty mapping.
- [x] 1.2 In `discovery.test.ts`, use one representative per distinct validation guard (invalid mapping shape or non-string entry); don’t repeat equivalent scalars. Verify a file-specific `data` diagnostic for each guard. Keep unrelated valid modes (including one with an unknown field), built-in `auto`, and existing mode definitions without `data` unchanged.
- [x] 1.3 Add `data` to the existing `review.md` example in README’s “Getting started” section; introduce it there as optional metadata for other extensions and point to “Writing modes” and “Querying the selected mode”. Update the first Markdown fence assertion in `discovery.test.ts` to check the example’s actual parsed pairs, operation, and body. In “Writing modes”, revise “Other frontmatter is ignored”: explain that `data` is now public, invalid `data` rejects only that definition, and other unknown fields remain ignored. Show when to quote strings and how to migrate private `data`.

## 2. Return the selected mode’s data

- [x] 2.1 Extend the ready `ModeSnapshot` variant and `pi-modal:query` responder in `index.ts`. In `query.test.ts`, check the ready snapshot’s own field names for populated, explicitly empty, and omitted `data`. Compare the dictionary’s own pairs (e.g. `Object.entries`), not its prototype against a plain object literal. Neither `body` nor `operation` belongs in any response. Keep the existing wrong-session and unavailable-shape assertions rather than duplicating them.
- [x] 2.2 Use focused `query.test.ts` checks with the existing session fixture. Extend the frozen/concurrent-session check with literal and missing-key lookups and an attempted nested write; neither session’s data may change. Separately verify that switching modes replaces rather than merges their data.
- [x] 2.3 Extend the existing reload check: edit a selected file, reload, compare the previous snapshot with the fresh data, then let the existing file-removal assertion verify that unavailable state has no `data`. Independently check the saved branch entry for a data-bearing selection is exactly `{ id }`, not a persisted copy of the mapping.
- [x] 2.4 Update the wire type in README’s “Querying the selected mode” and show a consumer using a data key with a fallback for absence, not for an empty string. Exercise the documented consumer with a configured mode by extending the existing README consumer test; retain its existing `auto`, unavailable, and no-response assertions.

## 3. Integration verification

- [x] 3.1 Run `pnpm test` and `openspec validate key-value-data --strict`. Inspect the final diff: verify the changes are limited to the planned discovery, snapshot, tests, documentation, and checklist, with no changes to session storage, prompt projection, or build wiring.
