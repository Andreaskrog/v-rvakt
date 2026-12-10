import test from 'node:test';
import assert from 'node:assert/strict';
import type {Forecast,WeatherPoint} from '../lib/weather';
import {nightSummary,sourceNightSummary} from '../lib/night-summary';
const start=Date.parse('2026-12-09T17:00:00Z'),end=start+7200000;
function source(id:Forecast['id'],precip:number,phase:string){
 const points:WeatherPoint[]=[0,1].map(i=>({time:new Date(start+i*3600000).toISOString(),temp:i-1,wind:2+i,gust:4+i,precip,periodHours:1,humidity:null,direction:null,symbol:id==='smhi'?'rain':phase,periodSymbol:id==='smhi'?phase:undefined}));
 return {id,name:id,stale:false,updatedAt:null,retrievedAt:'',points};
}
test('ranges do not add totals, duplicate MET, or use stale numbers',()=>{
 const m=sourceNightSummary(source('met',1,'snow'),start,end);
 const s=sourceNightSummary(source('smhi',3,'snow'),start,end);
 const r=nightSummary([m,m,s],true);
 assert.deepEqual(r.ids,['met','smhi']);assert.deepEqual(r.snow,{min:2,max:6,count:2});assert.deepEqual(r.precip,{min:2,max:6,count:2});
 const old=s&&{...s,stale:true};assert.deepEqual(nightSummary([m,old],true).ids,['met']);assert.equal(nightSummary([old],false).stale,true);
});
test('missing hours and sludd never become zero snowfall',()=>{
 const f=source('smhi',1,'sleet');
 let r=nightSummary([sourceNightSummary(f,start,end)],false);assert.equal(r.snow,null);assert.equal(r.mixed,true);assert.equal(r.precip?.min,2);
 f.points.pop();r=nightSummary([sourceNightSummary(f,start,end)],false);assert.equal(r.snow,null);assert.equal(r.precip,null);assert.equal(r.temp,null);
});
test('do not compare gusts from one source with steady wind from another',()=>{
 const a=source('met',0,'cloudy'),b=source('smhi',0,'cloudy');b.points[0].gust=null;
 const r=nightSummary([sourceNightSummary(a,start,end),sourceNightSummary(b,start,end)],true);
 assert.equal(r.useGust,false);assert.deepEqual(r.wind,{min:3,max:3,count:2});
});
