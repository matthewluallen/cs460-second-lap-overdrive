import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Game} from './game.mjs';
const data=n=>JSON.parse(readFileSync(new URL('./data/'+n+'.json',import.meta.url)));
function rig(){let now=0;const sent=[];let notify;const radio={onNotify(fn){notify=fn;return()=>{};},async write(b){sent.push([...b]);},close(){}};
 const game=new Game({pieces:data('pieces'),vehicles:data('vehicles'),weapons:data('weapons'),clock:()=>now});const d=game.addCar(radio,{model:8,control:'browser'});
 const position=(piece=36)=>{const b=new Uint8Array(11);b[0]=10;b[1]=0x27;b[2]=0;b[3]=piece;new DataView(b.buffer).setUint16(8,200,true);notify(b);};
 return {game,d,sent,position,at(t){now=t;game.tick(.04,now);}};}
test('H2 moving car with silent telemetry latches a named shared pit',()=>{const r=rig();r.d.input.throttle=1;r.at(0);r.at(5001);assert.equal(r.game.halted,true);assert.match(r.game.pitReason,/telemetry/i);assert.equal(r.d.car.speed,0);r.d.input.throttle=1;r.at(5100);assert.equal(r.d.car.speed,0);});
test('H2 telemetry gap stops within the configured interval',()=>{const r=rig();r.d.input.throttle=1;r.at(0);r.at(500);r.position();r.at(2501);assert.equal(r.game.halted,true);});
test('A2 telemetry watchdog timing is independent of the speed ceiling',()=>{
  // The gap watchdog is time-based (trackGapMs), so raising the ceiling to 400
  // does not change WHEN STOP fires after telemetry goes silent. (It does change
  // blind-travel distance per gap; the curve governor bounds that on curves.)
  for(const topSpeed of [300,400]){
    const r=rig();r.game.topSpeed=topSpeed;r.d.input.throttle=1;
    r.at(0);r.at(500);r.position();            // last optical report at 500 ms
    r.at(2499);assert.equal(r.game.halted,false,`still within the gap at ${topSpeed}`);
    r.at(2501);assert.equal(r.game.halted,true,`stops 2s after the last report at ${topSpeed}`);
    assert.match(r.game.pitReason,/telemetry/i);
    assert.equal(r.d.car.speed,0);
  }
});
test('H2 continued telemetry after STOP raises an alarm and resends STOP',async()=>{const r=rig();r.d.input.throttle=1;r.at(0);await r.d.car.pumpPromise;r.game.stopAll();await r.d.car.pumpPromise;const before=r.sent.length;r.at(1100);r.position();r.at(1140);await r.d.car.pumpPromise;assert.match(r.game.pitReason,/stop.*confirmed/i);assert.ok(r.sent.length>before);});
test('H2 scan cannot run past its wall-clock budget',()=>{const r=rig();r.game.startScan();for(let t=0;t<=46000;t+=500){r.at(t);r.position();}assert.equal(r.game.halted,true);assert.notEqual(r.game.phase,'scanning');assert.match(r.game.pitReason,/scan.*budget/i);});

test('H2 scan lap budget stops repeated anchor passes without closure',()=>{const r=rig();r.game.startScan();r.position(36);for(let i=0;i<3;i++){r.position(39);r.position(36);}assert.equal(r.game.halted,true);assert.match(r.game.pitReason,/lap budget/);});

test('M3 moving connection fault opens a named shared pit',async()=>{const r=rig();r.d.input.throttle=1;r.at(0);await r.d.car.pumpPromise;r.d.car.transport.write=async()=>{throw new Error('radio lost');};r.d.car.refreshBattery();await r.d.car.pumpPromise;assert.equal(r.game.halted,true);assert.match(r.game.pitReason,/connection|link/i);assert.equal(r.game.pitReady,false);});
test('M3 unexpected transport link loss on a moving car opens the pit',()=>{const r=rig();r.d.input.throttle=1;r.at(0);r.d.car.connectionLost();assert.equal(r.game.halted,true);assert.match(r.game.pitReason,/Groundshock.*Connection lost/);assert.equal(r.d.car.connected,false);});

// Hardware replay: the recorded short 0x29 format carries no trusted piece ID or
// wheel-distance fields. It must not stand in for validated track telemetry.
test('MXT short transition capture cannot keep moving telemetry watchdog alive', async () => {
 const {ReplayCar}=await import('./trace.mjs');
 const trace=JSON.parse(readFileSync(new URL('./fixtures/mxt-short-transitions.json',import.meta.url)));
 let now=0;const game=new Game({pieces:data('pieces'),vehicles:data('vehicles'),weapons:data('weapons'),clock:()=>now});
 const radio=new ReplayCar(trace,0),d=game.addCar(radio,{control:'browser'});d.input.throttle=.5;
 for(now=0;now<=5500;now+=20){radio.advance(now);game.tick(.02,now);await 0;}
 assert.equal(game.halted,true);assert.match(game.pitReason,/Telemetry timeout/);assert.equal(d.car.speed,0);
});
