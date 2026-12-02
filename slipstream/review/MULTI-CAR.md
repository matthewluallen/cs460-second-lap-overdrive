# Multi-car / mixed-edition integration — 2 December 2026

Cross-cutting check that the Sprint A–C features compose safely with 2–4 cars of
different models in one game. This is **verification only** — no production code
changed — which confirms the features were already per-car.

## What was verified (`multi-car.test.mjs`, 4 tests)

- **Curve governor is per-car.** With curve assist on at a 400 ceiling, a car on a
  straight runs 400 while another car on a curve is governed to 300 in the same tick,
  each by its own localization. One car's higher straight speed never lifts another
  car on a curve.
- **Mixed editions report their own capabilities.** Guardian (12), Groundshock (8) and
  Mammoth (18) in one game each return their own identity and control statuses —
  Guardian's Computer steering `accepted`, the others `unverified` — and each
  catalogues its own unimplemented attacks.
- **STOP halts every car** regardless of edition, control (browser/bot mix) or
  geometry: `stopAll()` brings all cars to 0.

## Scope and limits

The existing 1–4-car fault matrix (silent telemetry, relay outage, late delocalized,
across solo/team/race/battle) is unchanged and still passes; this adds the new
features on top of it. Conflict avoidance between cars remains the CPU/battle planner's
job for bot cars; human-driven cars steer themselves, as before. None of this is a
hardware result: the multi-car speed/steering behaviour above is software, to be
trialed per the A/B/C notes. Record each car's model and firmware at the first mixed
session so the capability registry and traces attribute results to the right edition.

Full suite **874 pass**; whitespace clean.
