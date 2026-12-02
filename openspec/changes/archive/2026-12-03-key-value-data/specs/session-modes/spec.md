# Spec Delta

## ADDED Requirements

### Requirement: Mode-defined string data

A custom mode SHALL accept an optional `data` mapping in its YAML frontmatter. Its keys SHALL be the property names returned by Pi’s frontmatter parser; every value SHALL be a string. pi-modal SHALL preserve all parsed strings without imposing content restrictions or assigning them meaning. A present but invalid `data` field SHALL count as an invalid configuration under “Custom mode files”, excluding only that definition. Unrelated frontmatter SHALL remain ignored.

#### Scenario: Arbitrary strings belong to the consumer

- **WHEN** a valid mode specifies `data: {"": "", " Review/β ": "  On  ", "replace_mode": "custom", "__proto__": "literal"}`
- **THEN** all four pairs are available exactly as parsed, including empty strings and surrounding spaces
- **AND** none of the keys changes the mode’s prompt operation or adds text to its instructions

#### Scenario: YAML scalar spelling

- **WHEN** a mode specifies `data: {01: "true", "02": "01"}`
- **THEN** the keys are `"1"` and `"02"` as returned by Pi, and their values are the strings `"true"` and `"01"` respectively

#### Scenario: Invalid data is not partially accepted

- **WHEN** a mode declares `data` as null, a scalar, a sequence, or a mapping containing a non-string value such as `false`, `1`, null, a list, or a nested mapping
- **THEN** discovery reports the file and identifies `data` as invalid rather than dropping entries or converting values to strings
- **AND** `auto` and unrelated valid modes, including those with unknown frontmatter fields, remain selectable

## MODIFIED Requirements

### Requirement: Read-only session-scoped mode discovery

Other in-process extensions SHALL be able to query a read-only snapshot with `sessionId`, `id`, and `ready`. Ready snapshots SHALL omit `reason` and include read-only `data` exactly when the selected mode declares it. Unavailable snapshots SHALL omit `data` and include a nonempty actionable `reason`. Queries SHALL NOT change state or expose instructions. Wrong-session requests SHALL receive no response; uninitialized or shut-down instances SHALL NOT expose stale ready state.

#### Scenario: Ready auto and custom snapshots

- **WHEN** a consumer queries the active session while auto or a valid custom mode is selected
- **THEN** it receives that session's mode identity with `ready: true` and no reason, instruction text, or mode-changing API
- **AND** `auto` and a mode without `data` omit the field entirely; a mode declaring `data: {}` returns an empty mapping

#### Scenario: Selected data on the existing query

- **WHEN** a ready mode defines `data: {"example/style": "brief"}` and an extension emits `pi-modal:query` for its session
- **THEN** the callback receives `snapshot.data["example/style"]` equal to `"brief"` without needing to inspect the mode file or know its name
- **AND** looking up an undeclared key such as `toString` yields `undefined`, not an inherited property

#### Scenario: Selection while a request is in flight

- **WHEN** a valid mode choice is accepted while an agent request is already running
- **THEN** the snapshot reports the new selected id immediately, not an assertion about the in-flight request
- **AND** the next agent inference applies that selection
- **AND** the query returns only the new selection’s data, never keys from the previous mode

#### Scenario: Unavailable and wrong-session snapshots

- **WHEN** the current saved mode is unavailable
- **THEN** the active session's query returns its requested id, `ready: false`, and a nonempty actionable reason, without `data` even if that mode previously supplied it
- **AND** a request naming another session receives no snapshot

#### Scenario: Consumer mutation and concurrent sessions

- **WHEN** a consumer attempts to modify its snapshot or a nested data entry, or two sessions select different modes
- **THEN** neither consumer can change the selected mode or the data observed by subsequent queries in either session

#### Scenario: Read data from the restored definition

- **WHEN** an author changes a mode’s data and that mode is reselected or restored from the active branch
- **THEN** a new query reflects the current definition, while an earlier snapshot retains its original pairs
- **AND** the saved selection records the mode id, not a copy of its data
