// Per-lap splits, off-track and wrong-way flags for the race view.
import test from 'node:test';
import assert from 'node:assert/strict';
import {RoundSession} from './session.mjs';
const car = (id = 1, extra = {}) => ({id, name: 'Car ' + id, control: 'keys1', connected: true, located: true, circuitProgress: 0, circuitDirection: 1, kills: 0, deaths: 0, ...extra});
const row = (s, id = 1) => s.view().rows.find(r => r.id === id);

test('each completed lap is recorded as a split, consistent with best/last',()=>{
  const s = new RoundSession(); s.start('solo', [car()], 0, {durationMs: 60000});
  for (let i = 1; i <= 10; i++) s.update([car(1, {circuitProgress: (i * 0.2) % 1})], i * 1000);
  const r = row(s);
  assert.equal(r.laps, r.lapTimes.length, 'one split per lap');
  assert.ok(r.lapTimes.length >= 2);
  assert.equal(r.lastLapMs, r.lapTimes[r.lapTimes.length - 1]);
  assert.equal(r.bestLapMs, Math.min(...r.lapTimes));
});

test('a car off the track is flagged and earns no laps while off',()=>{
  const s = new RoundSession(); s.start('solo', [car()], 0, {durationMs: 60000});
  for (let i = 1; i <= 5; i++) s.update([car(1, {circuitProgress: (i * 0.2) % 1})], i * 1000); // 1 lap
  const lapsBefore = row(s).laps;
  for (let i = 6; i <= 10; i++) s.update([car(1, {located: false})], i * 1000);
  const r = row(s);
  assert.equal(r.offTrack, true, 'flagged off-track');
  assert.equal(r.laps, lapsBefore, 'no laps credited while off-track');
});

test('wrong-way is flagged against the established race direction and fabricates no lap',()=>{
  const s = new RoundSession(); s.start('solo', [car()], 0, {durationMs: 60000});
  s.update([car(1, {circuitProgress: 0.2, circuitDirection: 1})], 1000); // sets race direction = 1
  assert.equal(row(s).wrongWay, false);
  // Now drive the opposite way; direction flip resets the lap accumulator.
  for (let i = 2; i <= 8; i++) s.update([car(1, {circuitProgress: (1 - (i * 0.1)) % 1, circuitDirection: -1})], i * 1000);
  const r = row(s);
  assert.equal(r.wrongWay, true, 'flagged wrong-way');
  assert.equal(r.raceDirection, 1, 'race direction stays as first established');
  assert.equal(r.laps, 0, 'reversing never fabricated a forward lap');
});

test('returning to the track clears the off-track flag',()=>{
  const s = new RoundSession(); s.start('solo', [car()], 0, {durationMs: 60000});
  s.update([car(1, {located: false})], 1000);
  assert.equal(row(s).offTrack, true);
  s.update([car(1, {circuitProgress: 0.3})], 2000);
  assert.equal(row(s).offTrack, false);
});
