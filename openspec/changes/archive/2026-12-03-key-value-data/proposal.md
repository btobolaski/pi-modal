# Proposal

## Why

An extension can ask which mode is selected, but it cannot ask what that mode wants the extension to do. A mode author should be able to configure a consumer once in the mode file rather than making the consumer recognize particular mode names.

## What Changes

- Recognize optional `data` in mode frontmatter: a mapping from Pi-parsed string keys to string values. pi-modal neither reserves keys nor interprets, trims, or coerces the strings.
- Return that mapping as read-only `data` on the existing `pi-modal:query` snapshot for the selected, ready mode. Omit the field when the mode has no `data`, is `auto`, or is unavailable. An explicit `data: {}` returns an empty mapping.
- **BREAKING** for mode files already using the previously ignored `data` field: a valid mapping becomes visible to querying extensions; an invalid `data` field makes that definition invalid. Other unknown frontmatter remains ignored.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `session-modes`: Let a mode declare opaque string pairs and let in-process extensions read them from the selected mode’s session-scoped snapshot.

## Impact

Changes mode discovery and the ready `ModeSnapshot` type in `index.ts`, the existing discovery/query checks, and the writing and querying examples in `README.md`. No new event, dependency, or session-entry format. Data is not prompt content; pi-modal does not act on a consumer’s keys. The change carries a delta for `openspec/specs/session-modes/spec.md`; the base spec remains unchanged by this proposal and will be updated when the delta is synced or archived.
