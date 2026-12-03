// Multi-car / mixed-edition integration: the Sprint A-C features (curve-speed
// governor, per-car capabilities) must compose safely across 2-4 cars of different
// models, and STOP must halt every car regardless of edition or control.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Game} from './game.mjs';
import {buildTrack, LAYOUTS} from './sim.mjs';
const data=n=>JSON.parse(readFileSync(new URL('./data/'+n+'.json',import.meta.url)));
const vehicles=data('vehicles'), weapons=data('weapons'), pieces=data('pieces');

function newGame(){ let now=1000; const radio=()=>({onNotify(){return()=>{};},async write(){},close(){}});
  const game=new Game({pieces,vehicles,weapons,clock:()=>now});
  return {game, at:v=>now=v, get now(){return now;}, radio}; }
async function addHuman(game,radio,model){ const d=game.addCar(radio(),{model}); await d.car.initialization; await d.car.pumpPromise; game.setControl(d,'browser'); return d; }
function feed(car,{curve},now){ const id=curve?17:36, locationId=curve?10:30;
  car.localizer.feed({type:'position',pieceId:id,locationId,reverse:false,speed:300},now);
  car.telemetry.lastPositionAt=now; car.lastTrackAt=now; }

test('curve assist governs each human car independently by its own geometry',async()=>{
  const h=newGame();
  const a=await addHuman(h.game,h.radio,12); // Guardian
  const b=await addHuman(h.game,h.radio,8);  // Groundshock
  h.game.useTrack(buildTrack(h.game.pieces,LAYOUTS.Capsule));
  h.game.topSpeed=400; h.game.curveAssist=true; h.game.resume();
  a.input={throttle:1,lane:null}; b.input={throttle:1,lane:null};
  feed(a.car,{curve:false},h.now);  // A on a straight
  feed(b.car,{curve:true},h.now);   // B on a curve
  h.game.tick(.04,h.now); await a.car.pumpPromise; await b.car.pumpPromise;
  assert.equal(a.car.speed,400,'straight car runs the full ceiling');
  assert.equal(b.car.speed,300,'curve car is governed, independently of the other');
});

test('mixed editions report their own capabilities in one game',async()=>{
  const h=newGame();
  const guardian=await addHuman(h.game,h.radio,12); guardian.car.version=11866;
  const groundshock=await addHuman(h.game,h.radio,8); groundshock.car.version=11866;
  const mammoth=await addHuman(h.game,h.radio,18); mammoth.car.version=11866;
  const gc=h.game.capabilities(guardian), sc=h.game.capabilities(groundshock), mc=h.game.capabilities(mammoth);
  assert.equal(gc.identity.name,'Guardian'); assert.equal(gc.controls.computer.state,'accepted');
  assert.equal(sc.identity.name,'Groundshock'); assert.equal(sc.controls.computer.state,'unverified');
  assert.equal(mc.identity.name,'Mammoth'); assert.equal(mc.controls.computer.state,'unverified');
  // Each car still catalogues its own (unimplemented) attacks.
  assert.ok(gc.attacks.length && gc.attacks.every(x=>x.status==='unimplemented'));
});

test('STOP halts every car regardless of edition, control or geometry',async()=>{
  const h=newGame();
  const a=await addHuman(h.game,h.radio,12);
  const b=await addHuman(h.game,h.radio,8);
  const c=await addHuman(h.game,h.radio,18);
  h.game.setControl(b,'bot'); // mixed controls
  h.game.useTrack(buildTrack(h.game.pieces,LAYOUTS.Capsule));
  h.game.topSpeed=400; h.game.curveAssist=true; h.game.resume();
  for(const d of [a,c]) d.input={throttle:1,lane:null};
  for(const d of [a,b,c]){ feed(d.car,{curve:false},h.now); }
  if(h.game.battle) h.game.startBattle?.();
  h.game.tick(.04,h.now); for(const d of [a,b,c]) await d.car.pumpPromise;
  assert.ok(a.car.speed>0,'human A moving');
  h.game.stopAll(); for(const d of [a,b,c]) await d.car.pumpPromise;
  assert.ok([a,b,c].every(d=>d.car.speed===0),'every car stopped by STOP');
});

test('a higher ceiling on one car does not raise another car on a curve',async()=>{
  // Regression: the governor is per-car; one straight car at 400 must not lift a
  // curve car above its 300 cap in the same tick.
  const h=newGame();
  const straight=await addHuman(h.game,h.radio,12);
  const curve=await addHuman(h.game,h.radio,8);
  h.game.useTrack(buildTrack(h.game.pieces,LAYOUTS.Capsule));
  h.game.topSpeed=400; h.game.curveAssist=true; h.game.resume();
  straight.input={throttle:1,lane:null}; curve.input={throttle:1,lane:null};
  feed(straight.car,{curve:false},h.now); feed(curve.car,{curve:true},h.now);
  h.game.tick(.04,h.now); await straight.car.pumpPromise; await curve.car.pumpPromise;
  assert.equal(curve.car.speed,300);
  assert.equal(straight.car.speed,400);
});
