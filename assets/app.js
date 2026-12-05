'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateKey=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const fmt=(d,opts)=>new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',...opts}).format(new Date(d));
let clusters=[],areaFilter='all',levelFilter='all',windFilter='all',spotSort='default',windSource='Windy',data,day=0,selected='shichirigahama',map,markers=[],dates=[];
function refreshDates(){const today=dateKey(new Date());if(dates[0]===today)return false;const start=new Date(today+'T12:00:00+09:00');dates=Array.from({length:7},(_,i)=>dateKey(new Date(start.getTime()+i*864e5)));day=0;return true;}
refreshDates();
function forecastWind(s,date){
 const windy=s.windyForecasts?.find(f=>f.date===date)?.wind,surfline=s.windForecasts?.find(f=>f.date===date)?.wind??s.forecasts.find(f=>f.date===date)?.wind;
 return windSource==='Windy'?(windy??surfline):(surfline??windy);
}
function reading(s,index=day){const date=dates[index],wind=forecastWind(s,date);if(index===0&&s.observation?.date===date)return {...s.observation,kind:'observed'};if(index===0&&s.currentForecast?.date===date)return {...s.currentForecast,...(wind?{wind}:{}),kind:'forecast',score:null};const f=s.forecasts.find(f=>f.date===date);return f?{...f,...(wind?{wind}:{}),kind:'forecast',score:null}: {kind:'missing',score:null,...(wind?{wind}:{})};}
function windComparison(s){
 const date=dates[day],windy=s.windyForecasts?.find(f=>f.date===date)?.wind,surf=s.windForecasts?.find(f=>f.date===date)?.wind;
 const row=(label,w)=>`<div class="wind-compare-row"><b>${label}${w?.source===windSource?' · 選択中':''}</b><span>${w?`${esc(w.direction)} / ${esc(w.speedMps)} m/s / ${esc(w.relative)}`:'未取得'}</span></div>`;
 return `<section class="wind-compare" aria-label="風予報の比較"><h3>${fmt(date+'T09:00:00+09:00',{month:'numeric',day:'numeric'})} 9:00 の風予報</h3>${row('Windy · ECMWF',windy)}${row('Surfline',surf)}<p>${day===0&&s.observation?.date===date?'今日の地図・検索はBCMの観測を優先。':`地図・検索：${esc(forecastWind(s,date)?.source??'未取得')}${forecastWind(s,date)&&forecastWind(s,date).source!==windSource?'（選択元は未取得のため代替）':''}。`}Windyのオン／オフ／サイドは海岸の代表方位から独自に推定します。</p><a href="https://www.windy.com/${s.lat.toFixed(5)}/${s.lon.toFixed(5)}" target="_blank" rel="noopener">このポイントをWindyで確認 ↗</a></section>`;
}

