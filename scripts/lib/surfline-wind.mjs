const key=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const directions=['北','北北東','北東','東北東','東','東南東','南東','南南東','南','南南西','南西','西南西','西','西北西','北西','北北西'];
export function normalizeForecastWind(w,date,retrievedAt){
 const at=new Date(w?.forecastAt),run=new Date(w?.modelRunAt),retrieved=new Date(retrievedAt);
 if(w?.source!=='Surfline'||!Number.isFinite(+at)||key(at)!==date||!Number.isFinite(+run)||+run>+retrieved+60000)throw Error('Require sourced wind time and model run for the forecast date');
 if(!Number.isFinite(w.speedKph)||w.speedKph<0||!Number.isFinite(w.directionDegrees)||w.directionDegrees<0||w.directionDegrees>=360||!Number.isFinite(w.gustKph)||w.gustKph<0)throw Error('Invalid forecast wind speed, gust or direction');
 if(!['オンショア','オフショア','サイド','サイドオン','サイドオフ','無風'].includes(w.relative))throw Error('Invalid forecast wind relative direction');
 const jst=new Date(+at+9*3600000);if(jst.getUTCHours()!==12||jst.getUTCMinutes()!==0||jst.getUTCSeconds()!==0)throw Error('Daily wind must be the verified 12:00 JST forecast');
 const speedMps=Math.round(w.speedKph/3.6*10)/10,gustMps=Math.round(w.gustKph/3.6*10)/10;
 return {source:'Surfline',forecastAt:w.forecastAt,relative:w.relative,direction:directions[Math.round(w.directionDegrees/22.5)%16],directionDegrees:w.directionDegrees,speedKph:w.speedKph,speedMps,gustKph:w.gustKph,gustMps,strength:speedMps+' m/s',modelRunAt:w.modelRunAt,retrievedAt};
}
