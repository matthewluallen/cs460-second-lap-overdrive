// Power Zone capture & mapping (D1): capture records localization context at each
// special code; the mapping aggregates captures into a code->location inference
// without awarding any effect.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mapZoneObservations, KNOWN_ZONE_CODES} from './powerzone.mjs';
import {Car} from './car.mjs';
import {ID} from './protocol.mjs';
const data=n=>JSON.parse(readFileSync(new URL('./data/'+n+'.json',import.meta.url)));

function zoneCode(code){ const b=new Uint8Array(7),v=new DataView(b.buffer); b[0]=6; b[1]=ID.ZONE_SUPERCODE; v.setUint32(2,code,true); b[6]=1; return b; }

test('a located zone code is captured with its piece, direction and progress',async()=>{
  const radio={onNotify(fn){radio.fn=fn;return()=>{};},async write(){},close(){}};
  const c=new Car(radio,{pieces:new (await import('./track.mjs')).Pieces(data('pieces'))});
  await c.initialization;
  // Put the car on a known location so the localizer has an estimate.
  c.localizer={estimate:()=>({located:true,index:4,progress:0.3,direction:1,lateral:-4.5}),track:{pieces:[{},{},{},{},{id:57}]},feed(){},invalidate(){}};
  c.reportedSpeed=300;
  radio.fn(zoneCode(0x75f9));
  const obs=c.telemetry.zoneObservations;
  assert.equal(obs.length,1);
  assert.equal(obs[0].code,0x75f9);
  assert.equal(obs[0].type,'zoneSupercode');
  assert.equal(obs[0].located,true);
  assert.equal(obs[0].pieceIndex,4);
  assert.equal(obs[0].pieceId,57);
  assert.equal(obs[0].direction,1);
  assert.equal(obs[0].speed,300);
});

test('an unlocated code is still captured but marked not located',async()=>{
  const radio={onNotify(fn){radio.fn=fn;return()=>{};},async write(){},close(){}};
  const c=new Car(radio,{pieces:new (await import('./track.mjs')).Pieces(data('pieces'))});
  await c.initialization;
  c.localizer={estimate:()=>({located:false}),track:{pieces:[]},feed(){},invalidate(){}};
  radio.fn(zoneCode(0x27db));
  assert.equal(c.telemetry.zoneObservations[0].located,false);
  assert.equal(c.telemetry.zoneObservations[0].pieceId,null);
});

test('mapping infers a consistent location from repeated clean passes',()=>{
  const obs=[0,1,2].map(()=>({code:0x75f9,located:true,pieceIndex:4,pieceId:57,progress:0.3,direction:1}));
  const m=mapZoneObservations(obs);
  const z=m.codes.find(c=>c.code===0x75f9);
  assert.equal(z.known,true);
  assert.equal(z.consistent,true);
  assert.equal(z.confidence,'location-consistent');
  assert.equal(z.pieceId,57);
  assert.deepEqual(z.directions,[1]);
  assert.equal(m.ready,true);
});

test('conflicting pieces or too few samples stay low confidence, not ready',()=>{
  const obs=[
    {code:0x75f9,located:true,pieceIndex:4,pieceId:57,progress:0.3,direction:1},
    {code:0x75f9,located:true,pieceIndex:5,pieceId:17,progress:0.8,direction:-1},
  ];
  const m=mapZoneObservations(obs);
  const z=m.codes[0];
  assert.equal(z.consistent,false);
  assert.equal(z.confidence,'low');
  assert.equal(m.ready,false);
});

test('no localized samples -> none, and the report never claims an effect',()=>{
  const m=mapZoneObservations([{code:0x75f9,located:false}]);
  assert.equal(m.codes[0].confidence,'none');
  assert.equal(m.ready,false);
  assert.match(m.note,/No Power Zone effect is implemented or awarded/);
});

test('known zone codes are the decompiled supercodes',()=>{
  assert.deepEqual([...KNOWN_ZONE_CODES].sort((a,b)=>a-b),[0x27db,0x75f9].sort((a,b)=>a-b));
  const m=mapZoneObservations([{code:0x1234,located:true,pieceIndex:1,pieceId:9,progress:0.5,direction:1}]);
  assert.equal(m.codes[0].known,false,'an unknown code is not treated as a zone code');
});
