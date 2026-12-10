import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync,type SQLInputValue} from "node:sqlite";
import {readFileSync,readdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {emptyDispatch,type Job} from "../lib/dispatch";
import {customerArrivalEstimates,customerEtaMessage,customerSmsConfig,norwegianSmsPhone,submitCustomerEtaSms} from "../lib/driver-eta";

const db=new DatabaseSync(":memory:");
for(const file of readdirSync("drizzle").filter(f=>f.endsWith(".sql")).sort())db.exec(readFileSync("drizzle/"+file,"utf8"));
class Statement {
 params:SQLInputValue[]=[];
 constructor(public sql:string){}
 bind(...params:SQLInputValue[]){this.params=params;return this;}
 async first(){return db.prepare(this.sql).get(...this.params)??null;}
 async all(){return{results:db.prepare(this.sql).all(...this.params)};}
 async run(){const r=db.prepare(this.sql).run(...this.params);return{meta:{changes:r.changes}};}
}
const DB={prepare:(q:string)=>new Statement(q)} as unknown as D1Database;
const provider={CUSTOMER_SMS_ENABLED:"true",TWILIO_ACCOUNT_SID:"AC"+"a".repeat(32),TWILIO_API_KEY_SID:"SK"+"b".repeat(32),
 TWILIO_API_KEY_SECRET:"fictive-test-value-not-secret",TWILIO_MESSAGING_SERVICE_SID:"MG"+"c".repeat(32)};
const env:{DB:D1Database}&Partial<typeof provider>={DB};
Object.assign(globalThis,{__etaTestEnv:env});
const {GET,POST}=await import("../app/api/driver-eta/route");
const state=emptyDispatch();
const token="a".repeat(64),token2="b".repeat(64);
const digest=(s:string)=>createHash("sha256").update(s).digest("hex");
function driver(id:string,t:string){
 state.drivers.push({id,name:"Test",email:id+"@example.test",vehicle:"",externalVehicleId:"",equipment:[],status:"busy",position:null,positionAt:null,source:"manual"});
 db.prepare("INSERT INTO driver_accounts(driver_id,username,status,generation,updated_at) VALUES (?,?,'active','g1',0)").run(id,id+"@example.test");
 db.prepare("INSERT INTO driver_sessions(digest,driver_id,generation,expires) VALUES (?,?,'g1',?)").run(digest(t),id,Date.now()+600_000);
}
driver("driver-a",token);driver("driver-b",token2);
function makeJob(id:string,driverId:string,phone="40123456"){
 const j:Job={id,bookingId:"booking-"+id,driverId,address:"ADRESSE SKAL IKKE SENDES 17",postcode:"3611",service:"Brøyting",notes:"PRIVATE NOTATER",
  position:{lat:59.6,lon:9.7},priority:"normal",status:"en_route",offerId:null,createdAt:0,updatedAt:0};
 db.prepare("INSERT INTO bookings(id,user_id,name,phone,email,address,postcode,place,service,property,size,timing,date,notes,status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'registered',0)")
   .run(j.bookingId,"customer-1","Testkunde",phone,"",j.address,"3611","kongsberg","Brøyting","","","","","");
 state.jobs.push(j);return j;
}
const publishState=()=>db.prepare("INSERT INTO dispatch_workspace(id,version,state,updated_at) VALUES ('main',1,?,0) ON CONFLICT(id) DO UPDATE SET state=excluded.state,version=dispatch_workspace.version+1").run(JSON.stringify(state));
function get(id:string,t=token){
 return GET(new Request("https://example.test/api/driver-eta?jobId="+id,{headers:{cookie:"__Host-vaervakt_sjafor="+t}}));
}
function post(jobId:string,sendSms:boolean,minutes=20,t=token,origin="https://example.test"){
 return POST(new Request("https://example.test/api/driver-eta",{method:"POST",body:JSON.stringify({jobId,minutes,sendSms}),
  headers:{origin,"content-type":"application/json",cookie:"__Host-vaervakt_sjafor="+t}}));
}

test("customer page ETA works without provider, excludes other drivers and stale/arrived/cancelled jobs",async()=>{
 const own=makeJob("own","driver-a"),other=makeJob("other","driver-b");publishState();
 assert.equal((await get(own.id,"")).status,401);
 assert.deepEqual(await (await get(own.id,token2)).json(),{available:false});
 assert.equal((await post(own.id,false,20,token2)).status,404);
 assert.equal((await post(other.id,false,20)).status,404);
 assert.equal((await post(own.id,false,20,token,"https://foreign.test")).status,403);
 assert.equal((await post(own.id,false,0)).status,400);
 assert.equal((await post(own.id,true)).status,409);
 const response=await post(own.id,false);
 assert.equal(response.status,200);assert.match(response.headers.get("cache-control")??"",/private.*no-store/);
 const raw=await response.text();assert.doesNotMatch(raw,/40123456|ADRESSE|PRIVATE/);
 const projected=JSON.parse(raw);assert.equal(projected.smsAvailable,false);assert.equal(projected.smsState,"none");
 assert.deepEqual(await customerArrivalEstimates(DB,state.jobs,[own.bookingId!]),{[own.bookingId!]:projected.etaAt});
 assert.deepEqual(await customerArrivalEstimates(DB,[{...own,driverId:"changed"}],[own.bookingId!]),{});
 assert.deepEqual(await customerArrivalEstimates(DB,state.jobs,[own.bookingId!],projected.etaAt+1),{});
 own.arrivedAt=Date.now();publishState();
 assert.equal((await post(own.id,false)).status,404);
 assert.deepEqual(await customerArrivalEstimates(DB,state.jobs,[own.bookingId!]),{});
 own.arrivedAt=undefined;publishState();
 db.prepare("UPDATE bookings SET status='cancelled' WHERE id=?").run(own.bookingId);
 assert.equal((await post(own.id,false)).status,404);
 assert.deepEqual(await customerArrivalEstimates(DB,state.jobs,[own.bookingId!]),{});
});

test("explicit SMS is authenticated, only once under concurrency, with masked view and no automatic retry",async()=>{
 const target=makeJob("sms","driver-a","+47 40123456"),ambiguous=makeJob("ambiguous","driver-a","90123456"),landline=makeJob("land","driver-a","32123456");publishState();
 Object.assign(env,provider);
 const fetchBefore=globalThis.fetch,calls:{url:string;init?:RequestInit}[]=[];
 globalThis.fetch=async(url,init)=>{
  calls.push({url:String(url),init});
  const to=new URLSearchParams(String(init?.body)).get("To");
  if(to==="+4790123456")throw new Error("network timeout");
  return Response.json({sid:"SM"+"d".repeat(32),status:"accepted"},{status:201});
 };
 try{
  assert.equal((await post(landline.id,true)).status,409);
  const both=await Promise.all([post(target.id,true,15),post(target.id,true,15)]);
  assert.deepEqual(both.map(r=>r.status).sort(),[200,409]);assert.equal(calls.length,1);
  const sent=await both.find(r=>r.ok)!.json() as {smsState:string;smsEtaAt:number;etaAt:number};
  assert.equal(sent.smsState,"submitted");assert.equal(sent.smsEtaAt,sent.etaAt);
  const params=new URLSearchParams(String(calls[0].init?.body));
  assert.equal(params.get("To"),"+4740123456");
  assert.equal(params.get("Body"),customerEtaMessage(sent.etaAt));
  assert.match(calls[0].url,/^https:\/\/api\.twilio\.com\//);
  assert.doesNotMatch(params.get("Body")??"",/ADRESSE|PRIVATE|40123456/);
  assert.equal((await post(target.id,false,45)).status,200);
  const rec=await (await get(target.id)).json() as {etaAt:number;smsEtaAt:number;smsState:string};
  assert.equal(rec.smsState,"submitted");assert.ok(rec.etaAt>rec.smsEtaAt);
  assert.equal((await post(target.id,true,15)).status,409);
  const timedOut=await (await post(ambiguous.id,true,15)).json() as {smsState:string};
  assert.equal(timedOut.smsState,"uncertain");
  assert.equal((await post(ambiguous.id,true,15)).status,409);
  assert.equal(calls.length,2);
 }finally{globalThis.fetch=fetchBefore;delete env.CUSTOMER_SMS_ENABLED;}
});

test("delivery states and Oslo local time are not misrepresented",async()=>{
 assert.equal(norwegianSmsPhone("+47 90 12 34 56"),"+4790123456");
 assert.equal(norwegianSmsPhone("32456789"),null);
 assert.equal(customerSmsConfig({...provider,CUSTOMER_SMS_ENABLED:"false"}),null);
 const midnight=Date.parse("2026-12-09T23:05:00Z");
 assert.match(customerEtaMessage(midnight),/00:05 den 10\.12\./);
 const c=customerSmsConfig(provider)!;
 assert.equal((await submitCustomerEtaSms(c,"+4740123456",midnight,async()=>Response.json({code:21614},{status:400}))).status,"rejected");
 assert.equal((await submitCustomerEtaSms(c,"+4740123456",midnight,async()=>Response.json({}, {status:500}))).status,"uncertain");
});
