// Phone/gamepad continuous steering -> stable native fine-lane targets.
// A dead zone means a near-neutral control issues no lane command (the car holds
// its lane); outside it the target snaps to a real fine lane with hysteresis, so a
// held or wobbling tilt does not flood the car with lane-change commands.
import test from 'node:test';
import assert from 'node:assert/strict';
import {humanLaneTarget, FINE_LANE_MIN, FINE_LANE_MAX, FINE_LANE_STEP} from './car.mjs';

const FINE=[...Array(8)].flatMap((_,k)=>[FINE_LANE_MIN+k*FINE_LANE_STEP,-(FINE_LANE_MIN+k*FINE_LANE_STEP)]);

test('a near-neutral control issues no lane command (holds the current lane)',()=>{
  for(const s of [0,0.1,-0.1,0.14,-0.14,NaN,undefined]) assert.equal(humanLaneTarget(s),null,`dead zone at ${s}`);
});

test('every output is a real native fine lane within +/-67.5',()=>{
  for(let s=-1;s<=1;s+=0.01){
    const t=humanLaneTarget(s);
    if(t===null) continue;
    assert.ok(FINE.includes(t),`${t} from steer ${s.toFixed(2)} is a fine lane`);
    assert.ok(Math.abs(t)<=FINE_LANE_MAX);
  }
});

test('sign follows the host convention: positive tilt steers one way, negative the other',()=>{
  assert.ok(humanLaneTarget(0.9)<0);   // -s*max
  assert.ok(humanLaneTarget(-0.9)>0);
  assert.equal(humanLaneTarget(-1),FINE_LANE_MAX);
  assert.equal(humanLaneTarget(1),-FINE_LANE_MAX);
});

test('full deflection reaches the outermost lane; mid deflection a middle lane',()=>{
  assert.equal(Math.abs(humanLaneTarget(1)),67.5);
  const mid=Math.abs(humanLaneTarget(-0.5)); // 0.5*67.5=33.75 -> nearest fine 31.5
  assert.equal(mid,31.5);
});

test('hysteresis holds the previous lane against small movement, then switches',()=>{
  const prev=humanLaneTarget(-0.2); // raw=13.6 -> lane 13.5
  assert.equal(prev,13.5);
  // small increase in tilt keeps the same lane (within hysteresis of previous)
  assert.equal(humanLaneTarget(-0.22,prev),13.5);
  // a clear move past the hysteresis margin switches to the next lane
  const next=humanLaneTarget(-0.4,prev); // raw=27.2, |27.2-13.5|=13.7 >= 6.75
  assert.notEqual(next,13.5);
  assert.ok(FINE.includes(next));
});

test('returning into the dead zone yields null regardless of previous lane',()=>{
  assert.equal(humanLaneTarget(0.05,-67.5),null);
});
