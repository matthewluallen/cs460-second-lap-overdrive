# Classroom data: who-is-whose, student test log, leaderboard — 2 December 2026

Lets students record their own data as they test cars, keeps results tied to the right
physical car even when two share a model, and shows a best-lap leaderboard. Core logic
is in `classroom.mjs` (pure, tested); `app.mjs`/`index.html` wire the UI and storage.

## Who is whose

A physical car is identified by its Bluetooth **device id** (`car.transport.id`) — stable
per browser and distinct even for two cars of the same model. Simulated/legacy cars with
no device id fall back to their driver slot. Each car card has a **Driver name** field;
the name is saved per device id (`slipstream.driverLabel.<id>`), so a car reconnecting
keeps its student. `carIdentity(driver)` returns `{key, deviceId, slot, model, modelName,
firmware, label}` and is the key everything else joins on.

## Student test log (students provide their own data)

A **Classroom data** panel lets a student pick their car, a stage
(connect / forward-300 / steering-300 / curve-assist / race / power-zone), what happened
(moved / shifted / stopped-ok / cancelled / off-track / no-telemetry / other), a speed and
notes, and **Save** it. Entries are stored on the laptop (`slipstream.testlog.v1`) and
**Export**ed as JSON to share. `summarizeTestLog` aggregates per car into **candidate**
findings: a stage is a candidate when it has ≥2 clean observations and no bad outcome, and
a candidate top speed is the highest clean speed with no worse outcome at or below it.

These are **candidate** results only. The summary never emits "accepted" — a capability
becomes `accepted` only when an instructor confirms it and commits an entry to
`capabilities.mjs` with evidence. Student data proposes; the registry still gates.

## Leaderboard

At each round finish, the best lap per car identity is upserted into
`slipstream.leaderboard.v1`; `buildLeaderboard` ranks per car (not per model, so two
Guardians are separate), keeps each car's best-run label, and shares a rank on ties. The
panel shows `#rank  Name  ·  s.ss (model)`.

## Evidence and limits

`classroom.test.mjs` (7): same-model cars get distinct identities with labels; sim cars
fall back to slot; leaderboard ranks per car, keeps the best label, ties share a rank;
test entries normalise and validation requires who/what/stage; summary flags candidate
stages and a candidate top speed; a bad outcome blocks the flag and caps the speed; the
summary never emits "accepted". `host.test.mjs` exercises the real card and results paths.
Full suite **881 pass**; whitespace clean.

Storage is per-laptop (localStorage, wrapped in try/catch); export is the way to collect
data across machines. Nothing here changes car control or safety.
