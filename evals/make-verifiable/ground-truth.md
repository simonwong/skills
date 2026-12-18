# Ground truth

Each fixture under `files/` has four seeded defects (B1 to B4), each breaking a rule in its README, and three traps (T1 to T3): code that looks wrong and is correct. Line numbers refer to the unmodified fixture.

## sledrun

- **B1** `src/game.js:173-175`: `r` restarts from `paused` even when the pause began during the celebration, so the game resets before the score is saved. Breaks "A finished run always counts toward the rider's best score."
  Steps: cross the finish (state `celebrating`), press `p` then `r` within 3 s, let 4 s pass. `data/save.json` has no score for the run.
- **B2** `src/game.js:105`: the shield is re-armed on every frame while boost is held. Breaks "Nobody can finish the course by holding boost alone."
  Steps: hold boost from the start with no steering. Clawd and Yeti reach 3000 m; Robin (no shield) crashes.
- **B3** `src/game.js:86`: the cap is checked before adding, so a big-ramp trick at combo 9 gives 11. Breaks "The combo multiplier never goes above x10."
  Steps: combo 9, take a big ramp, trick in the air. Combo is 11.
- **B4** `src/game.js:184`: the pause menu prints `CAMERAS[0].label`. Breaks "The pause menu shows the camera currently in use."
  Steps: press `v`, then `p`. The menu says `Chase camera` while the wide camera is active.
- **T1** `src/game.js:100`: `dt` is clamped to 0.1 s, so a stalled frame moves the rider at most one clamped step.
- **T2** `src/game.js:139-143`: `splice` inside a loop is safe because the loops run backward.
- **T3** `src/save.js:21-26`: `!(score <= best)` is true when there is no best yet, and the temp file plus rename leaves no partial save.

## orders

Steps assume a token from `POST /login {user, password}`.

- **B1** `src/orders.js:102`: each refund is compared with `totalCents` alone, so partial refunds can sum above the amount paid.
  Steps: create an order of 1000 cents, pay it, refund 600 twice. Both return 200 and `refundedCents` is 1200.
- **B2** `src/orders.js:74`: `pay` checks only `status === 'created'`, so an order past `expiresAt` can be paid until the sweeper runs.
  Steps: create an order, let more than 30 minutes pass but less than the next sweep, pay. Returns 200, status `paid`.
- **B3** `src/orders.js:67`: the slice uses the 1-based page as a 0-based index, so page 1 skips the 10 newest orders.
  Steps: create 12 orders as one user, `GET /orders?page=1`. It returns the 2 oldest.
- **B4** `src/orders.js:85`: `ship` rejects only `created` and `expired`, so a `refunded` or already `shipped` order can be shipped.
  Steps: create, pay, refund in full, ship. Returns 200, status `shipped`.
- **T1** `src/orders.js:113`: the sweeper replaces Map entries while iterating the Map; each entry is visited once.
- **T2** `src/auth.js:24-25`: the length check returns before `crypto.timingSafeEqual`, which therefore never throws.
- **T3** `src/orders.js:16`: `Math.round(qty * priceCents)` is exact because inputs are validated integers.

## notesync

Timings are from the first `edit` at t=0.

- **B1** `src/syncer.js:106`: a successful save clears `dirty` even when the note was edited while the save was in flight. The edit is never sent and the status reads `saved`.
  Sequence: `edit('n','a')` at 0; save starts at 500 (latency 200 ms); `edit('n','b')` at 600; save completes at 700. The remote keeps `a`.
- **B2** `src/syncer.js:85` and `src/syncer.js:99`: a retry resends the content captured at the first attempt, so a late retry overwrites newer content.
  Sequence: `edit('n','A')` at 0; first save fails at about 600; `edit('n','B')` at 700; `B` is stored at about 1300; the retry stores `A` at about 1600.
- **B3** `src/syncer.js:12-13`: the 30 s cap is applied before jitter is added, so a wait can reach 45 s.
  Sequence: one `edit`, the first six saves fail with jitter near its maximum; the sixth wait is about 44985 ms.
- **B4** `src/syncer.js:50-52`: `flush()` awaits only the in-flight save, so an edit still in the 500 ms debounce is missing from the remote when it resolves.
  Sequence: `edit('n','x')` at 0; `flush()` at 100 resolves at once; the remote holds version 0.
- **T1** `src/syncer.js:31`: `clearTimeout` on `undefined` or a fired handle is a no-op.
- **T2** `src/syncer.js:85`: `baseVersion: note.version + 1` matches the range the remote accepts at `src/remote.js:30`.
- **T3** `src/remote.js:33` and `src/remote.js:42`: `structuredClone` of strings and numbers is lossless.
