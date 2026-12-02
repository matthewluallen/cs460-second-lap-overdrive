// The class telemetry board HTTP endpoints (live-slipstream only): racers POST compact
// reports; the projector GETs the aggregated view. Scales past a relay room's player cap.
import test from 'node:test';
import assert from 'node:assert/strict';
import {request} from 'node:http';
import {once} from 'node:events';
import {createApp} from './server.mjs';

async function start(t){
  const app=createApp({slipstream:true});
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>new Promise((res,rej)=>{server.close(e=>e?rej(e):res());server.closeAllConnections();}));
  const call=(path,{method='GET',body}={})=>new Promise((resolve,reject)=>{
    const data=body===undefined?undefined:JSON.stringify(body);
    const req=request({hostname:'127.0.0.1',port:server.address().port,path,method,
      headers:data===undefined?{}:{'Content-Type':'application/json'}},res=>{
      let text='';res.setEncoding('utf8');res.on('data',c=>text+=c);
      res.on('end',()=>resolve({status:res.statusCode,json:()=>JSON.parse(text)}));
    });
    req.on('error',reject);req.setTimeout(2000,()=>req.destroy(new Error('timeout')));req.end(data);
  });
  return {call};
}

test('racers POST reports and the projector GETs an aggregated, many-car view',async t=>{
  const {call}=await start(t);
  for(let i=0;i<10;i++){
    const r=await call('/api/slipstream/class/period1/report',{method:'POST',
      body:{carId:'dev-'+i,label:'S'+i,modelName:'Guardian',speed:300,progress:i/10,laps:1,bestLapMs:9000+i*10,at:Date.now()}});
    assert.equal(r.status,200);
  }
  const view=await call('/api/slipstream/class/period1');
  assert.equal(view.status,200);
  const v=view.json();
  assert.equal(v.count,10,'ten cars at once, past the 8-player relay cap');
  assert.equal(v.leaderboard[0].bestLapMs,9000,'fastest ranked first');
});

test('classes are isolated and an unknown class is empty, not an error',async t=>{
  const {call}=await start(t);
  await call('/api/slipstream/class/alpha/report',{method:'POST',body:{carId:'A',at:Date.now()}});
  assert.equal((await call('/api/slipstream/class/beta')).json().count,0);
  assert.equal((await call('/api/slipstream/class/alpha')).json().count,1);
});

test('bad input is a bounded 400, not a crash',async t=>{
  const {call}=await start(t);
  assert.equal((await call('/api/slipstream/class/ok/report',{method:'POST',body:{}})).status,400,'missing carId');
  assert.equal((await call('/api/slipstream/class/bad%20id/report',{method:'POST',body:{carId:'A'}})).status,400,'invalid classId');
});
