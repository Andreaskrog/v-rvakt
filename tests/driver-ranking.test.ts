import assert from 'node:assert/strict';
import test from 'node:test';
import {applyCommand,emptyDispatch,type Driver,type Job,type Offer,type Point} from '../lib/dispatch';
import {driverRanking} from '../app/drift/driver-ranking';

const now=Date.parse('2026-12-09T14:57:00Z');
const here:Point={lat:59.66,lon:9.65};
const driver=(id:string, delta:number, patch:Partial<Driver>={}):Driver=>({
 id,name:id,email:id+'@example.com',vehicle:'Traktor',equipment:['plow','sand'],externalVehicleId:'',
 status:'available',position:{lat:here.lat+delta,lon:here.lon},positionAt:now,source:'manual',...patch
});
const job=(id='main', patch:Partial<Job>={}):Job=>({
 id,bookingId:null,address:'Testgata 12',postcode:'3611',service:'Brøyting og strøing',notes:'',position:here,
 priority:'normal',status:'queued',driverId:null,offerId:null,createdAt:now,updatedAt:now,...patch
});
const offer=(id:string,driverId:string,jobId:string,patch:Partial<Offer>={}):Offer=>({
 id,driverId,jobId,status:'pending',createdAt:now-5000,expiresAt:now+10000,distanceKm:1,...patch
});

test('driver ranking explains skipped candidates and uses actual dispatch engine order',()=>{
 const state=emptyDispatch(),j=job();
 state.jobs=[j,job('active',{driverId:'active',status:'accepted'})];
 state.drivers=[driver('second',.02),driver('near',.01),driver('off',0,{status:'offline'}),
  driver('active',.005),driver('reserved',.005),driver('wrong',.005,{equipment:['plow']}),
  driver('missing',.005,{position:null,positionAt:null}),driver('stale',.005,{positionAt:now-301000}),driver('far',1)];
 state.offers=[offer('reserved','reserved','other')];
 const {rows,candidates,manual}=driverRanking(state,j,now);
 assert.deepEqual(candidates.map(x=>x.driver.id),['near','second']);
 assert.deepEqual(manual.map(x=>x.driver.id),['near','second']);
 assert.equal(rows[0].driver.id,'near');
 const reasons=Object.fromEntries(rows.map(r=>[r.driver.id,r.reasons.join(' ')]));
 assert.match(reasons.off,/Av vakt/);
 assert.match(reasons.active,/Opptatt/);
 assert.match(reasons.reserved,/annet tilbud/);
 assert.match(reasons.wrong,/Strøer/);
 assert.match(reasons.missing,/Mangler posisjon/);
 assert.match(reasons.stale,/Posisjonen må oppdateres/);
 assert.match(reasons.far,/Utenfor valgt radius/);
 assert.throws(()=>applyCommand(state,{type:'assign',jobId:j.id,driverId:'wrong'},now));
 const manuallyOffered=applyCommand(state,{type:'assign',jobId:j.id,driverId:'second'},now);
 assert.equal(manuallyOffered.offers.at(-1)?.driverId,'second');
 assert.equal(manuallyOffered.jobs[0].status,'offered');
 assert.equal(manuallyOffered.settings.autoDispatch,false);
});

test('a previously declined driver is manual-only and never gets a silent retry',()=>{
 const state=emptyDispatch(),j=job();
 state.jobs=[j];
 state.drivers=[driver('previous',.001),driver('new',.01)];
 state.offers=[offer('historical','previous',j.id,{status:'declined'})];
 const ranking=driverRanking(state,j,now);
 assert.deepEqual(ranking.candidates.map(x=>x.driver.id),['new']);
 assert.deepEqual(ranking.manual.map(x=>x.driver.id),['previous','new']);
 assert.deepEqual(ranking.rows.find(r=>r.driver.id==='previous')?.previous,'Takket nei tidligere');
 assert.equal(applyCommand(state,{type:'dispatch',jobId:j.id},now).offers.at(-1)?.driverId,'new');
});
