import test from "node:test";
import assert from "node:assert/strict";
import { normalizeMet, normalizeSmhi, normalizeNowcast, numberOrNull, totalPrecip, osloDay } from "../lib/weather";
import { bookingSchema } from "../lib/booking";

test("SMHI precipitation ending at a time aligns with MET precipitation starting at that time",()=>{
  const raw={createdTime:"2026-11-07T12:00:00Z",timeSeries:[{time:"2026-11-07T13:00:00Z",intervalParametersStartTime:"2026-11-07T12:00:00Z",data:{air_temperature:-1,precipitation_amount_mean:2,symbol_code:25}},{time:"2026-11-07T14:00:00Z",intervalParametersStartTime:"2026-11-07T13:00:00Z",data:{air_temperature:-2,precipitation_amount_mean:7,symbol_code:25}}]};
  const f=normalizeSmhi(raw,"2026-11-07T12:30:00Z");
  assert.equal(f.points[0].precip,7);assert.equal(f.points[0].periodHours,1);assert.equal(f.points[1].precip,null);
});
test("missing measurements remain missing instead of being reported as zero",()=>{
  assert.equal(numberOrNull(9999),null);assert.equal(numberOrNull(undefined),null);assert.equal(numberOrNull(NaN),null);assert.equal(numberOrNull(0),0);
  const m=normalizeMet({properties:{meta:{updated_at:"2026-11-07T13:00:00Z"},timeseries:[{time:"2026-11-07T13:00:00Z",data:{instant:{details:{air_temperature:0}}}}]}},"2026-11-07T13:00:00Z");
  assert.equal(m.points[0].precip,null);assert.equal(m.points[0].wind,null);
});
test("precipitation totals reject incomplete and overlapping time coverage",()=>{
  const base={temp:0,wind:0,gust:null,humidity:80,direction:null,symbol:"snow",periodHours:1,precip:1};
  const start=Date.parse("2026-11-07T00:00:00Z");
  const points=Array.from({length:24},(_,i)=>({...base,time:new Date(start+i*3600000).toISOString()}));
  assert.deepEqual(totalPrecip(points,start,24),{total:24,complete:true,covered:24});
  assert.equal(totalPrecip(points.slice(1),start,24).complete,false);
  assert.equal(totalPrecip([points[0],...points],start,24).total,24);
});
test("Nowcast radar coverage survives normalization and has no invented rain",()=>{
  const f=normalizeNowcast({properties:{meta:{updated_at:"2026-11-07T13:00:00Z",radar_coverage:"no coverage"},timeseries:[{time:"2026-11-07T13:00:00Z",data:{instant:{details:{air_temperature:-1}}}}]}},"2026-11-07T13:00:00Z");
  assert.equal(f.coverage,"no coverage");assert.equal(f.points[0].rate,null);
});
const booking={id:"7d279b30-9601-4ca2-af17-42b4bc3ce816",name:"Test Person",phone:"999 88 777",email:"test@example.com",address:"Testveien 1",postcode:"3611",place:"kongsberg",service:"Brøyting",property:"Privat bolig",size:"Under 100 m²",timing:"Så snart som mulig",date:"",notes:"",consent:true};
test("bookings require valid contact details, a known area and consent",()=>{
  assert.equal(bookingSchema.parse(booking).phone,"99988777");
  for(const override of [{phone:"123"},{email:"bad"},{postcode:"abc"},{place:"oslo"},{consent:false},{timing:"Ønsket dato",date:"2020-01-01"}])assert.equal(bookingSchema.safeParse({...booking,...override}).success,false);
});
test("Norwegian calendar day is used after UTC midnight offset",()=>{
  assert.equal(osloDay("2026-11-07T23:30:00Z"),"2026-11-08");
});

