import test from 'node:test';
import assert from 'node:assert/strict';
import {nearestRoadSurface,refreezeSource} from '../lib/refreeze';
import {ROAD_STATIONS,type StationReading} from '../lib/road-weather';
import type {Forecast,WeatherPoint} from '../lib/weather';

const h=3_600_000,start=Date.parse('2026-12-09T00:00:00Z'),now=start+30*60_000;
const pick=(i:number,patch:Partial<WeatherPoint>={}):WeatherPoint=>({
 time:new Date(start+i*h).toISOString(),temp:2,wind:null,gust:null,humidity:null,precip:0,periodHours:1,symbol:'clearsky_night',direction:null,...patch,
});
const full=(patch:Record<number,Partial<WeatherPoint>>,id:Forecast['id']='met'):Forecast=>({
 id,name:id,updatedAt:new Date(start).toISOString(),retrievedAt:new Date(start).toISOString(),stale:false,
 points:Array.from({length:13},(_,i)=>pick(i,patch[i])),
});
test('recent rain above zero followed by freezing predicts a screening signal',()=>{
 const f=full({0:{precip:.8,symbol:'rain'},1:{temp:0},2:{temp:-1}});
 assert.deepEqual(refreezeSource(f,'met',now),{id:'met',quality:'available',hit:{at:start+h,temp:0,wetAt:start,wetType:'regn'}});
});
test('snow, dry frost, already-freezing rain and widely separated events do not count',()=>{
 for(const patch of [{0:{precip:1,symbol:'snow'},1:{temp:-2}},{1:{temp:-2}},{0:{temp:-1,precip:1,symbol:'rain'},1:{temp:-2}},{0:{precip:1,symbol:'rain'},7:{temp:-1}}])
   assert.equal(refreezeSource(full(patch),'met',now).hit,null);
});
test('SMHI uses aligned hourly phase and never substitutes old, coarse or missing data',()=>{
 const smhi=full({0:{precip:.7,symbol:'sun',periodSymbol:'sleet'},2:{temp:-1}},'smhi');
 assert.equal(refreezeSource(smhi,'smhi',now).hit?.wetType,'sludd');
 assert.equal(refreezeSource({...smhi,stale:true},'smhi',now).quality,'missing');
 assert.equal(refreezeSource({...smhi,points:smhi.points.filter((p,i)=>i!==1)},'smhi',now).hit,null);
 assert.equal(refreezeSource(full({0:{periodHours:6,precip:1,symbol:'rain'},1:{temp:0}}),'met',now).quality,'partial');
});
test('closest recent road measurement is independent from the air forecast',()=>{
 const at=(n:number)=>new Date(now+n*60_000).toISOString();
 const nearest=ROAD_STATIONS[1],far=ROAD_STATIONS[0],place={lat:nearest.lat,lon:nearest.lon};
 const rows:StationReading[]=[
   {...nearest,observation:{measuredAt:at(-35),airTemperature:2,roadTemperature:-1}},
   {...far,observation:{measuredAt:at(-3),airTemperature:2,roadTemperature:0}},
 ];
 assert.equal(nearestRoadSurface(rows,place,now)?.observation.roadTemperature,0);
 assert.equal(nearestRoadSurface(rows.slice(0,1),place,now)?.old,true);
 assert.equal(nearestRoadSurface(rows,{lat:60.5,lon:11},now),null);
 assert.equal(nearestRoadSurface([{...nearest,observation:{measuredAt:at(5),airTemperature:0,roadTemperature:0}}],place,now),null);
});
