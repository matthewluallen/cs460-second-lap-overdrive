// Per-driver speed ceiling: each student tunes their own car's top speed, never above
// the operator's global ceiling (the hard safety max). Composes with the curve governor.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Game} from './game.mjs';
import {buildTrack, LAYOUTS} from './sim.mjs';
const data=n=>JSON.parse(readFileSync(new URL('./data/'+n+'.json',import.meta.url)));
const vehicles=data('vehicles'), weapons=data('weapons'), pieces=data('pieces');

function rig(){ let now=1000; const radio=()=>({onNotify(){return()=>{};},async write(){},close(){}});
  const game=new Game({pieces,vehicles,weapons,clock:()=>now}); return {game,radio,at:v=>now=v,get now(){return now;}}; }
async function human(game,radio,model){ const d=game.addCar(radio(),{model}); await d.car.initialization; await d.car.pumpPromise; game.setControl(d,'browser'); return d; }
function straight(car,now){ car.localizer.feed({type:'position',pieceId:36,locationId:30,reverse:false,speed:300},now); car.telemetry.lastPositionAt=now; car.lastTrackAt=now; }

test('a per-driver ceiling caps that car; another car uses the global ceiling',async()=>{
  const h=rig(); const a=await human(h.game,h.radio,12); const b=await human(h.game,h.radio,8);
  h.game.useTrack(buildTrack(h.game.pieces,LAYOUTS.Capsule)); h.game.topSpeed=400; h.game.resume();
  a.speedCeiling=300;                 // student A tunes down
  a.input={throttle:1,lane:null}; b.input={throttle:1,lane:null};
  straight(a.car,h.now); straight(b.car,h.now);
  h.game.tick(.04,h.now); await a.car.pumpPromise; await b.car.pumpPromise;
  assert.equal(a.car.speed,300,'A at its own ceiling');
  assert.equal(b.car.speed,400,'B at the global ceiling');
});

test('a per-driver ceiling can never exceed the operator global ceiling',async()=>{
  const h=rig(); const a=await human(h.game,h.radio,12);
  h.game.useTrack(buildTrack(h.game.pieces,LAYOUTS.Capsule)); h.game.topSpeed=350; h.game.resume();
  a.speedCeiling=600;                 // request above the operator max
  a.input={throttle:1,lane:null}; straight(a.car,h.now);
  h.game.tick(.04,h.now); await a.car.pumpPromise;
  assert.equal(a.car.speed,350,'bounded by the global ceiling');
});

test('no per-driver ceiling falls back to the global ceiling',async()=>{
  const h=rig(); const a=await human(h.game,h.radio,12);
  h.game.useTrack(buildTrack(h.game.pieces,LAYOUTS.Capsule)); h.game.topSpeed=400; h.game.resume();
  a.input={throttle:1,lane:null}; straight(a.car,h.now);
  h.game.tick(.04,h.now); await a.car.pumpPromise;
  assert.equal(a.car.speed,400);
});

test('per-driver ceiling composes with curve assist (curve still capped to 300)',async()=>{
  const h=rig(); const a=await human(h.game,h.radio,12);
  h.game.useTrack(buildTrack(h.game.pieces,LAYOUTS.Capsule)); h.game.topSpeed=400; h.game.curveAssist=true; h.game.resume();
  a.speedCeiling=400;
  a.input={throttle:1,lane:null};
  a.car.localizer.feed({type:'position',pieceId:17,locationId:10,reverse:false,speed:300},h.now); // curve
  a.car.telemetry.lastPositionAt=h.now; a.car.lastTrackAt=h.now;
  h.game.tick(.04,h.now); await a.car.pumpPromise;
  assert.equal(a.car.speed,300,'curve cap applies within the per-driver ceiling');
});
