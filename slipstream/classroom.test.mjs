// Classroom data: identity distinguishes same-model cars, leaderboard ranks per car,
// and the student test log aggregates to candidate (never accepted) evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {carIdentity, boardKey, buildLeaderboard, makeTestEntry, validateTestEntry, summarizeTestLog, TEST_STAGES} from './classroom.mjs';

test('two same-model cars get distinct identities by device id, with student labels',()=>{
  const a=carIdentity({id:1,studentLabel:'Alex',car:{model:12,name:'Guardian',version:11866,transport:{id:'dev-AAA'}}});
  const b=carIdentity({id:2,studentLabel:'Bex',car:{model:12,name:'Guardian',version:11866,transport:{id:'dev-BBB'}}});
  assert.notEqual(a.key,b.key);
  assert.equal(a.key,'dev-AAA'); assert.equal(a.label,'Alex');
  assert.equal(b.label,'Bex');
});

test('a simulated car with no device id falls back to its driver slot',()=>{
  const s=carIdentity({id:3,car:{model:12,name:'Guardian',transport:{}}});
  assert.equal(s.key,'slot:3'); assert.equal(s.deviceId,null);
});

test('boardKey: real cars use their device id; sim cars are namespaced per browser',()=>{
  const real=carIdentity({id:1,car:{model:12,transport:{id:'dev-AAA'}}});
  assert.equal(boardKey(real,'clientX'),'dev-AAA','device id already unique');
  // Two students, both driver slot 1 with no device id: must NOT collide.
  const simA=carIdentity({id:1,car:{model:12,transport:{}}});
  const simB=carIdentity({id:1,car:{model:12,transport:{}}});
  assert.notEqual(boardKey(simA,'clientA'),boardKey(simB,'clientB'));
  assert.equal(boardKey(simA,'clientA'),'clientA:slot:1');
});

test('leaderboard ranks per car identity, keeps the best run label, ties share a rank',()=>{
  const rows=buildLeaderboard([
    {key:'dev-AAA',label:'Alex',modelName:'Guardian',bestLapMs:9500,laps:3},
    {key:'dev-BBB',label:'Bex',modelName:'Guardian',bestLapMs:9000,laps:3},
    {key:'dev-CCC',label:'Cy',modelName:'Groundshock',bestLapMs:9000,laps:2},
    {key:'dev-AAA',label:'Alex',modelName:'Guardian',bestLapMs:9800,laps:4}, // worse, ignored
    {key:'dev-DDD',label:'Dee',bestLapMs:0}, // invalid, dropped
  ]);
  assert.equal(rows.length,3);
  assert.equal(rows[0].rank,1); assert.equal(rows[1].rank,1,'9000 tie shares rank 1');
  assert.equal(rows[2].rank,3); assert.equal(rows[2].key,'dev-AAA');
  assert.equal(rows[2].bestLapMs,9500,'kept the best of Alex runs');
  assert.equal(rows[0].bestLapS,9);
});

test('a test entry normalises unknown fields and validation requires who/what/stage',()=>{
  const e=makeTestEntry({key:'dev-AAA',label:'Alex',stage:'curve-assist',outcome:'moved',speed:400,control:'phone',notes:'clean'});
  assert.equal(e.stage,'curve-assist'); assert.equal(e.outcome,'moved'); assert.equal(e.speed,400);
  assert.equal(validateTestEntry(e).ok,true);
  const bad=makeTestEntry({stage:'nope',outcome:'moved'});
  assert.equal(bad.stage,null);
  const v=validateTestEntry(bad);
  assert.equal(v.ok,false);
  assert.ok(v.errors.includes('student name') && v.errors.includes('car identity (connect a car first)'));
});

test('summary flags a clean stage as candidate and finds a candidate top speed',()=>{
  const log=[
    makeTestEntry({key:'dev-AAA',label:'Alex',modelName:'Guardian',stage:'curve-assist',outcome:'moved',speed:350,at:1}),
    makeTestEntry({key:'dev-AAA',label:'Alex',modelName:'Guardian',stage:'curve-assist',outcome:'moved',speed:400,at:2}),
  ];
  const s=summarizeTestLog(log);
  const car=s.cars.find(c=>c.key==='dev-AAA');
  assert.equal(car.stages['curve-assist'].candidate,true);
  assert.equal(car.candidateTopSpeed,400);
  assert.match(car.note,/instructor confirms before it becomes accepted/);
});

test('a bad outcome blocks the candidate flag and caps the candidate speed',()=>{
  const log=[
    makeTestEntry({key:'dev-AAA',label:'Alex',stage:'curve-assist',outcome:'moved',speed:350,at:1}),
    makeTestEntry({key:'dev-AAA',label:'Alex',stage:'curve-assist',outcome:'off-track',speed:400,at:2}),
    makeTestEntry({key:'dev-AAA',label:'Alex',stage:'curve-assist',outcome:'moved',speed:350,at:3}),
  ];
  const car=summarizeTestLog(log).cars[0];
  assert.equal(car.stages['curve-assist'].candidate,false,'an off-track blocks the stage');
  assert.equal(car.candidateTopSpeed,350,'top clean speed under the failure');
});

test('summary never emits an accepted status',()=>{
  const s=summarizeTestLog([makeTestEntry({key:'k',label:'L',stage:'race',outcome:'moved',speed:300})]);
  assert.ok(!JSON.stringify(s).includes('"accepted"'));
  assert.deepEqual([...TEST_STAGES].includes('power-zone'),true);
});