function waveText(r){return r.kind==='observed'?r.size:r.kind==='forecast'?(r.max===0?'フラット':`${r.min}–${r.max} m`):'未取得';}
function ratio(r){if(r.kind==='forecast')return Math.min(.94,r.max/1.8);if(r.kind==='observed')return /アタマ|頭|オーバー|ダブル/.test(r.size)?.94:/カタ|肩/.test(r.size)?.85:/ムネ|胸/.test(r.size)?.74:/ハラ|腹/.test(r.size)?.62:/コシ|腰/.test(r.size)?.5:/モモ|腿/.test(r.size)?.35:.22;return 0;}
function sizeLevel(r){
 if(r.kind==='missing')return {key:'unknown',label:'サイズ未取得',short:'未取得'};
 if(r.kind==='forecast'){if(r.max===0)return {key:'flat',label:'フラット',short:'フラット'};if(r.max<=.6)return {key:'small',label:'初心者向け',short:'初心者向け'};if(r.max<=1)return {key:'medium',label:'中級',short:'中級'};return {key:'large',label:'上級',short:'上級'};}
 const text=r.size;
 if(/ムネ|胸|カタ|肩|アタマ|頭|オーバー|ダブル/.test(text))return {key:'large',label:'上級',short:'上級'};
 if(/コシ|腰|ハラ|腹/.test(text))return {key:'medium',label:'中級',short:'中級'};
 if(/ヒザ|膝|モモ|腿|スネ|すね/.test(text))return {key:'small',label:'初心者向け',short:'初心者向け'};
 if(/フラット/.test(text))return {key:'flat',label:'フラット',short:'フラット'};
 return {key:'unknown',label:'サイズ未取得',short:'未取得'};
}
const windDirections={'北':0,'北北東':22.5,'北東':45,'東北東':67.5,'東':90,'東南東':112.5,'南東':135,'南南東':157.5,'南':180,'南南西':202.5,'南西':225,'西南西':247.5,'西':270,'西北西':292.5,'北西':315,'北北西':337.5};
function windInfo(r){
 if(!r.wind)return null;
 if(typeof r.wind==='object')return r.wind;
 const m=r.wind.match(/^(.+?)[（(](.+?)[）)](.+)$/);
 return m?{relative:m[1],strength:m[2],direction:m[3],speedMps:null}:null;
}
function windSummary(r){const w=windInfo(r);return w?`${w.relative??'向き未取得'} / ${w.strength??'強さ未取得'} / ${w.direction??'方角未取得'}${w.source?' · '+w.source+(w.model?' '+w.model:''):''}${w.forecastAt?' · '+fmt(w.forecastAt,{hour:'2-digit',minute:'2-digit'})+' JST予想':''}${Number.isFinite(w.speedMps)&&!String(w.strength??'').includes('m/s')?` / ${w.speedMps} m/s`:''}`:(r.kind==='forecast'?'風予想 未取得':'風情報 未取得');}
function mapWind(r){const w=windInfo(r),relative=w?.relative??'';return /サイド/.test(relative)?'サイド':/オフショア/.test(relative)?'オフ':/オンショア/.test(relative)?'オン':/無風/.test(relative)?'無風':'—';}
function windPanel(r){
 const w=windInfo(r);
 if(!w)return `<section class="wind-panel wind-empty" aria-label="風の情報"><h3>風の情報</h3><p>${r.kind==='forecast'?'この日の風予想は未取得です。':'風情報は未取得です。'}</p><small>強さ・方角・海岸に対する向きは、原典で確認してください。</small></section>`;
 const degree=Number.isFinite(w.directionDegrees)?w.directionDegrees:windDirections[w.direction],bars=({'微':1,'弱':2,'中':3,'やや強':4,'強':4,'非常に強い':5})[w.strength]??0;
 return `<section class="wind-panel" aria-label="風の情報"><h3>風の情報 <small>${esc(w.source??'原典情報')}${w.model?' · '+esc(w.model):''}</small></h3>${w.forecastAt?`<p class="wind-forecast-time">${fmt(w.forecastAt,{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})} JST の予想</p>`:''}<div class="wind-overview"><svg class="wind-compass" viewBox="0 0 80 80" role="img" aria-label="${esc(w.direction??'未取得')}から吹く風"><circle cx="40" cy="43" r="27" fill="none" stroke="currentColor" opacity=".25"/><text x="40" y="10" text-anchor="middle" fill="currentColor" font-size="10">N</text><path d="M40 15v6M12 43h6M62 43h6M40 65v6" stroke="currentColor" opacity=".4"/>${degree!==undefined?`<g transform="rotate(${(degree+180)%360} 40 43)"><path d="M40 60V27m-9 11 9-11 9 11" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></g>`:'<text x="40" y="49" text-anchor="middle" fill="currentColor">—</text>'}</svg><div class="wind-direction"><span>海岸に対する向き</span><b>${esc(w.relative??'未取得')}</b><small>${esc(w.direction??'未取得')}から吹く風</small></div><div class="wind-strength"><span>風の強さ</span><b>${esc(w.strength??'未取得')}</b><div class="wind-bars" aria-hidden="true">${bars===0&&w.strength!=='無風'?'':[1,2,3,4,5].map(i=>`<i class="${i<=bars?'filled':''}" style="height:${5+i*3}px"></i>`).join('')}</div></div></div><p class="wind-speed">風速：${Number.isFinite(w.speedMps)?`${esc(w.speedMps)} m/s${Number.isFinite(w.speedKph)?`（原典 ${esc(Math.round(w.speedKph*10)/10)} km/h）`:Number.isFinite(w.speedKt)?`（原典 ${esc(w.speedKt)} kt）`:''}`:'数値未取得（BCMの強さ表記を表示）'}</p>${Number.isFinite(w.gustMps)?`<p class="wind-speed">突風予想：${esc(w.gustMps)} m/s</p>`:''}</section>`;
}
function waveGraphic(r,large=false){const h=ratio(r),y=102-h*85;return `<svg class="wave-graphic ${large?'large':''}" viewBox="0 0 210 116" role="img" aria-label="${esc(waveText(r))}の波サイズ比較。人物との比較は目安です"><defs><linearGradient id="water-${large?'l':'s'}-${h}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#86bfe4"/><stop offset="1" stop-color="#86bfe4" stop-opacity=".15"/></linearGradient></defs><path d="M8 102H204M8 61H204M8 21H204" class="wave-guide"/><g class="person" fill="currentColor"><circle cx="46" cy="18" r="9"/><path d="M37 39Q37 29 46 29Q55 29 55 39V65L59 100Q60 105 54 105Q50 105 50 101L46 76L43 101Q43 105 38 105Q33 105 34 100L37 65Z"/></g>${r.kind==='missing'?'':`<g transform="translate(279 0) scale(-1 1)"><path d="M72 103Q90 ${y+8} 125 ${y}Q152 ${y-4} 161 ${y+7}Q139 ${y+1} 139 ${y+22}Q145 ${y+39} 181 ${y+35}Q195 ${y+34} 207 ${y+46}V104Z" fill="url(#water-${large?'l':'s'}-${h})"/><path d="M72 103Q90 ${y+8} 125 ${y}Q152 ${y-4} 161 ${y+7}Q139 ${y+1} 139 ${y+22}Q145 ${y+39} 181 ${y+35}Q195 ${y+34} 207 ${y+46}" fill="none" stroke="#5b9ecb" stroke-width="2.5"/></g>`}<path d="M25 105h48" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;}
function visibleSpots(){return data.spots.filter(s=>areaFilter==='all'||s.region===areaFilter);}
function matchingSpots(){
 const points=visibleSpots().filter(s=>{const r=reading(s);return (levelFilter==='all'||sizeLevel(r).key===levelFilter)&&(windFilter==='all'||mapWind(r)===windFilter);});
 const levelRank={small:0,medium:1,large:2,flat:3,unknown:4},windRank={'オフ':0,'サイド':1,'オン':2,'無風':3,'—':4};
 if(spotSort==='wind')points.sort((a,b)=>windRank[mapWind(reading(a))]-windRank[mapWind(reading(b))]);
 if(spotSort.startsWith('level-'))points.sort((a,b)=>{const ar=levelRank[sizeLevel(reading(a)).key],br=levelRank[sizeLevel(reading(b)).key];if(ar>=3||br>=3)return ar-br;return spotSort==='level-desc'?br-ar:ar-br;});
 return points;
}
function initMap(){
 if(!window.L){$('map-failure').hidden=false;return;}
 map=L.map('map',{scrollWheelZoom:true,zoomControl:false}).setView([35.30,139.36],11);
 L.control.zoom({position:'bottomright'}).addTo(map);
 const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
 let errors=0;tiles.on('tileerror',()=>{if(++errors>3)$('map-failure').hidden=false;});tiles.on('tileload',()=>{$('map-failure').hidden=true;});
 for(const s of data.spots){const m=L.marker([s.lat,s.lon],{title:s.name,keyboard:true,icon:L.divIcon({className:'score-pin',html:'',iconSize:[36,36]})});m.on('click',()=>choose(s.id));m.bindTooltip(s.name,{direction:'top',offset:[0,-14],className:'spot-tooltip'});markers.push({m,s});}
 map.on('zoomend',groupMarkers);fitMap();if('ResizeObserver' in window){const layoutObserver=new ResizeObserver(()=>{map.invalidateSize({pan:false});$('map-section').style.setProperty('--map-card-height',$('map').closest('.map-card').getBoundingClientRect().height+'px');groupMarkers();});layoutObserver.observe($('map'));layoutObserver.observe($('map').closest('.map-card'));}
}
function groupMarkers(){
 if(!map)return;
 for(const c of clusters)map.removeLayer(c);clusters=[];
 for(const {m}of markers)map.removeLayer(m);
 const allowed=new Set(matchingSpots().map(s=>s.id)),groups=[];
 for(const entry of markers){
  if(!allowed.has(entry.s.id))continue;
  const pixel=map.latLngToLayerPoint(entry.m.getLatLng());
  const group=map.getZoom()<16?groups.find(g=>g.pixel.distanceTo(pixel)<55):null;
  if(group)group.members.push(entry);else groups.push({pixel,members:[entry]});
 }
 for(const group of groups){
  const members=group.members;
  if(members.length===1){members[0].m.addTo(map);if(members[0].s.id===selected)members[0].m.openTooltip();continue;}
  const levels=members.map(e=>sizeLevel(reading(e.s))),level=levels.find(l=>l.key==='large')||levels.find(l=>l.key==='medium')||levels.find(l=>l.key==='small')||levels.find(l=>l.key==='flat')||levels[0];
  const lat=members.reduce((v,e)=>v+e.s.lat,0)/members.length,lon=members.reduce((v,e)=>v+e.s.lon,0)/members.length;
  const label=members.every(e=>e.s.region===members[0].s.region)?members[0].s.region:'周辺';
  const c=L.marker([lat,lon],{title:members.map(e=>e.s.name).join('・')+'を拡大',icon:L.divIcon({className:`coast-cluster level-${level.key}`,html:`<span>${esc(label)} <b>${members.length}</b></span>`,iconSize:[108,36],iconAnchor:[54,18]})}).addTo(map);
  c.on('click',()=>map.setView([lat,lon],Math.min(17,map.getZoom()+2)));c.bindTooltip(members.map(e=>esc(e.s.name)).join('<br>'),{className:'spot-tooltip'});clusters.push(c);
 }
}
function fitMap(region='all'){if(map){const points=matchingSpots().filter(s=>region==='all'||s.region===region);if(!points.length)return;map.fitBounds(points.map(s=>[s.lat,s.lon]),{paddingTopLeft:[55,110],paddingBottomRight:[55,65],maxZoom:14});groupMarkers();}}
function choose(id,focus=false){selected=id;render();if(map&&focus){const s=data.spots.find(s=>s.id===id);map.setView([s.lat,s.lon],16);}}
function filterArea(region){areaFilter=region;const points=visibleSpots();if(!points.some(s=>s.id===selected))selected=points[0].id;render();fitMap(region);}
function render(){const matches=matchingSpots();if(matches.length&&!matches.some(s=>s.id===selected))selected=matches[0].id;const current=dates[day],s=data.spots.find(s=>s.id===selected),r=reading(s),level=sizeLevel(r);$('selected-date').textContent=fmt(current+'T12:00:00+09:00',{month:'long',day:'numeric',weekday:'long'})+(day===0?' / 今日':' / 波予想');$('today-button').disabled=day===0;
$('days').innerHTML=dates.map((d,i)=>{const t=new Date(d+'T12:00:00+09:00'),v=reading(s,i);return `<button class="day ${i===day?'active':''}" data-day="${i}" aria-pressed="${i===day}" aria-label="${d}${i===0?' 今日':''}"><span>${i===0?'今日':i===1?'明日':fmt(t,{weekday:'short'})}</span><b>${fmt(t,{month:'numeric',day:'numeric'})}</b><small>${v.kind==='observed'?'BCM':v.kind==='forecast'?waveText(v).replace(' m',''):'未取得'}</small><i class="mini-line level-${sizeLevel(v).key}"></i></button>`}).join('');
$('source-label').textContent=r.kind==='observed'?'当日情報 · BCM':r.kind==='forecast'?'波高予想 · Surfline':'データ未取得';
$('data-retrieved-at').dateTime=data.retrievedAt;$('data-retrieved-at').textContent=`取得：${fmt(data.retrievedAt,{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})} JST`;
$('map-date').textContent=fmt(current+'T12:00:00+09:00',{month:'numeric',day:'numeric',weekday:'short'})+' · '+(day===0?'TODAY':'FORECAST');const kinds=new Set(data.spots.map(p=>reading(p).kind));$('legend-text').textContent=kinds.size>1?'数字：BCM点数 ／ Surfline予想上限（m）':kinds.has('observed')?'マーカーの数字はBCMの点数':'マーカーの数字は予想波高の上限（m）';$('list-source').textContent=day===0?'BCM優先 / 最新の取得情報':'Surfline / 日別予想';
for(const {m,s:sp} of markers){const v=reading(sp),value=v.kind==='observed'?(v.score??'—'):v.kind==='forecast'?v.max.toFixed(1):'—';m.setIcon(L.divIcon({className:`score-pin level-${sizeLevel(v).key} ${sp.id===selected?'selected':''}`,html:`<div class="pin ${v.kind==='forecast'?'forecast':''}">${value}</div><span class="pin-wind" title="${esc(windSummary(v))}">${mapWind(v)}</span>`,iconSize:[v.kind==='forecast'?45:36,36],iconAnchor:[18,18]}));m.setTooltipContent(`${esc(sp.name)}<br><span class="tooltip-wind">${esc(windSummary(v))}</span>`);m.setZIndexOffset(sp.id===selected?500:0);if(sp.id===selected)m.openTooltip();else m.closeTooltip();}
groupMarkers();
$('area-filters').innerHTML=['all',...new Set(data.spots.map(p=>p.region))].map(region=>`<button class="area-button ${region===areaFilter?'active':''}" data-area="${region}" aria-pressed="${region===areaFilter}">${region==='all'?'全エリア':region}</button>`).join('');
document.querySelector('.map-position').textContent=data.coverage;
$('spot-count').textContent=matches.length+(matches.length===1?' SPOT':' SPOTS');
$('fit-map').textContent=areaFilter!=='all'||levelFilter!=='all'||windFilter!=='all'?'該当ポイントを表示':'全ポイントを表示';$('fit-map').disabled=matches.length===0;
document.querySelector('.map-caption span:last-child').textContent=matches.length?'ポイントを選んで詳しく見る':'条件に合うポイントはありません';
const runAt=s.modelRunAt===null?null:(s.modelRunAt??data.modelRunAt);const source=r.kind==='observed'?'BCM':r.kind==='forecast'?'Surfline':'データ未取得',origin=r.kind==='observed'?s.bcmUrl:s.surflineUrl;
$('detail').dataset.level=level.key;$('detail').innerHTML=`<div class="detail-heading"><h2>${esc(s.name)}</h2><span class="tag">${source}</span></div>${s.forecastReference&&r.kind==='forecast'?`<p class="forecast-reference">波高${windInfo(r)?.source==='Surfline'?'・風':''}：${esc(s.forecastReference)}</p>`:''}<div class="size-badge level-${level.key}">${level.label}</div><div class="score-block"><div class="score-number">${r.score??'—'}<small>/100</small></div><p>${r.kind==='observed'?(r.score===null?'BCM 点数なし':'BCM 点数'):r.kind==='forecast'?'予想の点数なし':'データ未取得'}<small>${r.kind==='observed'?(r.score===null?'原典は採点なし':'現地観測の評価'):'BCM点数への換算はしません'}</small></p></div><div class="wave-panel">${waveGraphic(r,true)}<span>人と波の比較は目安イラスト</span></div><div class="conditions"><div><span>波のサイズ</span><b>${esc(waveText(r))}</b></div><div><span>風の向き</span><b class="wind-value">${esc(windInfo(r)?.relative??'未取得')}</b></div></div>${windPanel(r)}${windComparison(s)}<div class="feature"><h3>ポイントの特徴・メモ</h3><p>${esc(s.feature)}</p></div><div class="trend"><h3>7日間の波高予想 <span>Surfline / m</span></h3><div class="trend-bars">${dates.map((d,i)=>{const f=s.forecasts.find(v=>v.date===d);return `<div class="trend-bar ${day===i?'active':''}" title="${d} ${f?`${f.min}–${f.max}m`:'未取得'}"><i style="height:${f?Math.max(5,f.max/1.5*100):0}%"></i></div>`}).join('')}</div><div class="trend-labels">${dates.map(d=>`<span>${fmt(d+'T12:00:00+09:00',{day:'numeric'})}</span>`).join('')}</div></div><p class="detail-source">${r.kind==='observed'?`観測：${fmt(r.updatedAt,{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})} JST`:r.kind==='forecast'?(runAt?`モデル：${fmt(runAt,{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})} JST`:`予想確認：${fmt(s.forecastRetrievedAt??data.retrievedAt,{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})} JST`):'この日付の情報はまだ取得されていません。'}<br>表示日：${current} ／ ${source}</p><a class="source-link" href="${origin}" target="_blank" rel="noopener">${r.kind==='observed'?'BCMで最新情報を見る':'Surflineで予想を確認'}</a>`;
$('detail').scrollTop=0;
$('search-count').textContent=`${matches.length} / ${visibleSpots().length}ポイント`;$('search-empty').hidden=matches.length>0;
$('spot-grid').innerHTML=matches.map(sp=>{const v=reading(sp);return `<button class="spot-card level-${sizeLevel(v).key} ${sp.id===selected?'active':''}" data-spot="${sp.id}" aria-pressed="${sp.id===selected}"><span class="spot-region">${esc(sp.region)}</span><span class="spot-name">${esc(sp.name)}</span><span class="size-badge level-${sizeLevel(v).key}">${sizeLevel(v).short}</span><span class="spot-value">${v.kind==='observed'?(v.score??'—'):v.kind==='forecast'?v.max.toFixed(1):'—'}<small>${v.kind==='observed'?'点':v.kind==='forecast'?'m 上限':''}</small></span>${waveGraphic(v)}<span class="spot-size">${esc(waveText(v))}</span><span class="spot-wind">${esc(windSummary(v))}</span><span class="spot-time">${v.kind==='observed'?`BCM · ${fmt(v.updatedAt,{hour:'2-digit',minute:'2-digit'})}`:v.kind==='forecast'?(sp.forecastReference?'Surfline · '+esc(sp.forecastReference):'Surfline · 波高予想'):'データ未取得'}</span></button>`}).join('');
$('source-details').innerHTML=`<p><b>色分け：場所ではなく、表示日のサイズで判定</b><br>黄色（初心者向け）：予想上限0.6m以下／BCMヒザ・モモ以下<br>赤（中級）：予想上限0.6m超〜1.0m／BCMコシ・ハラ<br>黒（上級）：予想上限1.0m超／BCMムネ以上<br>灰：フラット<br>白：未取得（レベル判定なし）<br>セットを含む大きい側のサイズを使用。地図のグループ色はグループ内の最大区分。BCMの身体表現をメートルに換算せず、それぞれの目安で判定します。風・流れ・混雑・地形は判定に含まず、黄色も安全の保証ではありません。</p><p><b>風の表記</b><br>オフショア：陸から海へ<br>オンショア：海から陸へ<br>サイドオン：海から陸へ斜めに吹く風<br>方角は風が吹いてくる方角、矢印は吹いていく向きです。BCMの「微・弱・中・強」は原典の表記を使用し、m/sへの換算はしません。予報日の風はWindy（ECMWF）またはSurflineの各日09:00 JSTのモデル予想です。風予報元の切替は地図・検索・並び替えに反映します。当日のBCM観測は優先します。Windyの相対向きは海岸の代表方位（概算）との差から独自に推定し、正面±45度をオン、反対方向±45度をオフ、間をサイドとします。0.5m/s未満は無風。Windyの原典はkt単位の丸め表示を保存し、1kt＝1.852km/hで換算します。一日平均ではありません。未取得の場合、当日の風を流用しません。</p><p><b>取得方式：ブラウザで確認したデータのスナップショット</b><br>取得日時：${fmt(data.retrievedAt,{year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})} JST<br>BCM：各対象エリアのログイン後の当日情報、${data.spots.filter(p=>p.bcmUrl&&!p.bcmDataOnly&&!p.bcmUnavailable).length}ポイント。小田原・腰越はモデル配信で現地点数なし<br>Surfline：各ポイントの日別波高予想。現地観測のない地点は当日もSurflineを使用<br>定期取得：${data.automation?`毎日${data.automation.times.join('・')}（日本時間）に取得を試行`:'未設定'}</p><p>「再読み込み」はリポジトリに保存されたデータを読み直します。その場でBCM・Surflineから直接取得する機能ではありません。定期取得はBCMと自動更新対象地点のSurfline予想が対象です。BCMのログイン状態はこのサイトに引き継がれません。WindyのECMWF風予報も各ポイントの座標・モデル・日付・9時を原典画面で照合して保存します。未取得の予報元は、同じ日付のもう一方の取得済み予報で補い、詳細に使用元を表示します。</p>`;
}
async function load(){const res=await fetch(`data/surf.json?t=${Date.now()}`,{cache:'no-store'});if(!res.ok)throw Error('データ取得に失敗しました');const next=await res.json();if(next.schemaVersion!==1||!Array.isArray(next.spots)||!next.spots.length)throw Error('データ形式が正しくありません');data=next;for(const entry of markers)entry.s=data.spots.find(s=>s.id===entry.s.id)??entry.s;}
$('today-button').addEventListener('click',()=>{day=0;render()});$('days').addEventListener('click',e=>{const b=e.target.closest('[data-day]');if(b){day=Number(b.dataset.day);render()}});$('spot-grid').addEventListener('click',e=>{const b=e.target.closest('[data-spot]');if(b)choose(b.dataset.spot,true)});$('fit-map').addEventListener('click',()=>fitMap());$('area-filters').addEventListener('click',e=>{const b=e.target.closest('[data-area]');if(b)filterArea(b.dataset.area)});
for(const id of ['sources-button','footer-sources'])$(id).addEventListener('click',()=>$('sources-dialog').showModal());$('close-dialog').addEventListener('click',()=>$('sources-dialog').close());$('sources-dialog').addEventListener('click',e=>{if(e.target===$('sources-dialog')){const box=e.target.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)e.target.close();}});$('reload-data').addEventListener('click',async()=>{try{await load();render();$('reload-status').textContent='公開データを読み直しました。';}catch(e){$('reload-status').textContent=e.message;}});
load().then(()=>{initMap();render()}).catch(e=>{$('data-error').hidden=false;$('data-error').textContent=e.message+'。ページを再読み込みしてください。';});
let publishedRefreshInFlight=false;
async function refreshPublishedData(){
 if(!data||document.hidden||publishedRefreshInFlight)return;
 publishedRefreshInFlight=true;
 const previous=data.retrievedAt,dateChanged=refreshDates();
 try{await load();if(data.retrievedAt!==previous||dateChanged)render();}
 catch{if(dateChanged)render();}
 finally{publishedRefreshInFlight=false;}
}
// Refresh the published snapshot; this does not start a source acquisition.
setInterval(refreshPublishedData,60000);
window.addEventListener('focus',refreshPublishedData);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshPublishedData();});


const updateButton=$('start-update'),updateStatus=$('update-status');
let updatePoll,updateRequest;
const updateOrigin='http://127.0.0.1:8766';
function updateBusy(busy,label='情報取得中…'){updateButton.disabled=busy;updateButton.classList.toggle('is-updating',busy);updateButton.setAttribute('aria-busy',String(busy));updateButton.textContent=busy?label:'情報取得を開始';}
function showUpdate(message){updateStatus.hidden=false;updateStatus.textContent=message;}
function displayUpdate(result){
 clearTimeout(updatePoll);
 if(!['queued','running','complete','failed'].includes(result.status))throw Error('取得状態を確認できませんでした。');
 const busy=['queued','running'].includes(result.status);
 updateBusy(busy,result.status==='queued'?'取得開始を待機中…':'全ポイントを取得中…');showUpdate(result.message);
 if(busy)updatePoll=setTimeout(pollUpdate,3000);
 else if(result.status==='complete')load().then(render).catch(()=>showUpdate('公開データを読み込めませんでした。ページを再読み込みしてください。'));
}
async function updateFetch(route,options={}){const res=await fetch(updateOrigin+route,{...options,mode:'cors',credentials:'omit',targetAddressSpace:'loopback',cache:'no-store',signal:AbortSignal.timeout(30000)});const result=await res.json();if(!res.ok&&result.status!=='failed')throw Error('取得受付に接続できませんでした。');return result;}
async function pollUpdate(){try{displayUpdate(await updateFetch('/status'));}catch{updateBusy(false);showUpdate('取得受付との接続が切れました。取得受付を確認して再試行してください。');}}
updateButton.addEventListener('click',async()=>{
 updateBusy(true,'取得受付に接続中…');showUpdate('全ポイントの取得を開始しています。この画面で進行状況を表示します。');
 if(updateRequest)return;updateRequest=true;
 try{const current=await updateFetch('/status');displayUpdate(['queued','running'].includes(current.status)?current:await updateFetch('/start',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}));}
 catch{updateBusy(false);showUpdate('このMacの取得受付に接続できません。取得受付の起動と、このサイトへのローカル接続許可を確認して再試行してください。');}
 finally{updateRequest=false;}
});

$('level-filter').addEventListener('change',e=>{levelFilter=e.target.value;render();});
$('wind-filter').addEventListener('change',e=>{windFilter=e.target.value;render();});
$('spot-sort').addEventListener('change',e=>{spotSort=e.target.value;render();});
$('reset-search').addEventListener('click',()=>{levelFilter=windFilter='all';spotSort='default';$('level-filter').value=$('wind-filter').value='all';$('spot-sort').value='default';render();});

$('wind-source').addEventListener('change',e=>{windSource=e.target.value;render();});
