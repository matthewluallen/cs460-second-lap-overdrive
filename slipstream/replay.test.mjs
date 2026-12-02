// Trace replay core: decode a saved trace, reconstruct per-car state at a time, and
// build a scrubbable timeline. Uses a committed hardware fixture for the real pipeline.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeTrace, carStateAt, replayTimeline} from './replay.mjs';
const fixture = n => JSON.parse(readFileSync(new URL('./fixtures/' + n + '.json', import.meta.url)));

test('decodeTrace reads a committed hardware trace into per-car timelines',()=>{
  const d = decodeTrace(fixture('groundshock-numbered-steering-cancelled'));
  assert.equal(d.cars.length, 1);
  assert.ok(d.duration > 0);
  assert.ok(d.cars[0].events.length > 0);
  assert.equal(d.source, 'hardware');
});

test('carStateAt reconstructs reported telemetry and counts lane requests + cancels',()=>{
  const d = decodeTrace(fixture('groundshock-numbered-steering-cancelled'));
  const end = carStateAt(d.cars[0], d.duration + 1);
  assert.ok(end.positions > 0, 'saw optical positions');
  assert.ok(end.laneRequests >= 1, 'a lane request was sent');
  assert.ok(end.cancels >= 1, 'a cancellation was reported');
  assert.ok(end.lastCancelAt >= end.lastLaneRequestAt, 'cancel follows the request in time');
});

test('carStateAt at t=0 is empty; state only reflects events up to t',()=>{
  const d = decodeTrace(fixture('groundshock-numbered-steering-cancelled'));
  const start = carStateAt(d.cars[0], 0);
  const before = carStateAt(d.cars[0], Math.max(0, (d.cars[0].events[0]?.t ?? 0) - 1));
  assert.equal(before.positions, 0);
  assert.equal(before.cancels, 0);
  assert.ok(start.lastEventAt === null || start.lastEventAt <= 0);
});

test('replayTimeline is sorted and includes lane-request and cancelled events',()=>{
  const d = decodeTrace(fixture('groundshock-numbered-steering-cancelled'));
  const tl = replayTimeline(d);
  assert.ok(tl.length > 0);
  for (let i = 1; i < tl.length; i++) assert.ok(tl[i].t >= tl[i-1].t, 'sorted by time');
  assert.ok(tl.some(e => e.kind === 'lane-request'));
  assert.ok(tl.some(e => e.kind === 'cancelled'));
});

test('a non-trace is rejected',()=>{
  assert.throws(()=>decodeTrace({not:'a trace'}));
});
