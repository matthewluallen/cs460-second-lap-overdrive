// Opt-in curve speed governor for human-driven cars (browser/phone/gamepad).
// It caps speed on curves and unconfirmed geometry so a driver can run a higher
// straight-line ceiling safely, and it never steers. At a 300 ceiling it is a
// no-op, matching the behaviour physically accepted so far.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Game} from './game.mjs';
import {buildTrack, LAYOUTS} from './sim.mjs';
import {trackGeometry, curveSpeedCeiling} from './battle.mjs';
const data=name=>JSON.parse(readFileSync(new URL('./data/'+name+'.json',import.meta.url)));

function freshGame(topSpeed){
  let now=1000;const sent=[];
  const radio={onNotify(){return()=>{};},async write(p){sent.push([...p]);},close(){}};
  const game=new Game({pieces:data('pieces'),weapons:data('weapons'),vehicles:data('vehicles'),clock:()=>now});
  return {game,radio,sent,at:v=>now=v,get now(){return now;}};
}
async function humanDriver(game,radio,topSpeed,now){
  const driver=game.addCar(radio);await driver.car.initialization;await driver.car.pumpPromise;
  game.useTrack(buildTrack(game.pieces,LAYOUTS.Capsule));game.topSpeed=topSpeed;game.setControl(driver,'browser');
  game.resume();
  return driver;
}
// Place the car on a confirmed ordinary straight (piece 36) or an ordinary curve
// (piece 17), with a fresh printed-code observation the governor will trust.
function feed(driver,{curve},now){
  const id=curve?17:36, locationId=curve?10:30;
  driver.car.localizer.feed({type:'position',pieceId:id,locationId,reverse:false,speed:300},now);
  driver.car.telemetry.lastPositionAt=now;driver.car.lastTrackAt=now;
}

test('curve assist is off by default: a human driver keeps the full ceiling on a curve',async()=>{
  const h=freshGame(400);const driver=await humanDriver(h.game,h.radio,400,h.now);
  assert.equal(h.game.curveAssist,false,'default off');
  feed(driver,{curve:true},h.now);driver.input={throttle:1,lane:null};
  h.game.tick(.04,h.now);await driver.car.pumpPromise;
  assert.equal(driver.car.speed,400,'without assist the curve is not governed');
});

test('curve assist caps a human driver on curves but allows full speed on straights (up to 400)',async()=>{
  for(const [topSpeed,straightSpeed,curveSpeed] of [[400,400,300],[350,350,300],[450,450,300]]){
    const h=freshGame(topSpeed);const driver=await humanDriver(h.game,h.radio,topSpeed,h.now);
    h.game.curveAssist=true;driver.input={throttle:1,lane:null};
    feed(driver,{curve:false},h.now);h.game.tick(.04,h.now);await driver.car.pumpPromise;
    assert.equal(driver.car.speed,straightSpeed,`straight at ${topSpeed}`);
    assert.equal(driver.input.lane,null,'governor never steers on a straight');
    feed(driver,{curve:true},h.now);h.game.tick(.04,h.now);await driver.car.pumpPromise;
    assert.equal(driver.car.speed,curveSpeed,`curve at ${topSpeed}`);
    assert.equal(driver.input.lane,null,'governor never steers on a curve');
  }
});

test('at a 300 ceiling the governor is a no-op (matches accepted behaviour)',async()=>{
  const h=freshGame(300);const driver=await humanDriver(h.game,h.radio,300,h.now);
  h.game.curveAssist=true;driver.input={throttle:1,lane:null};
  feed(driver,{curve:true},h.now);h.game.tick(.04,h.now);await driver.car.pumpPromise;
  assert.equal(driver.car.speed,300,'300 everywhere');
});

test('unconfirmed or stale geometry is governed to curve speed, not full speed',async()=>{
  const h=freshGame(400);const driver=await humanDriver(h.game,h.radio,400,h.now);
  h.game.curveAssist=true;driver.input={throttle:1,lane:null};
  // A straight observation that is now stale (older than the position max age).
  feed(driver,{curve:false},h.now);driver.car.telemetry.lastPositionAt=h.now-100000;
  h.game.tick(.04,h.now);await driver.car.pumpPromise;
  assert.equal(driver.car.speed,300,'stale straight evidence is treated conservatively');
});

test('STOP still wins over the governor',async()=>{
  const h=freshGame(400);const driver=await humanDriver(h.game,h.radio,400,h.now);
  h.game.curveAssist=true;driver.input={throttle:1,lane:null};
  feed(driver,{curve:false},h.now);h.game.tick(.04,h.now);await driver.car.pumpPromise;
  assert.equal(driver.car.speed,400);
  h.game.stopAll();await driver.car.pumpPromise;
  assert.equal(driver.car.speed,0,'stopAll overrides the governor');
});

test('curve governor bounds blind-travel distance within a telemetry gap at a 400 ceiling',async()=>{
  // Worst case is losing telemetry on a curve. With assist on, curve speed is held
  // to 300, so the car travels at most 300*gap before the time-based watchdog STOPs,
  // versus 400*gap ungoverned. The watchdog interval itself is unchanged.
  const h=freshGame(400);const driver=await humanDriver(h.game,h.radio,400,h.now);
  h.game.curveAssist=true;driver.input={throttle:1,lane:null};
  feed(driver,{curve:true},h.now);h.game.tick(.04,h.now);await driver.car.pumpPromise;
  assert.equal(driver.car.speed,300,'curve speed is governed before any gap');
  const gapS=h.game.safety.trackGapMs/1000;
  const governedBlind=driver.car.speed*gapS, ungovernedBlind=400*gapS;
  assert.equal(governedBlind,600);
  assert.ok(governedBlind<ungovernedBlind,'governed blind distance is strictly less than ungoverned');
});

test('curveSpeedCeiling helper: straight=1, curve holds 300 up to 450, floors at 2/3',()=>{
  assert.equal(curveSpeedCeiling(true,200,400),1);
  assert.equal(curveSpeedCeiling(true,100,400),Math.max(2/3,0.75),'under 150mm margin is treated as a curve');
  for(const [topSpeed,expectCurve] of [[300,300],[350,300],[400,300],[450,300],[600,400]]){
    assert.equal(curveSpeedCeiling(false,0,topSpeed)*topSpeed,expectCurve,`curve speed at ${topSpeed}`);
  }
});
