// Integration: the 'auto' control drives through the real game loop (ceiling clamp,
// reference-gated steerTo, watchdog all still apply). Confirms autonomy cruises at the
// cap on a straight, holds the curve target on a curve, waits until armed, and stops.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Game} from './game.mjs';
import {buildTrack, LAYOUTS} from './sim.mjs';
const data=n=>JSON.parse(readFileSync(new URL('./data/'+n+'.json',import.meta.url)));

function rig(){ let now=1000; const radio=()=>({onNotify(){return()=>{};},async write(){},close(){}});
  const game=new Game({pieces:data('pieces'),vehicles:data('vehicles'),weapons:data('weapons'),clock:()=>now});
  return {game,radio,at:v=>now=v,get now(){return now;}}; }
async function auto(game,radio){ const d=game.addCar(radio()); await d.car.initialization; await d.car.pumpPromise; game.setControl(d,'auto'); return d; }
function feed(car,{curve},now){ const id=curve?17:36, locationId=curve?10:30;
  car.localizer.feed({type:'position',pieceId:id,locationId,reverse:false,speed:300},now);
  car.telemetry.lastPositionAt=now; car.lastTrackAt=now; }

test('an unarmed auto car stays stopped',async()=>{
  const h=rig(); const d=await auto(h.game,h.radio);
  h.game.useTrack(buildTrack(h.game.pieces,LAYOUTS.Capsule)); h.game.topSpeed=400; h.game.resume();
  feed(d.car,{curve:false},h.now);
  h.game.tick(.04,h.now); await d.car.pumpPromise;
  assert.equal(d.car.speed,0,'no motion until the round arms it');
});

test('armed auto car cruises at the cap on a straight and holds the curve target on a curve',async()=>{
  const h=rig(); const d=await auto(h.game,h.radio);
  h.game.useTrack(buildTrack(h.game.pieces,LAYOUTS.Capsule)); h.game.topSpeed=400; h.game.resume(); h.game.armComputers();
  // A few ticks: acquire (needs speed>0 for a fresh reference), then cruise.
  for (let i=0;i<4;i++){ h.at(h.now+40); feed(d.car,{curve:false},h.now); h.game.tick(.04,h.now); await d.car.pumpPromise; }
  assert.equal(d.car.speed,400,'cruises at the cap on a confirmed straight');
  for (let i=0;i<3;i++){ h.at(h.now+40); feed(d.car,{curve:true},h.now); h.game.tick(.04,h.now); await d.car.pumpPromise; }
  assert.equal(d.car.speed,300,'holds the curve target on a curve');
});

test('a per-car cap limits the autonomous cruise speed',async()=>{
  const h=rig(); const d=await auto(h.game,h.radio); d.speedCeiling=320;
  h.game.useTrack(buildTrack(h.game.pieces,LAYOUTS.Capsule)); h.game.topSpeed=400; h.game.resume(); h.game.armComputers();
  for (let i=0;i<4;i++){ h.at(h.now+40); feed(d.car,{curve:false},h.now); h.game.tick(.04,h.now); await d.car.pumpPromise; }
  assert.equal(d.car.speed,320,'never above the per-car cap');
});

test('STOP halts the autonomous car',async()=>{
  const h=rig(); const d=await auto(h.game,h.radio);
  h.game.useTrack(buildTrack(h.game.pieces,LAYOUTS.Capsule)); h.game.topSpeed=400; h.game.resume(); h.game.armComputers();
  for (let i=0;i<3;i++){ h.at(h.now+40); feed(d.car,{curve:false},h.now); h.game.tick(.04,h.now); await d.car.pumpPromise; }
  assert.ok(d.car.speed>0,'moving');
  h.game.stopAll(); await d.car.pumpPromise;
  assert.equal(d.car.speed,0,'stopAll stops autonomy');
});
