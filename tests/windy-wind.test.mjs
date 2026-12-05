import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {spawnSync}from'node:child_process';
import {relativeWind,normalizeWindyWind}from'../scripts/lib/windy-wind.mjs';
test('wind FROM direction handles onshore/offshore, crosswind and wraparound',()=>{
 assert.equal(relativeWind(180,180,3),'オンショア');assert.equal(relativeWind(0,180,3),'オフショア');assert.equal(relativeWind(90,180,3),'サイド');
 assert.equal(relativeWind(359,1,3),'オンショア');assert.equal(relativeWind(225,180,3),'オンショア');assert.equal(relativeWind(45,180,3),'オフショア');assert.equal(relativeWind(0,180,.4),'無風');
});
test('imports all targets atomically and preserves BCM and Surfline',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'windy-import-'));
 try{
  fs.cpSync(new URL('../scripts/',import.meta.url),path.join(root,'scripts'),{recursive:true});fs.mkdirSync(path.join(root,'data'));
  const now=new Date(),key=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(d),today=key(now),dates=Array.from({length:7},(_,i)=>key(new Date(+new Date(today+'T12:00:00+09:00')+i*864e5)));
  const spots=['a','b'].map(id=>({id,lat:35.3,lon:139.5,forecastAutoUpdate:true,coastFacingDegrees:180,observation:{date:today,score:20},forecasts:[{date:today,min:0,max:.3}],windForecasts:[{date:today,wind:{source:'Surfline'}}]}));
  const data={spots,automation:{times:['06:15','07:15','09:15']}},file=path.join(root,'data/surf.json'),inputFile=path.join(root,'input.json');fs.writeFileSync(file,JSON.stringify(data));
  const input={retrievedAt:now.toISOString(),spots:spots.map(p=>({id:p.id,sourceUrl:'https://www.windy.com/35.30000/139.50000',winds:dates.map(date=>({source:'Windy',model:'ECMWF',forecastAt:date+'T09:00:00+09:00',speedKt:10,gustKt:20,directionDegrees:0}))}))};
  const run=check=>spawnSync(process.execPath,[path.join(root,'scripts/update-windy-wind.mjs'),'--input',inputFile,...(check?['--check']:[])]);
  fs.writeFileSync(inputFile,JSON.stringify(input));assert.equal(run(true).status,0);assert.equal(fs.readFileSync(file,'utf8'),JSON.stringify(data));assert.equal(run(false).status,0);
  const saved=JSON.parse(fs.readFileSync(file));assert.equal(saved.spots.flatMap(p=>p.windyForecasts).length,14);assert.deepEqual(saved.automation,data.automation);
  for(let i=0;i<2;i++)for(const k of ['observation','forecasts','windForecasts'])assert.deepEqual(saved.spots[i][k],spots[i][k]);
  const valid=fs.readFileSync(file,'utf8');input.spots[1].winds[6].directionDegrees=360;fs.writeFileSync(inputFile,JSON.stringify(input));assert.notEqual(run(false).status,0);assert.equal(fs.readFileSync(file,'utf8'),valid);
  input.spots.pop();fs.writeFileSync(inputFile,JSON.stringify(input));assert.notEqual(run(false).status,0);assert.equal(fs.readFileSync(file,'utf8'),valid);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
test('preserves original knots, model and timestamp; rejects missing coast and incorrect time',()=>{
 const w={source:'Windy',model:'ECMWF',forecastAt:'2026-12-06T09:00:00+09:00',speedKt:10,gustKt:20,directionDegrees:0},p={coastFacingDegrees:180};
 const r=normalizeWindyWind(w,p,'2026-12-05T01:07:09Z');assert.equal(r.speedMps,5.1);assert.equal(r.gustMps,10.3);assert.equal(r.speedKt,10);assert.equal(r.relative,'オフショア');assert.equal(r.modelRunAt,null);
 for(const patch of [{source:'Surfline'},{model:'GFS'},{speedKt:null},{directionDegrees:360},{forecastAt:'2026-12-06T12:00:00+09:00'}])assert.throws(()=>normalizeWindyWind({...w,...patch},p,'2026-12-05T01:07:09Z'));
 assert.throws(()=>normalizeWindyWind(w,{},'2026-12-05T01:07:09Z'));
});