import {applyCommand,demoDispatch,eligibleDrivers,emptyDispatch,distanceKm} from '../lib/dispatch';
import {importPositions,verifySignature} from '../lib/autoreg';
import {commandSchema,positionsSchema} from '../lib/dispatch-validation';
const clock=1780000000000;
test('nearest eligible driver receives offer; decline advances and expiry advances again',()=>{
 let s=demoDispatch(clock);s=applyCommand(s,{type:'dispatch',jobId:'demo-job-1'},clock);assert.equal(s.offers[0].driverId,'demo-ola');
 s=applyCommand(s,{type:'respond',offerId:s.offers[0].id,response:'decline'},clock+1000);assert.equal(s.offers[1].driverId,'demo-mari');
 s.drivers.forEach(d=>d.positionAt=clock+182000);s=applyCommand(s,{type:'tick'},clock+182000);assert.equal(s.offers[1].status,'expired');assert.equal(s.offers[2].driverId,'demo-sara');
});
test('busy, old, future and wrong equipment positions are excluded',()=>{const s=demoDispatch(clock);s.jobs[0].service='Brøyting og strøing';s.drivers[0].positionAt=clock-301000;assert.deepEqual(eligibleDrivers(s,s.jobs[0],clock).map(x=>x.driver.id),['demo-sara']);s.drivers[3].positionAt=clock+61000;assert.equal(eligibleDrivers(s,s.jobs[0],clock).length,0);assert.ok(distanceKm({lat:59.66,lon:9.65},{lat:59.67,lon:9.65})>1);});
test('pending offers reserve drivers; accepted jobs cannot be double booked',()=>{let s=demoDispatch(clock);s=applyCommand(s,{type:'tick'},clock);const first=s.offers[0];s=applyCommand(s,{type:'add_job',job:{...s.jobs[0],id:'second',bookingId:null}},clock);assert.notEqual(s.offers[1].driverId,first.driverId);s=applyCommand(s,{type:'respond',offerId:first.id,response:'accept'},clock+1);assert.equal(s.drivers[0].status,'busy');assert.throws(()=>applyCommand(s,{type:'driver_status',driverId:first.driverId,status:'available'},clock+2));s=applyCommand(s,{type:'respond',offerId:first.id,response:'accept'},clock+3);assert.equal(s.jobs.find(j=>j.id==='demo-job-1')?.status,'accepted');s=applyCommand(s,{type:'job_status',jobId:'demo-job-1',status:'completed'},clock+4);assert.equal(s.drivers[0].status,'available');});
test('late acceptance is rejected, cancellation revokes offer, and no candidates requires follow-up',()=>{let s=applyCommand(demoDispatch(clock),{type:'tick'},clock);assert.throws(()=>applyCommand(s,{type:'respond',offerId:s.offers[0].id,response:'accept'},clock+180001));s=applyCommand(s,{type:'job_status',jobId:'demo-job-1',status:'cancelled'},clock+1);assert.equal(s.offers[0].status,'revoked');assert.throws(()=>applyCommand(s,{type:'respond',offerId:s.offers[0].id,response:'accept'},clock+2));const stale=demoDispatch(clock);const no=applyCommand(stale,{type:'tick'},clock+301000);assert.equal(no.jobs[0].status,'manual');});
test('position import only updates mapped vehicles, ignores out of order, never marks driver available',()=>{const s=demoDispatch(clock);s.drivers[2].externalVehicleId='V42';const p={externalVehicleId:'V42',lat:59.66,lon:9.65,recordedAt:clock+1000};let r=importPositions(s,[p,{...p,externalVehicleId:'unknown'}],clock+2000);assert.equal(r.updated,1);assert.equal(r.state.drivers[2].status,'busy');assert.equal(r.state.drivers[2].source,'autoreg');r=importPositions(r.state,[p,{...p,recordedAt:clock+100000}],clock+2000);assert.equal(r.updated,0);});
test('bridge HMAC rejects tampering and old timestamps',async()=>{const body=JSON.stringify({positions:[]}),timestamp=String(clock),secret='test-secret-not-a-real-credential';const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);const bytes=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(timestamp+'.'+body));const sig='sha256='+Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');assert.equal(await verifySignature(secret,timestamp,body,sig,clock),true);assert.equal(await verifySignature(secret,timestamp,body+' ',sig,clock),false);assert.equal(await verifySignature(secret,timestamp,body,sig,clock+301000),false);});
test('validation rejects invalid coordinates, injected vendor source and unsafe settings',()=>{const s=demoDispatch(clock);assert.equal(commandSchema.safeParse({type:'add_driver',driver:s.drivers[0]}).success,false);assert.equal(commandSchema.safeParse({type:'driver_position',driverId:'x',position:{lat:0,lon:0}}).success,false);assert.equal(commandSchema.safeParse({type:'settings',settings:{...emptyDispatch().settings,offerSeconds:0}}).success,false);assert.equal(positionsSchema.safeParse({positions:[{externalVehicleId:'x',lat:59.6,lon:9.6,recordedAt:clock}]}).success,true);});

