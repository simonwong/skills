# notesync

An autosaving note client. Edits are sent to a simulated remote in the
background, with debouncing and automatic retries.

Requires Node 22. No dependencies.

## Run

```
npm start            # edits the note "scratch"
npm start -- ideas   # edits the note "ideas"
```

Each line you type replaces the note content. Status changes are printed as they
happen. Press Ctrl+D to flush pending changes and exit.

## API

### `new Syncer()` (`src/syncer.js`)

An `EventEmitter`.

- `edit(noteId, content)`: replace the content of a note. The note becomes
  `dirty` and is saved 500 ms after the last edit.
- `status(noteId)`: one of `saved`, `saving`, `dirty`, `retrying`.
- `flush()`: returns a promise that resolves when everything is saved.

Events:

- `status` `(noteId, status)`: emitted whenever a note's status changes.
- `retry` `(noteId, error, waitMs)`: emitted when a save fails and will be
  retried after `waitMs`.

Failed saves are retried with exponential backoff: 1 s, 2 s, 4 s and so on,
plus random jitter.

### `remote` (`src/remote.js`)

A simulated server. Requests take 50 to 400 ms and about 15% fail with a network
error. State lives in memory for the lifetime of the process.

- `save(noteId, content, baseVersion)`: stores the content and resolves with
  `{ version }`. Versions start at 1 for each note.
- `load(noteId)`: resolves with `{ content, version }`. An unknown note loads as
  `{ content: '', version: 0 }`.

## Guarantees

- After `flush()` resolves, the remote holds the latest content of every note.
- An older save never overwrites newer content on the remote.
- The wait between retries never exceeds 30 s.
- A note whose status is `saved` matches the remote exactly.
