import fs from 'node:fs';import path from 'node:path';import {fileURLToPath}from'node:url';import {normalizeForecastWind}from'./lib/surfline-wind.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),args=process.argv.slice(2),i=args.indexOf('--input');
if(i<0||!args[i+1])throw Error('Use --input path [--check]');
const input=JSON.parse(fs.readFileSync(args[i+1],'utf8')),at=new Date(input.retrievedAt),now=new Date();
if(!Number.isFinite(+at)||+at>+now+60000||+now-at>7200000)throw Error('Invalid or stale wind retrieval time');
const key=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const file=path.join(root,'data/surf.json'),data=JSON.parse(fs.readFileSync(file,'utf8')),targets=data.spots.filter(p=>p.forecastAutoUpdate),seen=new Set(),updated=[];
const dates=Array.from({length:7},(_,i)=>key(new Date(new Date(key(at)+'T12:00:00+09:00').getTime()+i*86400000)));
if(!Array.isArray(input.spots)||input.spots.length!==targets.length)throw Error('Require wind forecasts for all configured targets');
for(const row of input.spots){
 const point=targets.find(p=>p.id===row.id);if(!point||seen.has(row.id)||row.sourceUrl!==point.surflineUrl)throw Error('Invalid or duplicate wind forecast target');seen.add(row.id);
 if(!Array.isArray(row.winds)||row.winds.length!==7||new Set(row.winds.map(w=>key(new Date(w.forecastAt)))).size!==7)throw Error('Require seven distinct wind forecast dates');
 point.windForecasts=row.winds.map(w=>{const date=key(new Date(w.forecastAt));if(!dates.includes(date))throw Error('Wind date must be within the seven forecast days');const wind=normalizeForecastWind(w,date,input.retrievedAt),forecast=point.forecasts.find(f=>f.date===date);if(forecast)forecast.wind=wind;return {date,wind};}).sort((a,b)=>a.date.localeCompare(b.date));
 point.windForecastRetrievedAt=input.retrievedAt;updated.push(point.id);
}
data.retrievedAt=input.retrievedAt;
if(!args.includes('--check')){fs.writeFileSync(file+'.tmp',JSON.stringify(data,null,2)+'\n');fs.renameSync(file+'.tmp',file);}
console.log(JSON.stringify({updated,windForecasts:updated.length*7,checkOnly:args.includes('--check')}));