import {estimatedSnowCm,totalSnow} from '../lib/snow';
test('snow estimates distinguish snow, rain, sleet and absent data',()=>{const p={time:'2026-11-11T12:00:00Z',temp:-2,wind:1,gust:1,humidity:80,direction:0,precip:2,periodHours:1,symbol:'snow'};assert.equal(estimatedSnowCm(p),2);assert.equal(estimatedSnowCm({...p,symbol:'rain'}),0);assert.equal(estimatedSnowCm({...p,symbol:'sleet'}),null);assert.equal(estimatedSnowCm({...p,precip:null}),null);assert.equal(estimatedSnowCm({...p,precip:0,symbol:'cloudy'}),0);assert.equal(estimatedSnowCm({...p,symbol:'unknown'}),null);assert.equal(estimatedSnowCm({...p,precip:-1}),null);});
test('snow totals need full interval coverage, never scale partial intervals or count duplicates',()=>{const start=Date.parse('2026-11-11T12:00:00Z');const points=Array.from({length:48},(_,i)=>({time:new Date(start+i*3600000).toISOString(),temp:-2,wind:1,gust:1,humidity:80,direction:0,precip:1,periodHours:1,symbol:'snow'}));assert.equal(totalSnow(points,start,6).cm,6);assert.equal(totalSnow(points,start,24).cm,24);assert.equal(totalSnow(points,start,48).cm,48);assert.equal(totalSnow([points[0],...points],start,6).cm,6);assert.equal(totalSnow(points.filter((_,i)=>i!==3),start,6).cm,null);assert.equal(totalSnow([{...points[0],periodHours:6,precip:6}],start,6).cm,6);assert.equal(totalSnow([{...points[0],periodHours:6,precip:6}],start,3).cm,null);const mixed=[...points];mixed[2]={...mixed[2],symbol:'sleet'};assert.equal(totalSnow(mixed,start,6).mixed,true);assert.equal(totalSnow(mixed,start,6).cm,null);});

import {nightWindow,extrema} from '../lib/outlook';
test('night outlook uses Oslo midnight and upcoming evening',()=>{
 const w=nightWindow(Date.parse('2026-12-08T15:30:00Z'));
 assert.equal(new Date(w.start).toISOString(),'2026-12-08T17:00:00.000Z');
 assert.equal(new Date(w.end).toISOString(),'2026-12-09T05:00:00.000Z');
 const evening=nightWindow(Date.parse('2026-12-08T21:20:00Z'));
 assert.equal(new Date(evening.start).toISOString(),'2026-12-08T22:00:00.000Z');
 const morning=nightWindow(Date.parse('2026-12-09T01:10:00Z'));
 assert.equal(morning.label,'Resten av natten');
 assert.equal(new Date(morning.end).toISOString(),'2026-12-09T05:00:00.000Z');
});
test('night outlook follows the actual duration across DST changes',()=>{
 const spring=nightWindow(Date.parse('2027-03-27T12:00:00Z'));
 assert.equal((spring.end-spring.start)/3600000,11);
 const autumn=nightWindow(Date.parse('2027-10-30T12:00:00Z'));
 assert.equal((autumn.end-autumn.start)/3600000,13);
 assert.equal(extrema([],'gust'),null);
});

