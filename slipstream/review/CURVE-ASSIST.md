# Curve speed assist for human-driven cars — 2 December 2026

Sprint A1. Opt-in speed governor that lets a driver run a higher straight-line
ceiling (up to the existing advanced-mode 400 mm/s) while speed is automatically
capped on curves and on unconfirmed track. Software only; **not yet hardware
accepted above the already-validated constant 300 mm/s.**

## Motivation

The CPU/bot driver already slows for curves via `Bot.applyTrackPolicy` (full speed
on a confirmed ordinary straight, ~300 mm/s on curves, floored at 2/3 throttle).
That is almost certainly the basis of the faster, cleaner Computer-driven results
seen earlier. But the policy ran **only for `control === 'bot'`** drivers; a student
driving by phone, browser or gamepad got no curve assist and `cpuTrackCeiling` was
always 1. This change extends the same, already-tested geometry logic to human
drivers as an explicit opt-in — speed only, never steering.

## What changed

- `battle.mjs`: factored the geometry read into exported `trackGeometry(car, track, now)`
  and the ceiling into exported `curveSpeedCeiling(ordinaryStraight, remaining, topSpeed)`.
  `Bot.#trackGeometry`/`applyTrackPolicy` now delegate to these. The accepted Bot
  behaviour is unchanged — guarded by the full `bot-track-policy.test.mjs` suite (13/13).
- `game.mjs`: new `curveAssist` flag (default **false**). In the drive loop, for a
  connected non-bot driver with `curveAssist` on and a track present, speed is capped
  by `curveSpeedCeiling`. It only ever lowers speed, never sets `input.lane`, and is a
  no-op at a 300 ceiling. All existing caps (battle limit, lane-cancellation 300,
  STOP/pit, watchdog) remain and still win.
- `index.html` / `app.mjs`: an advanced-view checkbox "Curve assist" wires `game.curveAssist`.

## Behaviour (software evidence)

At a 400 ceiling with assist on: a human driver at full throttle runs 400 on a
confirmed ordinary straight and is governed to 300 on curves and on stale/unknown
geometry. At 350 → 350/300, at 450 → 450/300 (curve holds 300 up to a 450 ceiling,
then rises on the 2/3 floor). At 300 the governor is a no-op, matching accepted
behaviour. Covered by `curve-assist.test.mjs` (6 tests): default-off, straight/curve
caps at 350/400/450, 300 no-op, stale-geometry conservatism, STOP precedence, and the
`curveSpeedCeiling` helper table.

Full suite: **848 Node tests pass**; `git diff --check` clean. Python/dependency/audit
unaffected by this JS-only change.

## Limits and next hardware step

Only constant 300 mm/s and automatic Computer steering are physically accepted. This
governor has **not** been run on a car. The next trial changes one variable — enable
curve assist and raise the ceiling in steps — with fresh supervised readiness:

1. Confirm STOP and pit behave normally at the current ceiling.
2. Advanced mode, one driver, curve assist on, ceiling 300 → confirm unchanged.
3. Raise to 350, then 400, one step per supervised run. Watch for telemetry gaps on
   curves (faster travel per report) and confirm the car holds the track; the 5 s
   acquisition / 2 s gap watchdog and STOP remain active and unchanged.

A telemetry-gap STOP or any off-track at a step means stop there; it is the real
ceiling for that car/track, not a reason to weaken the watchdog. Curve target stays at
the demonstrated 300 mm/s; the earlier proposed 250 mm/s remains unvalidated and is
not used here.

## Sprint A2 — watchdog coverage at higher speed

Finding: the telemetry watchdog needs **no change** to support a higher ceiling. It is
purely time-based — `firstTrackMs=5000` before the first report, `trackGapMs=2000`
between reports — so STOP fires the same interval after telemetry goes silent whether
the ceiling is 300 or 400. No threshold was touched.

What *does* grow with speed is **blind-travel distance**: the ground covered during a
gap before STOP. At 400 mm/s a full 2 s gap is ~800 mm; at 300 it is ~600 mm. Because
telemetry gaps are most likely on curves, and the curve governor caps curve speed to
300, the worst-case blind distance on a curve stays at ~600 mm even when the straight
ceiling is 400. On straights the car can travel ~800 mm blind in a maximal gap — an
inherent, accepted cost of the higher ceiling, not a watchdog weakness; it is the
reason to raise the ceiling in supervised steps and stop at the first gap STOP.

Evidence: `watchdog.test.mjs` "A2 telemetry watchdog timing is independent of the speed
ceiling" (STOP at the same 2 s point for 300 and 400), and `curve-assist.test.mjs`
"curve governor bounds blind-travel distance within a telemetry gap at a 400 ceiling".
