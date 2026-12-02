# Slipstream classroom plan: what students try + what's left to finish

2 December 2026. Two parts: (1) a staged test plan to give students, and (2) the
work remaining to match — and beat — what the original Anki apps did. Golden rule for
every stage: **one variable at a time, STOP works before anything moves, and a command
or ACK is never proof the car physically did it — eyes on the car decide.**

## Part 1 — What to tell students to try (in order)

Run these in order; don't skip ahead until the previous stage is confirmed. Each
student records what they *saw* (moved? stayed on track? stopped? which lanes/pieces?).

### Stage 0 — Connect and scan
- Laptop near the track with Bluetooth; open Slipstream (advanced view for testing).
- Pair each car; pair phones by QR if driving by phone.
- Scan the track and confirm the map builds and shows the circuit.
- **Confirm STOP:** with a car connected, press STOP and the brake — it must stay at 0.

### Stage 1 — Forward driving at 300 (known-good)
- One car, Computer or on-screen throttle, speed ceiling **300 mm/s**.
- Drive forward; confirm it follows the track and that STOP halts it immediately.
- This is the baseline that's already physically accepted — everyone should get here first.

### Stage 2 — Steering at 300
- First **Computer** steering (accepted): start a round and watch automatic lane changes.
- Then **phone tilt**, one change at a time: on a straight, tilt to one lane and hold,
  watch for a single clean lane change, then return to neutral (neutral = holds its lane).
- Stop if a lane change cancels or the car drifts off — note it and move on.

### Stage 3 — Curve assist + higher speed
- Turn on **Curve assist** (advanced view checkbox).
- Raise the ceiling in steps: **300 → 350 → 400**, one step per run.
- Expect: faster on straights, automatic slow-down to ~300 on curves, stays on track.
- Stop at the first "telemetry timeout" STOP or any off-track — that's that car/track's
  real top speed; don't push past it.

### Stage 4 — Racing, 2–4 cars
- Add 2–4 cars (mixed cars are fine), pick **Race** (lap sprint) or **Crew** mode.
- Keep the ceiling where Stage 3 was clean. Watch for clean laps and that STOP halts
  *every* car at once.

### Stage 5 — Power Zone capture (F&F track)
- Put the real Power Zone (special) piece in the circuit.
- Drive across it several times, each direction, at a modest speed with good telemetry.
- Save the trace each run. We read the captured zone codes afterward — **no attack
  fires yet**; this is the data we need to build it correctly.

What to report back for each stage: car model + firmware, speed used, what physically
happened (moved/shifted/stopped/off-track), and save the trace. That's what lets us mark
a capability "accepted."

## Part 2 — What's left to reach, then beat, the original apps

### Already working (accepted on hardware)
Track scan + map, forward driving, Computer steering and a full Computer race, all at
300 mm/s, with STOP/pit and a telemetry watchdog that are stronger than the original.

### To match the original apps (needs a supervised trial, code is ready)
1. **Manual/phone driving with steering** — stable grid-snapped tilt steering is built
   (Sprint B); needs the Stage 2 trial to be accepted.
2. **Variable-speed racing** — faster straights with auto-slow curves is built (Sprint A);
   needs the Stage 3 trial.
3. **Multi-car racing (2–4), mixed editions** — built and tested in software (multi-car
   suite); needs the Stage 4 trial on real cars.
4. **Weapons / battle** — modes exist (Race, Battle, Crew, Precision, missions) and
   effects already reach real cars as speed limits, forced lane changes and light
   patterns (beams/mines are drawn on the map). Combat has **not** been accepted on
   hardware — it needs its own supervised trial after steering and racing are solid.
5. **Power Zone (F&F special attack)** — capture tooling is built (Sprint D1). After
   Stage 5 gives us a confirmed zone code and location, we build the disable attack
   (D2) on real data.

### Where it's already better than the original
- **Curve assist** — the car governs its own speed per curve, so students can push a
  higher straight-line ceiling safely. The original didn't do this for manual driving.
- **Safety and transparency** — a fresh-reference gate before every steering command and
  a time-based telemetry watchdog (STOP within ~2 s of losing telemetry, independent of
  speed) that the original app did not expose.
- **Honest per-car capability card** — each car shows what's actually confirmed on
  hardware vs software-only, so nobody is misled by an ACK.
- **Runs in the browser** via the classroom relay — no app store, no obsolete app,
  extensible, and every number cites where it came from.

### Candidate "even better" additions (after parity)
Lap-time leaderboards and best-lap ghosts; a live telemetry dashboard (speed, battery,
lane, telemetry health) on the projector; per-student tuning profiles (their own
ceiling/curve settings); a replay viewer from saved traces. These are optional and come
after the parity trials above.

## The honest blockers
Everything in Part 2's "to match" list is **code-complete and tested in software** but
**not yet accepted on hardware** — it needs the staged trials above with eyes on the
cars. The Power Zone attack (D2) is deliberately not built until Stage 5 capture gives
us the real zone data, to avoid awarding an attack from an unconfirmed location.
