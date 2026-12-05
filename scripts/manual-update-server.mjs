import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const statePath=process.env.SURF_UPDATE_STATE||path.join(root,'.local/manual-update-status.json');
const port=Number(process.env.SURF_UPDATE_PORT||8766),origin='https://tsdesignltd.github.io';
const thread='01a21783-3f77-7281-937d-fac7841ef3f6';
const cli=process.env.SURF_CODEX_CLI||'/Applications/Codex.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex';
function state(){try{return JSON.parse(fs.readFileSync(statePath,'utf8'));}catch{return {status:'idle'};}}
function save(value){fs.mkdirSync(path.dirname(statePath),{recursive:true});fs.writeFileSync(statePath,JSON.stringify(value));}
const prompt=`サーフサイトの「情報取得を開始」ボタンからの依頼です。定時更新と同じ全対象（data/surf.jsonのBCM対象全地点とforecastAutoUpdate:true全地点）を今から取得し、検証・commit/push・GitHub Pages配信の一致確認まで実施してください。この会話の定時更新指示とscripts/update-bcm.mjs / update-surfline.mjsに従い、当日情報を原典から確認し、サンプル・前日・未確認値は取り込まないでください。ログインが必要ならユーザーに知らせてください。まず .local/manual-update-status.json を status:"running", startedAt:実際のISO日時 に更新。終了時は status:"complete" または "failed", finishedAt:実際のISO日時, message:日本語の短い結果 を同ファイルに保存してください。公開完了の確認前にcompleteにしないこと。定時更新の時刻設定は変更しないでください。Surflineは全forecastAutoUpdate地点の各予報日09:00 JSTの風も取得してください。各surflineUrl末尾のspotIdを使い、Macの通常ブラウザで https://services.surfline.com/kbyg/spots/forecasts/wind?spotId=ID&days=7&intervalHours=3 を開いて表示JSONを確認できます。units.windSpeed=KPH、utcOffset=9、timestampとdirectionType、speed、gust、direction、runInitializationTimestampを確認し、7日分をscripts/update-surfline-wind.mjsで検証・適用します。sourceUrlはカタログのsurflineUrl、winds各要素はsource:Surfline、forecastAt:対象時刻ISO、speedKph、gustKph、directionDegrees、relative:日本語原典向き、modelRunAt:原典モデル初期時刻ISOです。現在風を将来に流用せず、未取得なら明記してください。Windy（ECMWF）も全forecastAutoUpdate地点の座標に対して各日09:00 JSTを7日分取得してください。READMEのWindy取得手順とscripts/update-windy-wind.mjsに従い、座標・モデル・日付・時刻・kt単位を照合し、数値と矢印角度を取得して--check後に適用します。SurflineとBCMは維持し、海岸の代表方位や判定ルールを取得処理で変更しません。`;
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://127.0.0.1').pathname;
 const publicFiles={'/':'index.html','/index.html':'index.html','/assets/app.js':'assets/app.js','/assets/style.css':'assets/style.css','/assets/icon.svg':'assets/icon.svg','/assets/vendor/leaflet.js':'assets/vendor/leaflet.js','/assets/vendor/leaflet.css':'assets/vendor/leaflet.css','/data/surf.json':'data/surf.json'};
 if(req.method==='GET'&&Object.hasOwn(publicFiles,pathname)&&[`127.0.0.1:${port}`,`localhost:${port}`].includes(req.headers.host)){
  const file=publicFiles[pathname],ext=path.extname(file),type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'}[ext];
  res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self'; frame-ancestors 'none'"});res.end(fs.readFileSync(path.join(root,file)));return;
 }
 if(req.method==='GET'&&req.url==='/panel'&&[`127.0.0.1:${port}`,`localhost:${port}`].includes(req.headers.host)){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'"});res.end(fs.readFileSync(path.join(root,'assets/update-panel.html')));return;}
 const allowed=req.headers.origin===origin||req.headers.origin==='http://localhost:8080'||req.headers.origin===`http://127.0.0.1:${port}`||req.headers.origin===`http://localhost:${port}`;
 if(![`127.0.0.1:${port}`,`localhost:${port}`].includes(req.headers.host)||(!allowed&&!(!req.headers.origin&&req.method==='GET'&&req.url==='/status'))){res.writeHead(403);res.end();return;}
 const headers={'Access-Control-Allow-Origin':req.headers.origin||`http://127.0.0.1:${port}`,'Vary':'Origin','Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Private-Network':'true'};
 const reply=(code,value)=>{res.writeHead(code,headers);res.end(JSON.stringify(value));};
 if(req.method==='OPTIONS'){res.writeHead(204,headers);res.end();return;}
 if(req.url==='/status'&&req.method==='GET'){reply(200,state());return;}
 if(req.url!=='/start'||req.method!=='POST'){reply(404,{error:'Not found'});return;}
 if(req.headers['content-type']!=='application/json'){reply(415,{error:'JSON required'});return;}
 const previous=state();
 if(['queued','running'].includes(previous.status)&&Date.now()-Date.parse(previous.startedAt)<1800000){reply(200,previous);return;}
 const next={status:'queued',startedAt:new Date().toISOString(),message:'取得依頼を送信しています。'};save(next);
 execFile(cli,['queue','--thread',thread,'--message',prompt,'--resume'],{cwd:root,timeout:20000,maxBuffer:262144},(error,stdout,stderr)=>{
  // The agent may have started (or finished) while the queue command was returning.
  const current=state(),pending=current.status==='queued'&&current.startedAt===next.startedAt;
  const activeWriter=/already has an active writer/i.test(stderr);
  if(error||(/failed|warning|could not|unable/i.test(stderr)&&!activeWriter)){
   if(pending)save({...next,status:'failed',finishedAt:new Date().toISOString(),message:'取得依頼を開始できませんでした。Codexでこのタスクを開いてください。'});
   reply(pending?503:202,state());return;
  }
  if(pending)save({...next,message:activeWriter?'取得依頼を受け付けました。現在の作業終了後に開始します。':'Codexに取得を依頼しました。開始を待っています。'});
  reply(202,state());
 });
});
server.listen(port,'127.0.0.1',()=>console.log(`Manual update receiver: http://127.0.0.1:${port}`));
