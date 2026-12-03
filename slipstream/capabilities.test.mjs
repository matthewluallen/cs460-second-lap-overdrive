// Per-car capability registry: honest statuses keyed by model+firmware. It must not
// report a control or speed as accepted beyond the committed hardware evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {carCapabilities, ACCEPTED, CURVE_TARGET} from './capabilities.mjs';
import {Game} from './game.mjs';
const data=n=>JSON.parse(readFileSync(new URL('./data/'+n+'.json',import.meta.url)));
const vehicles=data('vehicles'), weapons=data('weapons');

test('Guardian on firmware 11866 reports accepted Computer steering and a 300 ceiling',()=>{
  const cap=carCapabilities({model:12,version:11866,vehicles,weapons});
  assert.equal(cap.identity.name,'Guardian');
  assert.equal(cap.identity.accepted,true);
  assert.equal(cap.controls.computer.state,'accepted');
  assert.equal(cap.speed.acceptedCeiling,300);
  assert.equal(cap.speed.curveTarget,CURVE_TARGET);
});

test('human controls are software-ready, never accepted, even on the accepted car',()=>{
  const cap=carCapabilities({model:12,version:11866,vehicles,weapons});
  for(const c of ['browser','phone','gamepad']) assert.equal(cap.controls[c].state,'software',c);
});

test('an unlisted model/firmware reports no acceptance and no accepted ceiling',()=>{
  const cap=carCapabilities({model:8,version:11866,vehicles,weapons}); // Groundshock, not accepted
  assert.equal(cap.identity.name,'Groundshock');
  assert.equal(cap.identity.accepted,false);
  assert.equal(cap.controls.computer.state,'unverified');
  assert.equal(cap.speed.acceptedCeiling,null);
});

test('a different firmware on the accepted model is NOT treated as accepted',()=>{
  const cap=carCapabilities({model:12,version:99999,vehicles,weapons});
  assert.equal(cap.identity.accepted,false);
  assert.equal(cap.controls.computer.state,'unverified');
});

test('attacks are catalogued from the car bays but always marked unimplemented',()=>{
  const cap=carCapabilities({model:12,version:11866,vehicles,weapons});
  assert.ok(cap.attacks.length>=1);
  assert.ok(cap.attacks.every(a=>a.status==='unimplemented'),'no attack is implemented/accepted');
  const gun=cap.attacks.find(a=>a.bay==='attack');
  assert.equal(gun.name,'Machine gun','labelled via weapons.json type');
});

test('speed ceiling max is view-scoped (student vs advanced)',()=>{
  assert.equal(carCapabilities({model:12,version:11866,vehicles,weapons,view:'student'}).speed.maxConfigurable,300);
  assert.equal(carCapabilities({model:12,version:11866,vehicles,weapons,view:'advanced'}).speed.maxConfigurable,1200);
});

test('ACCEPTED entries each cite committed evidence',()=>{
  for(const [key,v] of Object.entries(ACCEPTED)){
    assert.match(v.evidence,/^review\/.*\.md$/,`${key} cites a review doc`);
    assert.ok(Number.isFinite(v.acceptedCeiling),`${key} has a numeric accepted ceiling`);
  }
});

test('Game.capabilities reads identity from the live car',async()=>{
  let now=0;const radio={onNotify(){return()=>{};},async write(){},close(){}};
  const game=new Game({pieces:data('pieces'),vehicles,weapons,clock:()=>now});
  const driver=game.addCar(radio,{model:12});await driver.car.initialization;
  driver.car.version=11866;
  const cap=game.capabilities(driver);
  assert.equal(cap.identity.name,'Guardian');
  assert.equal(cap.controls.computer.state,'accepted');
});
