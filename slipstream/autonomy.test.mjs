// Level-1 verification of the autonomy controller: the safety invariants (INV-1..7)
// hold on every command, across randomized observations (property testing) and in
// targeted scenarios. See review/AUTONOMY-DESIGN.md and formal/Autonomy.tla.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createAutonomy, arm, disarm, autonomyStep, AUTONOMY_DEFAULTS, effectiveCap} from './autonomy.mjs';
import {LANE_LIMIT} from './track.mjs';

// Deterministic PRNG so failures reproduce.
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }
function randomObs(r) {
  const pick = arr => arr[Math.floor(r() * arr.length)];
  return {
    connected: r() > 0.1, ready: r() > 0.1, located: r() > 0.3, freshReference: r() > 0.4,
    safety: pick(['clear', 'clear', 'clear', 'OffTrackLatch', 'HostStopped', 'TelemetryTimeout', 'Faulted']),
    offTrack: r() > 0.85, ordinaryStraight: r() > 0.5, remaining: Math.floor(r() * 600),
    sectionVisit: Math.floor(r() * 5), laneIntent: r() > 0.5 ? (r() * 200 - 100) : undefined
  };
}

test('property: every command respects INV-1, INV-4, INV-6, and the unsafe->pit rule', () => {
  const r = rng(12345), config = {ceiling: 400, curveTarget: 300};
  const cap = effectiveCap(config);
  let state = arm(createAutonomy());
  for (let i = 0; i < 20000; i++) {
    const obs = randomObs(r);
    const {state: next, command} = autonomyStep(state, obs, config);
    // INV-4: never exceed the cap.
    assert.ok(command.speed <= cap + 1e-9, `speed ${command.speed} <= cap ${cap}`);
    const unsafe = !obs.connected || !obs.ready || obs.offTrack === true || obs.safety !== 'clear';
    if (unsafe) {
      // INV-2/3/7: unsafe -> full stop, pit, disarmed.
      assert.equal(command.speed, 0); assert.equal(command.pit, true); assert.equal(next.armed, false); assert.equal(command.lane, null);
    } else if (next.armed) {
      // INV-6: off a confirmed straight-with-margin, speed is held to the curve target.
      const onStraight = obs.ordinaryStraight === true && obs.remaining >= AUTONOMY_DEFAULTS.straightMargin;
      if (!onStraight) assert.ok(command.speed <= 300 + 1e-9, 'curve/acquire speed <= curve target');
      // INV-1: a lane is only issued with fresh reference, speed>0, clear safety, on a
      // straight with lane margin, and a real target within bounds.
      if (command.lane !== null) {
        assert.ok(obs.located && obs.freshReference, 'lane needs a fresh reference');
        assert.ok(command.speed > 0, 'lane needs motion');
        assert.ok(obs.ordinaryStraight === true && obs.remaining >= AUTONOMY_DEFAULTS.laneMargin, 'lane needs a straight with margin');
        assert.ok(Math.abs(command.lane) <= LANE_LIMIT, 'lane within bounds');
      }
    }
    // Re-arm only via arm(): once disarmed it stays disarmed until explicitly armed.
    state = next.armed ? next : arm(next);
  }
});

test('unsafe conditions each force stop + pit + disarm', () => {
  const base = {connected: true, ready: true, located: true, freshReference: true, safety: 'clear', offTrack: false, ordinaryStraight: true, remaining: 500, sectionVisit: 1};
  for (const bad of [{connected: false}, {ready: false}, {offTrack: true}, {safety: 'OffTrackLatch'}, {safety: 'HostStopped'}, {safety: 'TelemetryTimeout'}]) {
    const {state, command} = autonomyStep(arm(createAutonomy()), {...base, ...bad});
    assert.equal(command.speed, 0, JSON.stringify(bad));
    assert.equal(command.pit, true, JSON.stringify(bad));
    assert.equal(state.armed, false, JSON.stringify(bad));
  }
});

test('idle until armed; disarm stops', () => {
  const obs = {connected: true, ready: true, located: true, freshReference: true, safety: 'clear', ordinaryStraight: true, remaining: 500, sectionVisit: 1};
  assert.equal(autonomyStep(createAutonomy(), obs).command.speed, 0, 'not armed = stopped');
  assert.equal(autonomyStep(disarm(arm(createAutonomy())), obs).command.speed, 0, 'disarmed = stopped');
});

test('acquire creeps at the curve target until located with a fresh reference', () => {
  const s = arm(createAutonomy());
  const a = autonomyStep(s, {connected: true, ready: true, located: false, freshReference: false, safety: 'clear'}, {ceiling: 400, curveTarget: 300});
  assert.equal(a.state.phase, 'Acquire'); assert.equal(a.command.speed, 300); assert.equal(a.command.lane, null);
});

test('straight cruises at the cap; curve holds the curve target', () => {
  const cfg = {ceiling: 400, curveTarget: 300};
  const onS = {connected: true, ready: true, located: true, freshReference: true, safety: 'clear', ordinaryStraight: true, remaining: 500, sectionVisit: 1};
  assert.equal(autonomyStep(arm(createAutonomy()), onS, cfg).command.speed, 400);
  const onC = {...onS, ordinaryStraight: false};
  assert.equal(autonomyStep(arm(createAutonomy()), onC, cfg).command.speed, 300);
});

test('per-car cap lowers the cruise speed below the operator ceiling', () => {
  const onS = {connected: true, ready: true, located: true, freshReference: true, safety: 'clear', ordinaryStraight: true, remaining: 500, sectionVisit: 1};
  assert.equal(autonomyStep(arm(createAutonomy()), onS, {ceiling: 400, perCarCap: 320, curveTarget: 300}).command.speed, 320);
});

test('at most one lane maneuver per section visit', () => {
  const cfg = {ceiling: 400, curveTarget: 300};
  const obs = {connected: true, ready: true, located: true, freshReference: true, safety: 'clear', ordinaryStraight: true, remaining: 500, sectionVisit: 7, laneIntent: 22.5};
  let {state, command} = autonomyStep(arm(createAutonomy()), obs, cfg);
  assert.equal(command.lane, 22.5, 'first visit issues the lane');
  ({state, command} = autonomyStep(state, obs, cfg));
  assert.equal(command.lane, null, 'same section visit does not repeat');
  ({state, command} = autonomyStep(state, {...obs, sectionVisit: 8}, cfg));
  assert.equal(command.lane, 22.5, 'a new section visit is eligible again');
});

test('lane intent is clamped to the lane bounds', () => {
  const cfg = {ceiling: 400, curveTarget: 300};
  const obs = {connected: true, ready: true, located: true, freshReference: true, safety: 'clear', ordinaryStraight: true, remaining: 500, sectionVisit: 1, laneIntent: 999};
  assert.equal(autonomyStep(arm(createAutonomy()), obs, cfg).command.lane, LANE_LIMIT);
});
