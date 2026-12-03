# Phone / gamepad steering: stable lane targets — 2 December 2026

Sprint B1. Phone tilt and gamepad stick steering are **not yet hardware accepted**
(only Computer-driven steering is). This change makes the human steering mapping
stable and honest in software so a phone/gamepad trial is meaningful; it does not
claim a physical result.

## The gap

The car-level fresh-reference discipline that made Computer steering work already
covers phone and gamepad: `Car.#laneReferenceReady` blocks every `steerTo` on the
sdk/fast-furious profiles until a fresh ordinary printed-code reference exists in the
current drive (within the 2 s optical freshness limit, speed > 0, correct epoch).

What was weak was the **mapping**. The host turned a continuous control into a raw
absolute target every tick — `input.lane = -pad.steer * 67.5` (phone) and the gamepad
axis equivalent. Two problems: (1) a held or wobbling tilt could emit several
lane-change commands inside each reference window (only a 2 mm dedup guarded it),
which risks the cancellations seen on earlier hardware; (2) the target was an
arbitrary value that need not correspond to a real lane.

## The change

New pure helper `humanLaneTarget(steer, previous)` in `car.mjs` (exported, tested):
- **Dead zone** (|steer| < 0.15): returns `null`, so a near-neutral control issues no
  lane command and the car holds its lane.
- **Fine-lane snap**: outside the dead zone the target snaps to the nearest native
  fine lane — ±4.5, ±13.5 … ±67.5 mm, 9 mm apart (the 16-lane grid from
  RELATIVE-LANE-CONTROLS.md) — so every request names a real lane.
- **Hysteresis** (0.75 of a lane step): a small movement near a boundary keeps the
  previous lane, so a shaky hand does not flood lane changes.

`app.mjs` uses it for both the phone and gamepad paths and remembers the last target
per driver (`d.humanLane`) for the hysteresis. Sign convention is unchanged. Simulator
and legacy behaviour and every safety path (reference gate, cancellation → shared pit,
STOP, watchdog) are untouched.

## Evidence

`human-steering.test.mjs` (6): dead zone, every output is a real fine lane within
±67.5, host sign convention, full/mid deflection targets, hysteresis holds-then-switches,
and dead-zone return. `host.test.mjs` exercises the actual `readControls` handler with
the new mapping (123 pass). Full suite **856 pass**; `git diff --check` clean.

## Limits and next hardware step

Not run on a car. Continuous human steering — even grid-aligned — is a bigger step
than the single bounded request that was accepted for Computer steering, so trial it
conservatively:

1. Advanced mode, one car, curve assist off, ceiling 300 (known-good speed).
2. Phone paired; confirm neutral tilt arms (throttle 0, steer centred) and that a
   phone that stops sending stops the car (existing dead-man).
3. On a confirmed ordinary straight, make **one** deliberate tilt to a single lane and
   hold; confirm one clean lane change (no cancellation, car shifts and stays on track),
   then return to neutral. Record it like the Computer trials — an ACK is not proof of a
   completed lane.
4. Only then try a second lane and, separately, raise the ceiling per CURVE-ASSIST.md.

A cancellation or off-track means stop and capture the trace; do not loop. The curve
governor (Sprint A) applies to phone driving too once a higher ceiling is used.
