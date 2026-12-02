# Per-car capability registry — 2 December 2026

Sprint C. A data-driven registry of what each car model + firmware can actually do,
so skills, tools and attacks are tracked per car without overclaiming. It is the
honest scaffold the attacks (Sprint D) plug into later.

## Design

`capabilities.mjs` exports `carCapabilities({model, name, version, vehicles, weapons, view})`
returning: identity (model, name, firmware, accepted?), controls, speed envelope, tools,
and a catalogued attack list. `Game.capabilities(driver, view)` reads it from the live car.

Statuses are deliberately conservative and never upgraded by software alone:
- **accepted** — backed by committed hardware evidence (an `ACCEPTED` entry keyed by
  `model:firmware`, each citing a `review/*.md` doc).
- **software** — coded and unit-tested, not run on a car.
- **unverified** — no accepted evidence for this model/firmware.
- **unimplemented** — catalogued from the original app only.

The only accepted entry today is **Guardian (model 12) on firmware 11866**: SDK scan,
three forward laps, left/right shifts and a Computer round, all at 300 mm/s
(`review/RELATIVE-LANE-CONTROLS.md`). Computer steering shows as accepted there; a
different firmware or any other model reports unverified. Human controls
(browser/phone/gamepad) are `software` on every car — reference-gated and grid-snapped
(Sprints A/B) but not hardware-accepted. Attacks are catalogued from each car's bays
(labelled via `weapons.json` types) and are always `unimplemented` pending Power Zone
capture (`review/POWER-ZONE-AUDIT.md`).

## Surfacing

Each advanced-view car card shows a one-line honest summary: name, firmware, accepted
controls and ceiling, software-only controls, and catalogued (not implemented) attacks.

## Evidence and limits

`capabilities.test.mjs` (8): Guardian accepted + 300 ceiling; human controls never
accepted; unlisted model and mismatched firmware report unverified; attacks always
unimplemented and labelled; view-scoped ceiling; every `ACCEPTED` entry cites a review
doc; `Game.capabilities` reads the live car. Full suite **864 pass**; whitespace clean.

Adding an accepted entry requires committed hardware evidence under `review/` — do not
add one from an ACK, a software test, or a single unconfirmed run.
