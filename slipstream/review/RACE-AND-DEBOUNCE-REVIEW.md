# Adversarial review: race conditions & debouncing

Reviewed the control/telemetry pipeline, the multiplayer relay, the server
endpoints and the host loop with four adversarial personas: a reliability/controls
engineer (timing races), an information-security analyst (auth/abuse), a
mischievous student (input spam, rapid toggles) and a network-chaos operator
(reconnect storms, concurrent writes).

## Fixed

### R1 — Delocalization grace timer outlived its car (race) — FIXED
The new lane-change debounce arms a per-driver grace timer on a transient
delocalization. `Game.removeCar` did not cancel it, so removing a car (or a
student disconnecting) while the timer was pending let it fire later and halt the
**whole game** ("left the track") for a car no longer on it.
Fix: `removeCar` cancels `driver.delocalizeGraceTimer`, and the timer callback
also no-ops unless the driver is still in `this.drivers` and connected. Regression
test added in `guardian-lane-relative.test.mjs`.

### R0 — Lane-change delocalization (prior commit)
A single transient DELOCALIZED during a lane change halted every car. Now
debounced with re-localization cancelling the stop. See the earlier commit.

## Reviewed and found sound

- **Car write pump (`car.mjs #pump/#write`)** — one write in flight (`pumping`
  flag); each write captures `driveEpoch`, `steeringLockVersion`,
  `maneuverLockVersion` and re-checks them at the last microtask boundary before
  touching the radio, so a STOP/lock that lands mid-flight suppresses a stale
  command. Timeout is treated as *non-completion* (link is dropped, never a
  retried motion). No change needed.
- **Relay HTTP handlers (`slipstream-relay.mjs`)** — no `await` inside any route
  handler, so Node runs each to completion with no interleaving: the apparent
  approve/join/kick races can't actually interleave. Seat replacement on approve
  is done synchronously before the old socket's async close. Timing-safe key
  comparison, token-bucket rate limits (input 40/s, state 12/s, host-code
  10/min), and room/player/seat/pending caps are all present.
- **Host loop (`app.mjs`)** — fixed 40 ms control tick; `refresh()` and the phone
  `pushState` are throttled to 150 ms and `publishClassTelemetry` to 1.5 s, so a
  telemetry flood (fast car, noisy reader) cannot drive render/network work per
  message. No extra debounce needed.
- **Class board (`classboard.mjs`)** — in-memory, TTL-pruned, capped at 32
  classes × 64 cars; `classId` regex-validated; `/api` bodies capped at 4096 B.
  Bounded under spam.

## Residual notes (accepted, not fixed)

- **WS origin check** skips when the `Origin` header is absent
  (`slipstream-relay.mjs` ~L291). Browsers always send it for WebSocket upgrades;
  a non-browser client that omits it still needs a strong room key, so the
  exposure is nil in practice. Could be tightened to require same-origin OR a
  valid key-first message (already required) — left as-is.
- **Class `report` endpoint** has no per-IP rate limit. It's intentionally
  unauthenticated (students post their own telemetry) and bounded by the board
  caps, per-car merge (a spammer overwrites one entry) and the 4 KB body cap, so
  a flood churns a little CPU but cannot grow memory. Acceptable for a classroom;
  revisit if it ever faces the open internet.
- **Host-code limiter** buckets by socket address; behind a shared proxy IP all
  clients share one bucket. Only affects *room creation*, which already requires
  the operator's printed host code, so a student cannot trigger it.

## Other debounce candidates considered, not adopted

- Firmware recovery events (`delocRecoveryEntered`/`Succeeded`) are already
  firmware-driven recoveries, not host stops, so there is nothing to debounce.
- `status onTrack=false` only invalidates the optical reference and clears lane
  intent; it does not itself open the pit, so it needs no grace window.
