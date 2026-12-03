// Projector aggregation: reports merge newest-wins per car, stale cars drop, and the
// view gives a progress-sorted grid plus a per-car leaderboard.
import test from 'node:test';
import assert from 'node:assert/strict';
import {carReport, mergeReport, projectorView, REPORT_TTL_MS} from './projector.mjs';

test('carReport keeps a compact, well-formed shape',()=>{
  const r=carReport({carId:'dev-A',label:'Alex',model:12,modelName:'Guardian',firmware:11866,speed:300,lane:-4.5,battery:3900,located:true,progress:0.4,direction:1,laps:2,bestLapMs:9500,health:'ok',at:5});
  assert.equal(r.carId,'dev-A'); assert.equal(r.speed,300); assert.equal(r.health,'ok');
  const bad=carReport({carId:'x',speed:NaN,health:'weird'});
  assert.equal(bad.speed,0); assert.equal(bad.health,'ok');
});

test('carReport carries race-view flags (off-track, wrong-way, colour, last lap)',()=>{
  const r=carReport({carId:'A',offTrack:true,wrongWay:true,color:'#38bdf8',lastLapMs:9500});
  assert.equal(r.offTrack,true); assert.equal(r.wrongWay,true);
  assert.equal(r.color,'#38bdf8'); assert.equal(r.lastLapMs,9500);
  const d=carReport({carId:'B'});
  assert.equal(d.offTrack,false); assert.equal(d.wrongWay,false); assert.equal(d.color,null); assert.equal(d.lastLapMs,null);
});

test('mergeReport is newest-wins per car',()=>{
  let b=mergeReport([], carReport({carId:'A',speed:100,at:1}), 1000);
  b=mergeReport(b, carReport({carId:'B',speed:200,at:1}), 1000);
  b=mergeReport(b, carReport({carId:'A',speed:150,at:2}), 1100);
  assert.equal(b.length,2);
  assert.equal(b.find(r=>r.carId==='A').speed,150);
});

test('stale cars drop out of the view after the TTL',()=>{
  let b=mergeReport([], carReport({carId:'A',at:0}), 0);     // A received at 0
  b=mergeReport(b, carReport({carId:'B',at:0}), 1000);       // B received at 1000
  const now=6500;                                            // A age 6500 (stale), B age 5500 (fresh)
  assert.ok(now-0>REPORT_TTL_MS && now-1000<=REPORT_TTL_MS);
  const v=projectorView(b, now);
  assert.equal(v.count,1);
  assert.equal(v.grid[0].carId,'B','only the fresh car remains');
});

test('grid sorts by progress; leaderboard ranks per car by best lap',()=>{
  const now=1000;
  let b=[];
  b=mergeReport(b, carReport({carId:'A',label:'Alex',modelName:'Guardian',progress:0.2,bestLapMs:9500,laps:3,at:now}), now);
  b=mergeReport(b, carReport({carId:'B',label:'Bex',modelName:'Guardian',progress:0.8,bestLapMs:9000,laps:3,at:now}), now);
  const v=projectorView(b, now);
  assert.equal(v.grid[0].carId,'B','furthest-along first');
  assert.equal(v.leaderboard[0].label,'Bex');
  assert.equal(v.leaderboard[0].rank,1);
  assert.equal(v.leaderboard[1].label,'Alex');
});

test('two same-model cars stay distinct on the board by carId',()=>{
  const now=1000;
  let b=mergeReport([], carReport({carId:'dev-A',label:'Alex',modelName:'Guardian',bestLapMs:9000,at:now}), now);
  b=mergeReport(b, carReport({carId:'dev-B',label:'Bex',modelName:'Guardian',bestLapMs:9100,at:now}), now);
  const v=projectorView(b, now);
  assert.equal(v.count,2);
  assert.equal(v.leaderboard.length,2);
});
