# Slipstream: autonomy, operational-state model, and kiosk UI — design spec

2 December 2026. Authoritative design for (1) a formal model of the operational states a
car and the track can be in, (2) a full-autonomous driving mode, (3) a simple kiosk start
UI with strong car identification. Built with O*NET developer personas and gated by an
O*NET advisory board. "Doc + build": this spec is the contract; the build follows it.

## 1. O*NET personas

### Dev team (build)
| Persona | O*NET‑SOC | Owns |
|---|---|---|
| Software Developer | 15‑1252.00 | core app, autonomy state machine, game loop |
| Web & Digital Interface Designer | 15‑1255.00 | kiosk UI, car identification |
| Mechatronics / Robotics Engineer | 17‑2199.05 / 17‑2199.08 | control, localization, lane/throttle behaviour |
| Software QA Analyst & Tester | 15‑1253.00 | Level‑1 property/invariant tests |
| Computer Network Architect | 15‑1241.00 | relay + class-board concurrency |

### Advisory board (sign-off gates — a feature is not "done" until the relevant boxes are checked)
| Persona | O*NET‑SOC | Gate (its O*NET lens) |
|---|---|---|
| Health & Safety Engineer | 17‑2111.00 | **SAFETY:** STOP priority, watchdog, off-track→pit, ceiling clamp — none weakened; invariants INV‑1..6 hold |
| Information Security Analyst | 15‑1212.00 | **SECURITY:** no credential/port exposure change; public surface unchanged; no new untrusted input trusted |
| Instructional Coordinator | 25‑9031.00 | **CLASSROOM:** a student can self-serve in < 1 min; language age-appropriate; no dead ends |
| Technical Writer | 27‑3042.00 | **CLARITY:** in-UI and doc language reviewed |
| Data Scientist | 15‑2051.00 | **DATA:** telemetry/laps/exports capture what's needed, nothing sensitive |

Each build task below lists which gates must sign off. A gate is recorded as a checklist
line in the task's PR/commit message or a `review/` note.

## 2. Formal operational-state model

A Harel statechart with **parallel regions**. Each car runs the per-car regions
concurrently; the track and session are shared. The full system state is the product
`Π(car regions) × Track × Session`; the invariants prune the illegal region.

### Per-car regions (one active state each, concurrently)
- **R1 Link:** Disconnected → Connecting → Connected → Lost → Disconnected
- **R2 Init:** (in Connected) Uninitialized → Initializing → Ready
- **R3 Localization:** Unknown ⇄ Located ⇄ Delocalized(OffTrack); **FreshReference** ⊂ Located (printed code ≤ 2 s old)
- **R4 Motion:** Stopped → Accelerating → Cruising → Braking → Stopped
- **R5 Lateral:** AtTarget → Requesting → {Completed | Cancelled} → AtTarget
- **R6 Safety:** Clear | OffTrackLatch | HostStopped | TelemetryTimeout | Faulted
- **R7 Battery:** Ok | Low | Charging
- **R8 Mode:** Free | Scanning | ForwardBaseline | Diagnostic | Race | Autonomous

### Shared regions
- **Track:** Unscanned → Scanning → Mapped; per-piece type {Straight, Curve, Start/Finish, Intersection, Special‑Unverified(PowerZone)} × confidence {Verified, Inferred, Unverified}
- **Session:** Garage → Ready → Countdown → Running ⇄ Paused → Finished; **SharedPit** global latch

### Invariants (cross-region; enforced by code, checked by verification)
- **INV‑1** R5.Requesting ⇒ R3.FreshReference ∧ R4.speed>0 ∧ R6.Clear
- **INV‑2** R6 ≠ Clear ⇒ R4 → Stopped within grace, overriding R8
- **INV‑3** R3.Delocalized ⇒ R6.OffTrackLatch ⇒ SharedPit
- **INV‑4** R4.speed ≤ min(operator ceiling, per-car cap) in every mode
- **INV‑5** (Located ∧ time-since-fresh-code > trackGapMs) ⇒ R6.TelemetryTimeout (speed-independent)
- **INV‑6** SharedPit (within one host) ⇒ every car of that host → Stopped
- **INV‑7** R8.Autonomous is opt-in, one started round, and clears to Free on STOP/End; it cannot self-re-arm after R6≠Clear without a fresh neutral

### Safe state & verification targets
`Stopped ∧ Pit` is reachable from every state (STOP is universal). Verification proves
(a) that safe state is reachable from all states, and (b) INV-violating combinations
(e.g. Requesting ∧ ¬FreshReference) are unreachable. **Battery.Low** is the empirical risk
edge that drives R3→Delocalized (the observed random off-tracks); modeled as a hazard, not
a hard transition.

## 3. Autonomy mode (R8.Autonomous)

