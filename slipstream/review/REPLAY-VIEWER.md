# Trace replay viewer + saving the telemetry board — 2 December 2026

Two keepable-record features: replay a saved car trace step by step, and save the live
class telemetry board as a session file.

## Trace replay viewer

`replay.mjs` (pure, tested) turns a saved Slipstream trace into per-car decoded
timelines and a reconstructed state at any time, reusing the real protocol decoder:
- `decodeTrace(trace)` → `{cars:[{info,events:[{t,dir,op,messages}]}], markers, duration, source, recorded}`.
- `carStateAt(car, t)` → the car's reported telemetry at time t (speed, piece/location,
  offset, direction, last received/executed lane id) and running counts (positions, lane
  requests, offset sets, cancellations) with their last timestamps.
- `replayTimeline(decoded)` → a time-sorted list of lane requests, cancellations, offset
  sets, off-track, collisions and recorded markers.

`replay.html` + `replay-page.mjs` load a trace file, show metadata, and give play/pause,
a speed selector and a scrubber. At the current time it shows each car's state and a
rolling event log, highlighting cancellations and off-track. It is **read-only** and
reconstructs *reported* telemetry — it replays what the car said, not a fresh simulation,
so an ACK or a lane request in the log is not proof of physical motion.

This is the tool the steering diagnosis needed by hand: open a committed fixture (e.g.
`groundshock-numbered-steering-cancelled.json`) and watch the lane request at ~32.78 s
followed by the cancellation ~40 ms later.

## Saving the telemetry board

The projector page keeps a rolling, capped history of board samples and a **Save board**
button that downloads `slipstream-class-session-v1` JSON: class code, saved time, the
final leaderboard, the current cars, and the per-sample history. Client-side download, no
server change; it is the durable record the in-memory board is not.

## Limits

The board history lives only in the open projector tab until saved. The replay viewer
reads trace files the user opens locally; it does not fetch them. Neither feature changes
car control or safety, and neither turns reported telemetry into a physical claim.

## Evidence

`replay.test.mjs` (5): decode a committed hardware trace, reconstruct telemetry and count
lane requests/cancels with correct ordering, empty state before the first event, a sorted
timeline containing lane-request and cancelled events, and rejection of a non-trace. Full
suite **904 pass**; whitespace clean.
