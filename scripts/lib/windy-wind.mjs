const directions='北 北北東 北東 東北東 東 東南東 南東 南南東 南 南南西 南西 西南西 西 西北西 北西 北北西'.split(' ');
export const windyUrl=p=>`https://www.windy.com/${p.lat.toFixed(5)}/${p.lon.toFixed(5)}`;
export function relativeWind(direction,seaward,speedMps){
 if(!Number.isFinite(direction)||direction<0||direction>=360||!Number.isFinite(seaward)||seaward<0||seaward>=360||!Number.isFinite(speedMps)||speedMps<0)throw Error('Invalid wind or coast bearing');
 if(speedMps<.5)return '無風';
 const angle=Math.abs((direction-seaward+540)%360-180);
 return angle<=45?'オンショア':angle>=135?'オフショア':'サイド';
}
export function normalizeWindyWind(w,p,retrievedAt){
 const time=new Date(w.forecastAt),retrieved=new Date(retrievedAt);
 if(w.source!=='Windy'||w.model!=='ECMWF'||!Number.isFinite(+time)||!Number.isFinite(+retrieved)||!Number.isFinite(w.speedKt)||w.speedKt<0||!Number.isFinite(w.gustKt)||w.gustKt<0)throw Error('Require verified Windy ECMWF values in knots');
 const jst=new Date(+time+32400000);if(jst.getUTCHours()!==9||jst.getUTCMinutes()||jst.getUTCSeconds())throw Error('Require 09:00 JST');
 const speedMps=Math.round(w.speedKt*1.852/3.6*10)/10,gustMps=Math.round(w.gustKt*1.852/3.6*10)/10;
 const relative=relativeWind(w.directionDegrees,p.coastFacingDegrees,w.speedKt*1.852/3.6);
 return {source:'Windy',model:'ECMWF',forecastAt:w.forecastAt,modelRunAt:null,retrievedAt,directionDegrees:w.directionDegrees,direction:directions[Math.round(w.directionDegrees/22.5)%16],speedKt:w.speedKt,gustKt:w.gustKt,speedMps,gustMps,strength:speedMps+' m/s',relative,relativeMethod:'coast-bearing-estimate',coastFacingDegrees:p.coastFacingDegrees};
}
