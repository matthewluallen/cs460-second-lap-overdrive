# Race view: per-player per-lap, off-track/reverse, identity, replay — 2 December 2026

## Per-player, per-lap

The session records each completed lap time per racer (`lapTimes[]`, see session.mjs and
CLASSROOM-DATA.md). The in-app results show per-player lap splits ("1) 5.21s  2) 4.98s …").
The live projector shows each driver's lap count and last lap; the leaderboard ranks best
lap per car. Players are keyed by the car's Bluetooth device id, so two same-model cars and
two students stay distinct.

## Off-track and reverse (reasoning + behaviour)

- **Off-track:** when a car's position is unknown, its progress is frozen and no laps are
  credited until it re-localizes; a large progress jump on recovery is rejected as
  ambiguous, so re-localizing never fabricates a lap. A `offTrack` flag grays the car and
  freezes its marker on the map/grid.
- **Reverse / wrong-way:** a car turning around (U-turn, or physically replaced facing the
  other way) shows as a direction flip, which resets the lap accumulator — reversing can
  neither fabricate nor remove a lap. Each car establishes a race direction on its first
  located reading; travel against it sets a display-only `wrongWay` flag (⟲). Making
  wrong-way laps not count at all would be a stricter scoring rule with its own acceptance;
  it is intentionally left as a flag for now.

## Showing the driver: name + colour + glyph (reasoning)

Each car already gets a unique identification colour that is mirrored on its physical LED,
card, map ring and phone. That colour is the honest "matches the physical car" signal, so
the race view labels each car with the **student's name in the car's colour** and an
**original simple car glyph** tinted the same (no reproduction of Anki/F&F liveries, which
would be a copyright problem and brittle to hand-match). Model shape (truck vs car) can key
the glyph later; per-car photos would be a student upload, optional.

## Replay races

The projector's **Save board** writes a `slipstream-class-session-v1` file (final
leaderboard, cars, a rolling per-sample history). The replay viewer (`replay.html`) now
detects that format and replays the **whole field**: scrub/play animates every car around
the ring by its colour with names, lap counts, off-track and wrong-way, and a live
standings order. Car-level wire traces still open in the same viewer for packet-level
debugging. Replay reconstructs reported telemetry, never a physical claim.

## Evidence

`session-race-view.test.mjs` (4): per-lap splits match best/last; off-track credits no laps
and is flagged; wrong-way is flagged and fabricates no lap; returning clears the flag.
`projector.test.mjs` now covers the race-view report fields. Full suite **909 pass**;
whitespace clean.
