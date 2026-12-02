# Power Zone capture & mapping (D1) — 2 December 2026

Prerequisite for the F&F extra track section and any attack. Builds the tooling to
capture real special-code notifications and infer where the zone is, **without
awarding any effect**. Implementing effects is D2, gated on this mapping plus
committed hardware evidence (see review/POWER-ZONE-AUDIT.md).

## What it does

- **Capture** (`car.mjs`): the protocol already decodes `0x4f` SUPERCODE and `0x53`
  ZONE_SUPERCODE into `{type, code, rawTag}`. On each one the car now records a
  localization snapshot — piece index/id, progress, direction, lateral, speed and
  time — into `telemetry.zoneObservations` (bounded to the last 100). This flows into
  `diagnostics()` and the saved trace automatically, so a real drive across the Power
  Zone produces committed evidence. Capture is observation only: a code is not proof
  of physical zone entry and awards nothing.
- **Mapping** (`powerzone.mjs`): `mapZoneObservations(observations)` aggregates the
  captures into a code→location inference — per code: sample counts, the consistent
  piece/direction, progress range, whether the code is a known decompiled zone
  supercode (`0x75f9`, `0x27db`), and a confidence (`none` / `low` /
  `location-consistent`). `ready` is true only when a known code is seen consistently.
  `diagnostics().powerZone` surfaces this when any code has been seen.

## Honest limits

- A `location-consistent` result is an **inferred location**, not proof of a game
  effect. The native engine gates the real effect on localization, piece type,
  direction, cooldown and targeting — none of which this capture establishes.
- No effect, boost, or disable is implemented or awarded anywhere in this change.
- `ready: true` means enough clean captures exist to *propose* a zone location for
  review, not that an attack is validated.

## Evidence

`powerzone.test.mjs` (6): a located code is captured with piece/direction/progress; an
unlocated code is captured but flagged; mapping infers a consistent location from
repeated passes and sets `ready`; conflicting/too-few samples stay low confidence and
not ready; no localized samples → `none` and the report states no effect is awarded;
the known zone codes match the decompiled supercodes and an unknown code is not treated
as one. Full suite **870 pass**; whitespace clean.

## Next (hardware, then D2)

1. Drive the real F&F Power Zone piece with good telemetry, several clean passes in
   each direction, at a modest supervised speed. Save the trace each run.
2. Read `diagnostics().powerZone` / the trace: confirm which code maps to the zone
   piece and direction, and that `ready` becomes true.
3. Only then start D2: make the zone piece scannable (retire "brown/unverified") and
   implement the disable-nearby-opponent attack behind the native gates, default-off,
   tested, with its own supervised acceptance.
