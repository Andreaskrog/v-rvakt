import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {amountFromKr,verifiedStatus,verifyVippsWebhook,safeRedirect} from '../lib/vipps';
import {createHash,randomBytes} from 'node:crypto';
import {demoDispatch} from '../lib/dispatch';
const db=new DatabaseSync(':memory:');for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+file,'utf8'));
class Statement{args:any[]=[];constructor(public sql:string){}bind(...args:any[]){this.args=args;return this;}async first(){return db.prepare(this.sql).get(...this.args)??null;}async all(){return {results:db.prepare(this.sql).all(...this.args)};}async run(){const r=db.prepare(this.sql).run(...this.args);return {meta:{changes:Number(r.changes)}};}}
const env:any={DB:{prepare:(sql:string)=>new Statement(sql)},DRIFT_SETUP_OWNER_EMAIL:'owner@example.com'};(globalThis as any).__testEnv=env;
const route=await import('../app/api/payments/route');const server=await import('../lib/vipps-server');
const bid='fbe923ce-37e6-4f10-8546-80d2d07c51d3';
let cookie='';
const hash=(key:string)=>createHash('sha256').update(key).digest('hex');
const user=(email:string|null)=>{
 if(!email){cookie='';return;}
 const token=randomBytes(32).toString('hex'), expires=Date.now()+60_000, generation='test';
 if(email==='owner@example.com'){
  db.prepare("INSERT OR IGNORE INTO drift_owner VALUES ('andreas2',?,'x','x',?)").run(email,generation);
  db.prepare("INSERT INTO drift_sessions VALUES (?,'andreas2',?,?)").run(hash(token),generation,expires);
  cookie='__Host-vaervakt_drift='+token;
 }else{
  db.prepare("INSERT OR IGNORE INTO customer_accounts (id,generation,created_at) VALUES (?,?,?)").run(email,generation,Date.now());
  db.prepare("INSERT INTO customer_sessions VALUES (?,?,?,?)").run(hash(token),email,generation,expires);
  cookie='__Host-vaervakt_kunde='+token;
 }
};
const req=(action:string,extra:any={},origin='https://test.local')=>new Request('https://test.local/api/payments',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({action,bookingId:bid,...extra})});
const money=(value:number)=>({currency:'NOK',value});const remote=(ref:string,state='AUTHORIZED',captured=0,refunded=0)=>({reference:ref,state,amount:money(75050),aggregate:{authorizedAmount:money(75050),capturedAmount:money(captured),refundedAmount:money(refunded),cancelledAmount:money(0)}});
test('exact øre conversion and aggregate verification',()=>{assert.equal(amountFromKr('750,50'),75050);assert.equal(amountFromKr('750.5'),75050);for(const input of ['-1','0','1e3','NaN','50001','100.001'])assert.throws(()=>amountFromKr(input));assert.equal(verifiedStatus(remote('r'),'r',75050),'authorized');assert.equal(verifiedStatus(remote('r','AUTHORIZED',75050),'r',75050),'paid');assert.equal(verifiedStatus(remote('r','AUTHORIZED',75050,75050),'r',75050),'refunded');assert.equal(verifiedStatus(remote('r','AUTHORIZED',10000),'r',75050),'partial');assert.throws(()=>verifiedStatus(remote('other'),'r',75050));assert.throws(()=>verifiedStatus(remote('r'),'r',100));assert.throws(()=>safeRedirect('https://vipps.no.attacker.example/'));assert.throws(()=>safeRedirect('javascript:alert(1)'));assert.equal(safeRedirect('https://pay.vipps.no/x'),'https://pay.vipps.no/x');});
test('old payment endpoint cannot create a new price or start checkout',async()=>{
 user(null);assert.equal((await route.POST(req('quote',{total:'750.50'}))).status,401);
 user('customer@example.com');assert.equal((await route.POST(req('quote',{total:'750.50'}))).status,400);
 user('owner@example.com');assert.equal((await route.POST(req('quote',{total:'750.50'}))).status,400);
 db.prepare('INSERT INTO bookings (id,user_id,name,phone,email,address,postcode,place,service,property,size,timing,date,notes,status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
   .run(bid,'customer@example.com','Test','12345678','','Test','3611','kongsberg','Brøyting','x','x','x','','','registered',Date.now());
 const s=demoDispatch(Date.now());s.jobs[0].bookingId=bid;s.jobs[0].status='completed';
 db.prepare('INSERT INTO dispatch_workspace VALUES (?,?,?,?)').run('main',1,JSON.stringify(s),Date.now());
 user('customer@example.com');assert.equal((await route.POST(req('start'))).status,400);
 assert.equal((await route.POST(req('refresh',{},'https://evil.example'))).status,403);
});
test('historic payments can still be reconciled; only server verification marks them paid',async()=>{
 Object.assign(env,{VIPPS_ENVIRONMENT:'test',VIPPS_CLIENT_ID:'test',VIPPS_CLIENT_SECRET:'test',VIPPS_SUBSCRIPTION_KEY:'test',VIPPS_MSN:'123456',VIPPS_MERCHANT_NAME:'Testbutikk',VIPPS_SITE_ORIGIN:'https://test.local'});
 // Recreate an earlier payment internally; the public endpoint cannot initiate it.
 const {reference:ref}=await server.quote(bid,75050);
 let created=false,authorized=false,captured=false,createCalls=0,captureCalls=0;
 const original=globalThis.fetch;
 globalThis.fetch=async(input:any,init:any)=>{
  const url=String(input);
  if(url.endsWith('/accesstoken/get'))return Response.json({access_token:'test-token'});
  if(url.endsWith('/capture')){captureCalls++;assert.equal(init.headers['Idempotency-Key'],ref+'-capture');assert.deepEqual(JSON.parse(init.body),{modificationAmount:money(75050)});captured=true;return Response.json({});}
  if(init.method==='POST'){createCalls++;const body=JSON.parse(init.body);assert.equal(body.amount.value,75050);assert.equal(body.reference,ref);assert.equal(init.headers['Idempotency-Key'],ref+'-create');created=true;return Response.json({reference:ref,redirectUrl:'https://pay.vipps.no/test'});}
  if(!created)return new Response('',{status:404});
  return Response.json(remote(ref,authorized?'AUTHORIZED':'CREATED',captured?75050:0));
 };
 try{
  await server.withPayment(bid,server.start);await server.withPayment(bid,server.start);
  assert.equal(createCalls,1);assert.equal((await server.getPayment(bid))!.status,'created');
  user('stranger@example.com');assert.equal((await route.POST(req('refresh'))).status,404);
  user('customer@example.com');authorized=true;
  assert.equal((await route.POST(req('refresh'))).status,200);
  assert.equal((await server.getPayment(bid))!.status,'paid');assert.equal(captureCalls,1);
  await route.POST(req('refresh'));assert.equal(captureCalls,1);
  user('owner@example.com');assert.equal((await route.POST(req('quote',{total:'2'}))).status,400);
 }finally{globalThis.fetch=original;}
});
test('payment lease excludes concurrent requests and production remains locked',async()=>{const now=Date.now();db.prepare('UPDATE payments SET lock_until=? WHERE booking_id=?').run(now+60000,bid);await assert.rejects(()=>server.withPayment(bid,async()=>({status:'paid'})));db.prepare('UPDATE payments SET lock_until=0 WHERE booking_id=?').run(bid);env.VIPPS_ENVIRONMENT='production';assert.equal(server.publicConfig().ready,false);});
test('webhook authenticates exact bytes and URL and rejects stale requests',async()=>{const secret='unit-test-secret',url='https://example.com/callback',date=new Date().toUTCString(),raw='{"reference":"example"}';const hash=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)))));const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);const sig=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(`POST\n/callback\n${date};example.com;${hash}`)))));const h=new Headers({'x-ms-date':date,'x-ms-content-sha256':hash,authorization:'HMAC-SHA256 SignedHeaders=x-ms-date;host;x-ms-content-sha256&Signature='+sig});assert.equal(await verifyVippsWebhook(secret,url,h,raw),true);assert.equal(await verifyVippsWebhook(secret,url,h,raw+' '),false);assert.equal(await verifyVippsWebhook(secret,url+'/evil',h,raw),false);assert.equal(await verifyVippsWebhook(secret,url,h,raw,Date.now()+400000),false);});
