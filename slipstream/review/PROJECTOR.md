# Live projector + class telemetry board — 2 December 2026

Shows every car live on a projector in the "shared Codespace, own cars" setup: one
server (your Codespace) serves the page; each student opens it in desktop Chrome and
connects their own car via Web Bluetooth locally; each publishes compact telemetry to a
shared board; the projector renders the whole class.

## Why not MQTT / ZeroMQ

- **ZeroMQ** has no browser support — it is for native/server processes. The clients are
  browsers. Non-starter.
- **MQTT** would need a broker (Mosquitto/EMQX), MQTT-over-WebSocket for browsers, auth
  and another forwarded Codespace port. Operational weight for no benefit at this scale.
- **Chosen:** the existing HTTPS server plus a tiny in-memory REST board. The relay
  (`net.mjs`/`slipstream-relay.mjs`) already does WebSocket pub/sub for driving control;
  for the class board we add a scalable REST fan-in. No broker, no new protocol.

The relay's room model caps at 8 players/room, which is fine for one race but not for
"lots of cars testing at once." The REST board has no such cap (bounded instead by TTL
and a per-class car limit), so many students can test simultaneously while a race stays
a 4-car game mode and a solo speed-lap just reports like any other car.

## Pieces

- `projector.mjs` (pure, tested): `carReport` (compact, well-formed), `mergeReport`
  (newest-wins per `carId`), `projectorView` (TTL drop, progress-sorted grid, per-car
  leaderboard via `buildLeaderboard`). Reports carry an `activity` (race/solo/testing/idle).
- `classboard.mjs` (pure, tested): in-memory multi-class store, TTL + per-class car cap +
  max classes, isolates classes, validates ids.
- Server (`platform/server.mjs`, live-slipstream only): `POST /api/slipstream/class/:id/report`
  and `GET /api/slipstream/class/:id`, declared before the relay mount so they win. In
  memory; no host code; never addresses a car. Bad input → bounded 400.
- Racer publish (`app.mjs`): with a **Projector class code** set, each connected car POSTs
  its telemetry (identity by Bluetooth device id, so two same-model cars stay distinct)
  every 1.5 s. Blank code = off the board.
- Projector page (`projector.html` + `projector-page.mjs`): polls the view every 1.5 s and
  renders a track-position ring, a live car grid (speed, lane, laps, battery, state) and
  the best-lap leaderboard. Read-only.

## Use

1. Run one server (your Codespace), port public over HTTPS.
2. Each student opens `/slipstream/` in desktop Chrome/Edge, names their car, connects it,
   and sets the shared **Projector class code**.
3. Open `/slipstream/projector.html?class=<code>` on the projector.

Identity is the car's Bluetooth device id, so the grid, leaderboard and map keep each
student's car separate even when several run the same model.

## Limits

- Telemetry is a display convenience; a reported value is not proof of physical motion,
  and the board changes no car control or safety path.
- The board is in-memory per server process (resets on restart) and per class code; it is
  not persistence. The per-laptop test log (CLASSROOM-DATA.md) remains the record to export.
- Web Bluetooth needs desktop Chrome/Edge over HTTPS; the Codespace port must be reachable
  (public, or the student authenticated to it).

## Evidence

`projector.test.mjs` (5), `classboard.test.mjs` (6), `platform/classboard-endpoint.test.mjs`
(3) cover the shape, merge/TTL, isolation, caps, bad input and the live HTTP round-trip
(10 cars at once, past the relay cap). `host.test.mjs` runs the modified app. Full suite
**899 pass**; whitespace clean.
