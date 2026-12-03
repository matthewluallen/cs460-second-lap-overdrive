# Formal model (Level 2)

`Autonomy.tla` + `Autonomy.cfg` are a TLA+ model of the autonomy controller's per-car
safety envelope (review/AUTONOMY-DESIGN.md §2, §5). It mirrors `slipstream/autonomy.mjs`:
the environment picks any observation each step; the controller reacts deterministically;
TLC checks the safety invariants over the whole (small, abstracted) state space.

## Invariants checked
- **INV4_SpeedCap** — speed never exceeds the cap.
- **INV6_CurveSpeed** — off a confirmed straight-with-margin, speed ≤ curve target.
- **INV1_LaneGate** — a lane is issued only with a fresh reference, motion, clear safety, and a straight with lane margin.
- **INV2_UnsafeStops** — unsafe ⇒ stopped, disarmed, in Pit.
- **INV7_NoLaneUnsafe** — unsafe ⇒ no lane command.

## Run it (local; QA persona / sign-off gate)
TLC needs Java and `tla2tools.jar` (https://github.com/tlaplus/tlaplus/releases):

```
java -cp tla2tools.jar tlc2.TLC -config Autonomy.cfg Autonomy.tla
```

Expect TLC to report the invariants hold with no counterexample over the model's state
space. If an invariant fails, TLC prints a trace — fix `autonomy.mjs` and the model
together so they stay in correspondence, then re-run.

> Note: this model was authored and reviewed here, but the cloud session's sandbox
> declined to execute the downloaded jar, so TLC must be run locally (or in the
> Codespace) to record the pass. Level-1 property tests (`slipstream/autonomy.test.mjs`,
> 20k randomized iterations) already machine-check the same invariants in-repo.

## Correspondence to the implementation
Each branch of `Control` in `Autonomy.tla` matches a branch of `autonomyStep` in
`autonomy.mjs` (unsafe→pit; unarmed→idle/arm; not-located-or-stale→acquire; else
cruise/curve/lane). Keep them edited together; the Level-1 tests guard the JS side, TLC
guards the model side, and both assert the same INV-1..7.
