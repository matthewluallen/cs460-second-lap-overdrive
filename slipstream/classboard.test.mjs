// Class telemetry board: scales to many cars, isolates classes, drops stale cars,
// caps size, and rejects bad input.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createClassBoard} from './classboard.mjs';

test('reports from many cars aggregate into one class view (well past a relay room cap)',()=>{
  let t=1000; const board=createClassBoard({now:()=>t});
  for (let i=0;i<20;i++) board.report('fall-cs460', {carId:'dev-'+i, label:'S'+i, modelName:'Guardian', speed:300, at:t});
  const v=board.view('fall-cs460');
  assert.equal(v.count,20,'20 cars > the 8-player relay cap');
});

test('classes are isolated from each other',()=>{
  let t=1000; const board=createClassBoard({now:()=>t});
  board.report('period1', {carId:'A', bestLapMs:9000, at:t});
  board.report('period2', {carId:'B', bestLapMs:8000, at:t});
  assert.equal(board.view('period1').count,1);
  assert.equal(board.view('period2').count,1);
  assert.equal(board.view('period1').grid[0].carId,'A');
});

test('a car drops from the view once its report goes stale',()=>{
  let t=1000; const board=createClassBoard({now:()=>t, ttlMs:5000});
  board.report('c', {carId:'A', at:t});
  t=1000+5001;
  board.report('c', {carId:'B', at:t});
  const v=board.view('c');
  assert.equal(v.count,1); assert.equal(v.grid[0].carId,'B');
});

test('per-class car count is capped',()=>{
  let t=1000; const board=createClassBoard({now:()=>t, maxCarsPerClass:5});
  for (let i=0;i<10;i++){ board.report('c', {carId:'dev-'+i, at:t}); t+=1; }
  assert.ok(board.view('c').count<=5);
});

test('bad classId or missing carId is rejected',()=>{
  const board=createClassBoard();
  assert.throws(()=>board.report('bad id!', {carId:'A'}));
  assert.throws(()=>board.report('ok', {}));
  assert.throws(()=>board.view('bad id!'));
});

test('view of an unknown class is empty, not an error',()=>{
  const board=createClassBoard();
  const v=board.view('never-seen');
  assert.equal(v.count,0); assert.deepEqual(v.grid,[]); assert.deepEqual(v.leaderboard,[]);
});
