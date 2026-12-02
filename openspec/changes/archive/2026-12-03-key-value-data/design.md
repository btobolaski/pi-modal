# Design

## Context

In `index.ts`, `discoverModes()` already reads each file with Pi’s `parseFrontmatter` and returns either a validated mode or a file-specific diagnostic. Selection and branch restoration use that same catalog. The synchronous `pi-modal:query` handler builds a frozen snapshot from the current selection; it does not read files.

## Goals / Non-Goals

**Goal:** Carry a validated dictionary from mode discovery to the existing ready snapshot without changing the selection lifecycle.

**Non-goals:** No query for inactive modes, change broadcast, file watcher, prompt interpolation, UI display, or interpretation of keys by pi-modal.

## Decisions

1. **Use one optional `data:` mapping, not arbitrary top-level fields.** This keeps metadata separate from `replace_mode` and leaves unrelated frontmatter alone. Validate an explicitly present field as a plain record with string values; do not mistake null, arrays, or other YAML-derived object types for an empty record. Use Pi’s parsed property names rather than parsing the YAML a second time. Verified with the project's Pi 1.5.0 `parseFrontmatter`: `data: {01: "true", "02": "01"}` produced entries `[["1", "true"], ["02", "01"]]`.
2. **Build a read-only dictionary once, not once per query.** Copy only the validated own entries into a null-prototype dictionary and freeze it. Names such as `constructor`, `toString`, and `__proto__` then behave like any other key, and a lookup for an absent key cannot find an inherited value. Since all values are strings, one freeze suffices for the dictionary; the handler still freezes a fresh outer snapshot. No recursive freezer or per-consumer copy is needed.
3. **Extend only ready snapshots.** Use `data?: Readonly<Partial<Record<string, string>>>` on the ready variant of `ModeSnapshot` and the internal mode: a present entry is always a string, but a lookup can miss. Include it only when declared, even when empty. Do not spread the whole mode into the snapshot: `body` and `operation` remain private. A later selection or restore supplies a new mode; unavailable states carry only identity and reason. Keep `pi-modal:mode` entries as `{ id }` rather than persisting another copy of file content.

## Risks / Trade-offs

- Previously ignored `data` can become visible or invalidate a file → document the new public meaning and how to migrate. Mode authors control the mapping; any querying in-process extension can read it.

## Migration Plan

Modes without `data` and consumers that only read identity/readiness need no changes. If a mode already uses `data` privately, rename that field to keep it ignored, or convert it to the public string mapping and quote non-string scalars intended as text. Reselect the mode or reload Pi after editing. Reverting the extension makes `data` ignored again; there are no stored entries to migrate.