import {fieldPlowBand,plowOutlook,PLOW_HOUR,PLOW_HOURS} from "../lib/plow-outlook";
import type {Forecast} from "../lib/weather";
import type {GroundSnapshot} from "../lib/snow-ground";
const plowNow=Date.parse("2026-12-09T14:20:00Z");
const plowStart=Date.parse("2026-12-09T15:00:00Z");
function plowForecast(id:Forecast["id"],mm:number,symbol="snow",temp=-3):Forecast {
 return {id,name:id,updatedAt:null,retrievedAt:new Date(plowNow).toISOString(),stale:false,
  points:Array.from({length:PLOW_HOURS},(_,i)=>({time:new Date(plowStart+i*PLOW_HOUR).toISOString(),periodHours:1,precip:mm,temp,wind:null,gust:null,humidity:null,direction:null,symbol,periodSymbol:symbol}))};
}
function plowGround(cm:number,fieldPlowBand:GroundSnapshot["fieldPlowBand"],fieldRecent=true):GroundSnapshot {
 return {newSnow:null,depth:{day:"2026-12-09",cm:35,altitudeM:null},unavailable:false,fieldDepth:{cm},fieldRecent,fieldPlowBand};
}
test("brøytegrensene bruker målt dybde før avrunding og utløper etter to timer",()=>{
 assert.equal(fieldPlowBand(79,plowNow,plowNow),'under');
 assert.equal(fieldPlowBand(80,plowNow,plowNow),'near');
 assert.equal(fieldPlowBand(99,plowNow,plowNow),'near');
 assert.equal(fieldPlowBand(100,plowNow-2*PLOW_HOUR,plowNow),'upper');
 assert.equal(fieldPlowBand(100,plowNow-2*PLOW_HOUR-1,plowNow),null);
 assert.equal(fieldPlowBand(100,plowNow+1,plowNow),null);
 assert.equal(plowOutlook([],plowNow,plowGround(8,"under")).signal,"insufficient");
 assert.equal(plowOutlook([],plowNow,plowGround(8,"near")).signal,"measured-near");
 assert.equal(plowOutlook([],plowNow,plowGround(10,"upper")).signal,"measured-upper");
 assert.equal(plowOutlook([],plowNow,plowGround(20,null,false)).signal,"insufficient");
});
test("varslene sammenlignes uten å summeres eller legges oppå målt snø",()=>{
 let p=plowOutlook([plowForecast("met",.5),plowForecast("smhi",.25)],plowNow,plowGround(7,"under"));
 assert.deepEqual(p.range,{min:3,max:6,count:2});
 assert.equal(p.signal,"monitor");
 assert.equal(p.window,null);
 p=plowOutlook([plowForecast("met",2),plowForecast("smhi",1)],plowNow,null);
 assert.equal(p.signal,"prepare");
 assert.deepEqual(p.window,{start:plowStart+3*PLOW_HOUR,end:plowStart+8*PLOW_HOUR});
 p=plowOutlook([plowForecast("met",2),plowForecast("smhi",.5)],plowNow,null);
 assert.equal(p.sources.filter(s=>s.crossing!==null).length,1);
});
test("sludd, regn, hull, gammel prognose og grov dekning fremstilles ikke som sikker snø",()=>{
 const mixed=plowForecast("met",2,"sleet",0),wet=plowForecast("smhi",2,"rain",.5);
 const p=plowOutlook([mixed,wet],plowNow,null);
 assert.deepEqual(p.range,{min:0,max:0,count:1});
 assert.equal(p.mixed,true);
 assert.equal(p.wet,true);
 assert.equal(p.nearFreeze,true);
 assert.equal(p.signal,"insufficient");
 const missing=plowForecast("met",20);
 missing.points.shift();
 assert.equal(plowOutlook([missing],plowNow,null).window,null);
 assert.equal(plowOutlook([{...missing,stale:true}],plowNow,null).sources.length,0);
 const coarse=plowForecast("smhi",20);
 coarse.points.forEach(p=>{p.periodHours=3});
 assert.equal(plowOutlook([coarse],plowNow,null).range,null);
 const duplicates=plowForecast("met",20);
 duplicates.points.push(duplicates.points[0]);
 assert.equal(plowOutlook([duplicates],plowNow,null).window,null);
});

import "./driver-ranking.test";
