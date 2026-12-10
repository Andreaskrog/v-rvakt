import test from 'node:test';
import assert from 'node:assert/strict';
import {nightSnowTiming} from '../lib/night-snow-timing';
import {normalizeSmhi,type Forecast,type WeatherPoint} from '../lib/weather';

const start=Date.parse('2026-12-09T00:00:00Z'),h=3600000,end=start+4*h;
function forecast(id:Forecast['id'],data:[string, number|null][],stale=false):Forecast{
 return {id,name:id,updatedAt:'2026-12-08T18:00:00Z',retrievedAt:'2026-12-08T18:01:00Z',stale,points:data.map(([symbol,precip],i):WeatherPoint=>({
  time:new Date(start+h*i).toISOString(),temp:-2,wind:null,gust:null,humidity:null,precip,periodHours:1,symbol,periodSymbol:symbol,direction:null,
 }))};
}
const dry:[string,number|null]=['cloudy',0],rain:[string,number|null]=['rain',5],snow:[string,number|null]=['snow',.5],peak:[string,number|null]=['snow',2],sleet:[string,number|null]=['sleet',3];

test('night snow card uses only snow hours even when rain is heavier; same timing within one hour',()=>{
 const result=nightSnowTiming(forecast('met',[rain,snow,peak,dry]),forecast('smhi',[rain,dry,snow,peak]),start,end);
 assert.equal(result.met.snowStart?.start,start+h);
 assert.equal(result.met.snowPeak?.start,start+2*h);
 assert.equal(result.met.snowPeak?.end,start+3*h);
 assert.equal(result.agreement,'similar');
});
test('disagreement captures snow versus rain or distant peaks; pure sleet is not snow',()=>{
 const m=forecast('met',[snow,peak,dry,dry]);
 assert.equal(nightSnowTiming(m,forecast('smhi',[rain,dry,dry,dry]),start,end).agreement,'different');
 assert.equal(nightSnowTiming(m,forecast('smhi',[dry,dry,snow,peak]),start,end).agreement,'different');
 const mixed=nightSnowTiming(forecast('met',[sleet,rain,sleet,dry]),forecast('smhi',[sleet,dry,dry,dry]),start,end);
 assert.equal(mixed.met.snowPeak,null);assert.equal(mixed.agreement,'sleet');
 assert.equal(nightSnowTiming(forecast('met',[rain,dry,dry,dry]),forecast('smhi',[dry,dry,rain,dry]),start,end).agreement,'no-snow');
});
test('stale, absent, partial or coarse data cannot establish agreement or negative snowfall',()=>{
 const s=forecast('smhi',[snow,peak,dry,dry]);
 assert.equal(nightSnowTiming(undefined,s,start,end).primary?.id,'smhi');
 assert.equal(nightSnowTiming(undefined,s,start,end).agreement,'insufficient');
 assert.equal(nightSnowTiming(forecast('met',[dry,dry,dry,dry],true),s,start,end).met.coverage,'stale');
 const coarse=forecast('met',[dry,snow,peak,dry]);coarse.points[2].periodHours=6;
 assert.equal(nightSnowTiming(coarse,undefined,start,end).primary,null);
 const unknown=forecast('met',[dry,['unknown',1],peak,dry]);
 assert.equal(nightSnowTiming(unknown,s,start,end).met.coverage,'incomplete');
 const absent=forecast('met',[dry,['snow',null],peak,dry]);
 assert.equal(nightSnowTiming(absent,s,start,end).met.coverage,'incomplete');
});
test('uses SMHI symbol from the same row as the aligned precipitation accumulation',()=>{
 const series=[{time:new Date(start).toISOString(),data:{symbol_code:8}},
  {time:new Date(start+h).toISOString(),intervalParametersStartTime:new Date(start).toISOString(),data:{symbol_code:26,precipitation_amount_mean:2}},
  {time:new Date(start+2*h).toISOString(),intervalParametersStartTime:new Date(start+h).toISOString(),data:{symbol_code:8,precipitation_amount_mean:5}}];
 const f=normalizeSmhi({createdTime:'2026-12-08T18:00:00Z',timeSeries:series},'2026-12-08T18:01:00Z');
 assert.equal(f.points[0].symbol,'rain');
 assert.equal(f.points[0].periodSymbol,'snow');
 const result=nightSnowTiming(undefined,f,start,start+2*h);
 assert.equal(result.smhi.snowStart?.start,start);
 assert.equal(result.smhi.snowPeak?.precip,2);
});