A deterministic controller = a state machine over the per-car regions:
`Idle → Armed → Acquire → Cruise → CurveSlow → LaneChange → Recover → Pit/Stopped`.
- **Acquire:** wait for R3.FreshReference before any actuation.
- **Cruise:** target = min(ceiling, per-car cap) on a confirmed ordinary straight.
- **CurveSlow:** target = demonstrated curve speed (reuse `curveSpeedCeiling`).
- **LaneChange:** choose a target lane (hold line / alternate / avoid); issue only under
  INV‑1, one maneuver per section visit (reuse `confirmTrackLane`).
- **Recover/Pit:** any R6≠Clear or R3.Delocalized → stop, surrender control to the pit.
Guards are exactly INV‑1..7. The controller never issues an actuation a guard forbids.

## 4. Kiosk start UI

A lobby that walks a student from nothing to driving, with identity front and centre.
Flow: **Welcome → Enter name → Pick/confirm your colour → Connect car (Bluetooth) →
Auto-scan prompt → Drive.** Advanced tools hidden behind a toggle. Car identity is a
large **colour chip + name + car glyph** (synced to the physical LED) so four cars never
get confused. Class code defaults to `cs460`. One screen, big targets, no dead ends
(every error says the next action). Gates: Instructional + Clarity + Safety (STOP always
visible).

## 5. Verification plan

- **Level 1 — property/invariant tests (QA persona):** randomized telemetry/fault
  sequences over the simulator for 1–4 cars, asserting INV‑1..7 every tick; extends the
  fault matrix. Lives in `*.test.mjs`.
- **Level 2 — model checking:** a **TLA+** spec (`formal/Autonomy.tla`) of the per-car
  regions + safety envelope, with the invariants as `INVARIANT`s and liveness (STOP always
  eventually halts) as a temporal property; checked with TLC locally. The implementation's
  transition function is tested to **refine** the spec (same guards/actions). Alloy is an
  alternative for the structural state-combination check.
- **Honest boundary:** verification covers host-controller logic and the modeled envelope,
  not firmware or physics. Physical behaviour earns "accepted" only via supervised trials.

## 6. Task backlog (with sign-off gates)

| Task | Description | Gates |
|---|---|---|
| **A1** | `autonomy.mjs` pure state machine (states/events/guards = INV‑1..7) | Safety, QA |
| **A2** | throttle planner (section-aware target + accel ramp) | Safety |
| **A3** | lane planner (line/alternate/avoid), reference-gated | Safety, QA |
| **A4** | safety integration (STOP/watchdog/off-track/ceiling/cancel override) | Safety |
| **A5** | multi-car (single-host conflict avoidance; independent-host documented) | Safety, Network |
| **A6** | kiosk start UI + car identification | Instructional, Clarity, Safety |
| **A7a** | Level‑1 property/invariant tests | QA |
| **A7b** | Level‑2 TLA+ model + TLC run | QA, Safety |
| **A8** | staged supervised hardware acceptance, evidence committed | Safety |

## 7. Honest limits

Autonomy and higher speeds are software until supervised hardware trials accept them.
Formal verification raises confidence in the controller's logic; it does not certify the
car or the track. Battery health and optical read quality remain physical prerequisites
(tonight's off-tracks were a ~3.64 V battery, not a logic fault).

## 8. Difficulty levels (calm → crazy)

Selectable self-driving levels scale how hard autonomous cars push. A level only
raises *targets*; the effective speed is always `min(operator topSpeed, per-car
cap, level cruise)`, and curve speed is `min(level curveTarget, that cap)`, so a
level can never exceed the operator's global ceiling (INV-4/INV-6 hold unchanged).

| Level | cruise | curveTarget | straightMargin | laneMargin | lane span | lane every |
|---|---|---|---|---|---|---|
| Calm | 260 | 200 | 260 | 420 | 0 (centred) | — |
| Cruise | 360 | 260 | 200 | 320 | 1 lane | 3 sections |
| Spirited *(default)* | 450 | 300 | 150 | 250 | 2 lanes | 2 sections |
| Race | 600 | 340 | 120 | 210 | 2 lanes | 1 section |
| Crazy | 760 | 380 | 90 | 170 | 3 lanes | 1 section |

- **Speed** rises hard on straights (safe) and gently on curves (curves derail).
- **Lane weave**: `laneSpanLanes` sets how many lanes wide the car sweeps;
  direction alternates per committed change so it weaves instead of parking in one
  outer lane. `laneEverySections` throttles how often. The `autonomyStep` guard
  still allows **one maneuver per section visit** and requires a fresh reference,
  margin and clear safety (INV-1), so a level cannot spam lane changes.
- To actually see Race/Crazy speeds the operator must raise the speed ceiling;
  otherwise the ceiling clamps every level to the same value.

`AUTONOMY_LEVELS` lives in `autonomy.mjs`; `game.setAutonomyLevel(name)` selects
one and the host UI exposes a picker. Levels are covered by
`autonomy-integration.test.mjs` (monotonic calm < spirited < crazy, ceiling
clamp, curve target, calm-stays-centred, unknown-name rejection).
