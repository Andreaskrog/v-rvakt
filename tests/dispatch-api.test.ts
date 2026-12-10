import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash,randomBytes} from 'node:crypto';
import {demoDispatch,emptyDispatch,applyCommand} from '../lib/dispatch';
const db=new DatabaseSync(':memory:');
for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+file,'utf8'));
class Statement {args:any[]=[];constructor(public sql:string){}bind(...args:any[]){this.args=args;return this;}async first(){return db.prepare(this.sql).get(...this.args)??null;}async all(){return {results:db.prepare(this.sql).all(...this.args)};}async run(){const r=db.prepare(this.sql).run(...this.args);return {meta:{changes:Number(r.changes)}};}}
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
const fixtureOwnerCookie=()=>{
 const token=randomBytes(32).toString('hex');
 const initial=randomBytes(32).toString('hex');
 db.prepare("INSERT OR IGNORE INTO drift_owner VALUES ('andreas2','owner@example.com',?,?,?)").run('a'.repeat(64),'a'.repeat(128),initial);
 const info=db.prepare("SELECT generation FROM drift_owner WHERE username='andreas2'").get() as {generation:string};
 db.prepare("INSERT INTO drift_sessions VALUES (?,'andreas2',?,?)").run(digest(token),info.generation,Date.now()+100000);
 return '__Host-vaervakt_drift='+token;
};
const dbStub={prepare:(sql:string)=>new Statement(sql),batch:async(statements:Statement[])=>{
 db.exec('BEGIN');try{const results=[];for(const s of statements)results.push(await s.run());db.exec('COMMIT');return results;}
 catch(e){db.exec('ROLLBACK');throw e;}
}};
const testEnv=(globalThis as any).__testEnv={DB:dbStub,DISPATCH_ADMIN_EMAILS:'owner@example.com,former-admin@example.com',DRIFT_SETUP_OWNER_EMAIL:'owner@example.com',CUSTOMER_RATE_SECRET:'only-used-in-tests'};
const route=await import('../app/api/dispatch/route');
const {mutate,readState}=await import('../lib/dispatch-server');
const bridge=await import('../app/api/integrations/autoreg/positions/route');
const request=(c:any,origin='https://test.local',cookie='')=>new Request('https://test.local/api/dispatch',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(c)});
const user=(email:string|null)=>(globalThis as any).__testUser=email?{email,userId:email}:null;
test('only the owner can see and change Drift, including pre-existing driver and admin records',async()=>{
 user(null);assert.equal((await route.GET()).status,401);assert.equal((await route.POST(request({type:'tick'}))).status,401);
 user('owner@example.com');assert.equal((await route.POST(request({type:'tick'},'https://evil.example'))).status,403);
 const cookie=fixtureOwnerCookie();assert.equal((await route.GET()).status,401);
 const d={...demoDispatch(Date.now()).drivers[0],id:'real-driver',name:'Test driver',email:'driver@example.com',source:'manual' as const};
 assert.equal((await route.POST(request({type:'add_driver',driver:d},'https://test.local',cookie))).status,200);
 assert.equal((await readState()).state.drivers.length,1);
 for(const email of ['stranger@example.com','driver@example.com','former-admin@example.com']){
  user(email);
  assert.equal((await route.GET()).status,401);
  assert.equal((await route.POST(request({type:'tick'}))).status,401);
 }
 assert.equal((await bridge.POST(new Request('https://test.local/api/integrations/autoreg/positions',{method:'POST',body:'{}'}))).status,503);
});
test('CAS retries concurrent updates without losing either driver',async()=>{
 await mutate(()=>emptyDispatch());const drivers=demoDispatch(Date.now()).drivers.slice(0,2).map(d=>({...d,source:'manual' as const}));await Promise.all(drivers.map(driver=>mutate(s=>applyCommand(s,{type:'add_driver',driver},Date.now()))));assert.equal((await readState()).state.drivers.length,2);
});
test('booking cancellations revoke linked offers before another command',async()=>{
 db.prepare("INSERT INTO bookings (id,user_id,name,phone,email,address,postcode,place,service,property,size,timing,date,notes,status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run('booking-1','u','Test','12345678','','Test','3611','kongsberg','Brøyting','x','x','x','','','cancelled',Date.now());
 let s=demoDispatch(Date.now());s.jobs[0].bookingId='booking-1';s=applyCommand(s,{type:'tick'},Date.now());await mutate(()=>s);await mutate(s=>applyCommand(s,{type:'tick'},Date.now()));const result=(await readState()).state;assert.equal(result.jobs[0].status,'cancelled');assert.equal(result.offers[0].status,'revoked');
});

const guestBookings=await import('../app/api/bookings/route');
const bookingRequest=(payload:unknown, method='POST', origin='https://test.local', cookie='')=>new Request('https://test.local/api/bookings',{method,headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(payload)});
function booking(overrides:Record<string,unknown>={}) {
  return {id:crypto.randomUUID(),name:'Prøvekunde',phone:'+47 99999999',email:'test@example.com',address:'Testveien 1',postcode:'3611',place:'kongsberg',service:'Brøyting',property:'Privat bolig',size:'Under 100 m²',timing:'Så snart som mulig',date:'',notes:'Test',consent:true,...overrides};
}
const customerAuth=await import('../app/api/customer-session/route');
const customerRequest=(payload:unknown, cookie='', origin='https://test.local')=>new Request('https://test.local/api/customer-session',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(payload)});
const historyRequest=(cookie='')=>new Request('https://test.local/api/bookings',{headers:{cookie}});
const cookieFrom=(r:Response)=>r.headers.get('set-cookie')?.split(';')[0]??'';
async function guestCookie(){
 const r=await customerAuth.POST(customerRequest({action:'guest'}));
 assert.equal(r.status,200);assert.match(r.headers.get('set-cookie')!,/Secure; SameSite=Lax/);
 return cookieFrom(r);
}
test('guests must choose a session; their requests are isolated and survive a guest upgrade',async()=>{
  const form=booking();
  user(null);
  assert.equal((await guestBookings.POST(bookingRequest(form))).status,401);
  const guest=await guestCookie(), other=await guestCookie();
  const send=()=>guestBookings.POST(bookingRequest(form,'POST','https://test.local',guest));
  const both=await Promise.all([send(),send()]);
  assert.deepEqual(both.map(r=>r.status).sort(),[200,201]);
  assert.equal((await guestBookings.GET(historyRequest())).status,401);
  assert.deepEqual(await (await guestBookings.GET(historyRequest(other))).json(),{bookings:[]});
  assert.equal((await guestBookings.PATCH(bookingRequest({id:form.id,status:'cancelled'},'PATCH','https://test.local',other))).status,404);
  const mine=await (await guestBookings.GET(historyRequest(guest))).json() as any;
  assert.equal(mine.bookings[0].id,form.id);
  const username='exampleperson',password='Long unique test passphrase';
  const signup=await customerAuth.POST(customerRequest({action:'register',username,password},guest));
  assert.equal(signup.status,200);
  const {recovery}=await signup.json() as any;assert.match(recovery,/^[a-f0-9]{64}$/);
  assert.equal((await guestBookings.GET(historyRequest(guest))).status,401);
  const account=await customerAuth.POST(customerRequest({action:'login',username,password}));
  assert.equal(account.status,200);
  const accountCookie=cookieFrom(account);
  const upgraded=await (await guestBookings.GET(historyRequest(accountCookie))).json() as any;
  assert.equal(upgraded.bookings[0].id,form.id);
  const ownerView=await (await route.GET(new Request('https://test.local/api/dispatch',{headers:{cookie:fixtureOwnerCookie()}}))).json() as any;
  assert.ok(ownerView.bookings.some((item:any)=>item.id===form.id&&item.status==='registered'));
  assert.equal((await route.GET(new Request('https://test.local/api/dispatch',{headers:{cookie:accountCookie}}))).status,401);
  const recovered=await customerAuth.POST(customerRequest({action:'recover',username,password:'Different new test passphrase',recovery}));
  assert.equal(recovered.status,200);
  assert.equal((await guestBookings.GET(historyRequest(accountCookie))).status,401);
  assert.equal((await customerAuth.POST(customerRequest({action:'recover',username,password:'Another test recovery passphrase',recovery}))).status,401);
  assert.equal((await guestBookings.PATCH(bookingRequest({id:form.id,status:'cancelled'},'PATCH','https://test.local',cookieFrom(recovered)))).status,200);
});
test('guest submissions require same origin and consent and obey rate limits',async()=>{
  const guest=await guestCookie();
  assert.equal((await customerAuth.POST(customerRequest({action:'guest'},'','https://unrelated.example'))).status,403);
  assert.equal((await guestBookings.POST(bookingRequest(booking(), 'POST','https://unrelated.example',guest))).status,403);
  assert.equal((await guestBookings.POST(bookingRequest(booking({consent:false}),'POST','https://test.local',guest))).status,400);
  const tooLarge=new Request('https://test.local/api/bookings',{method:'POST',headers:{origin:'https://test.local','content-type':'application/json',cookie:guest},body:JSON.stringify({note:'æ'.repeat(6000)})});
  assert.equal((await guestBookings.POST(tooLarge)).status,413);
  const sameContact=Array.from({length:7},(_,i)=>booking({email:'limit'+i+'@example.com',phone:i%2?'+47 91111111':'91 11 11 11'}));
  const codes=(await Promise.all(sameContact.map(form=>guestBookings.POST(bookingRequest(form,'POST','https://test.local',guest))))).map(r=>r.status);
  assert.equal(codes.filter(n=>n===201).length,5);
  assert.equal(codes.filter(n=>n===429).length,2);
});

const driftSession=await import('../app/api/drift-session/route');
const sessionPost=(payload:Record<string,unknown>, cookie="", origin='https://test.local', network="192.0.2.1")=>new Request('https://test.local/api/drift-session',{method:'POST',headers:{origin,cookie,'cf-connecting-ip':network,'content-type':'application/json'},body:JSON.stringify(payload)});
function setupToken(){
 const token=randomBytes(32).toString('hex');
 testEnv.DRIFT_SETUP_TOKEN_DIGEST=digest(token);
 testEnv.DRIFT_SETUP_TOKEN_EXPIRES=String(Date.now()+60_000);
 return token;
}
test('a private setup link is single-use and Drift login needs no platform account',async()=>{
  const secret='one-of-a-kind-test-only-29583';
  const token=setupToken();
  user(null);
  assert.equal((await driftSession.POST(sessionPost({action:'setup',password:secret}))).status,403);
  user('owner@example.com');
  assert.equal((await driftSession.POST(sessionPost({action:'setup',token:'0'.repeat(64),password:secret}))).status,403);
  user(null);
  assert.equal((await driftSession.POST(sessionPost({action:'setup',token,password:'short'}))).status,400);
  const both=await Promise.all([1,2].map(()=>driftSession.POST(sessionPost({action:'setup',token,password:secret}))));
  assert.deepEqual(both.map(r=>r.status).sort(),[200,410]);
  assert.equal((await driftSession.POST(sessionPost({action:'setup',token,password:secret}))).status,410);
  assert.notEqual((db.prepare('SELECT verifier FROM drift_owner').get() as any).verifier,secret);
  user(null);
  assert.equal((await driftSession.POST(sessionPost({action:'login',username:'Andreas2',password:secret},'','https://unrelated.example'))).status,403);
  assert.equal((await driftSession.POST(sessionPost({action:'login',username:'Andreas2',password:'wrong passphrase'}))).status,401);
  const signed=await driftSession.POST(sessionPost({action:'login',username:'Andreas2',password:secret}));
  assert.equal(signed.status,200);
  const setCookie=signed.headers.get('set-cookie')!;
  assert.match(setCookie,/Secure; HttpOnly; SameSite=Strict/);
  const cookie=setCookie.split(';')[0];
  const requested=new Request('https://test.local/api/dispatch',{headers:{cookie}});
  assert.equal((await route.GET(requested)).status,200);
  assert.equal((await guestBookings.GET()).status,401);
  const crypt=await import('../lib/drift-login');
  assert.equal((await crypt.readDriftSession(crypt.readDriftCookie(cookie)))?.admin,true);
  assert.equal((await driftSession.POST(sessionPost({action:'logout'},cookie))).status,200);
  assert.equal((await route.GET(requested)).status,401);
  const savedAgain=await driftSession.POST(sessionPost({action:'login',username:'Andreas2',password:secret}));
  const old=crypt.readDriftCookie(savedAgain.headers.get('set-cookie'));
  assert.ok(old);
  const nextToken=setupToken();
  testEnv.DRIFT_SETUP_TOKEN_EXPIRES=String(Date.now()-10);
  assert.equal((await driftSession.POST(sessionPost({action:'setup',token:nextToken,password:'different-new-test-only-72938'}))).status,403);
  testEnv.DRIFT_SETUP_TOKEN_EXPIRES=String(Date.now()+60_000);
  assert.equal((await driftSession.POST(sessionPost({action:'setup',token:nextToken,password:'different-new-test-only-72938'}))).status,200);
  assert.equal(await crypt.readDriftSession(old),null);
  user(null);
  for(let i=0;i<6;i++) await driftSession.POST(sessionPost({action:'login',username:'Andreas2',password:'wrong'}));
  assert.equal((await driftSession.POST(sessionPost({action:'login',username:'Andreas2',password:'wrong'}))).status,429);
});

const applications=await import('../app/api/drift-applications/route');
test('access applications are public to submit, private to review and do not enable Drift login',async()=>{
  db.exec(readFileSync('drizzle/0004_drift_applications.sql','utf8'));
  const path='https://test.local/api/drift-applications';
  const applicant={name:'Eksempel Person',email:'driver@example.com',company:'Eksempel AS',reason:'Ønsker tilgang for å se tildelte oppdrag.',consent:true};
  const submit=(body:unknown,origin='https://test.local')=>applications.POST(new Request(path,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}));
  const list=(cookie='')=>applications.GET(new Request(path,{headers:{cookie}}));
  user(null);
  assert.equal((await list()).status,401);
  assert.equal((await submit({...applicant,consent:false})).status,400);
  assert.equal((await submit(applicant,'https://unrelated.example')).status,403);
  assert.equal((await submit(applicant)).status,201);
  assert.equal((await submit(applicant)).status,201);
  assert.equal((await submit(applicant)).status,429);
  user('driver@example.com');
  assert.equal((await list()).status,401);
  assert.equal((await route.GET()).status,401);
  user('former-admin@example.com');
  assert.equal((await list()).status,401);
  user('owner@example.com');
  assert.equal((await list()).status,401);
  const response=await list(fixtureOwnerCookie());
  assert.equal(response.status,200);
  const {items}=await response.json() as any;
  assert.equal(items.length,2);assert.equal(items[0].email,applicant.email);
});

test('iPhone push requires admin opt-in and round-trips encrypted notifications without sending externally',async()=>{
 const {createECDH,hkdfSync,createDecipheriv,verify,createPublicKey}=await import('node:crypto');
 const route=await import('../app/api/drift-alerts/push/route');
 const {sendDriftPush}=await import('../lib/drift-push');
 const cookie=fixtureOwnerCookie();
 const url='https://test.local/api/drift-alerts/push',origin='https://test.local';
 const req=(form:unknown,c=cookie,o=origin)=>new Request(url,{method:'POST',headers:{origin:o,cookie:c,'content-type':'application/json'},body:JSON.stringify(form)});
 assert.equal((await route.GET(new Request(url))).status,401);
 const results=await Promise.all(Array.from({length:4},()=>route.GET(new Request(url,{headers:{cookie}}))));
 const snapshots=await Promise.all(results.map(async r=>await r.json() as {key:string}));
 const {key}=snapshots[0];
 assert.ok(snapshots.every(s=>Object.keys(s).length===1&&s.key===key));
 const client=createECDH('prime256v1');
 const pub=client.generateKeys(),auth=randomBytes(16);
 const endpoint='https://web.push.apple.com/QaBcDe-fake_test_endpoint';
 const sub={action:'subscribe',endpoint,p256dh:pub.toString('base64url'),auth:auth.toString('base64url')};
 assert.equal((await route.POST(req(sub,''))).status,401);
 assert.equal((await route.POST(req(sub,cookie,'https://wrong.test'))).status,403);
 for(const endpoint of ['https://127.0.0.1/not-an-apple-test','https://web.push.apple.com.evil.test/QaBcDe-fake_test_endpoint','https://web.push.apple.com@evil.test/QaBcDe-fake_test_endpoint']){
   assert.equal((await route.POST(req({...sub,endpoint}))).status,400);
 }
 const original=globalThis.fetch;
 const deliveries:{body:string;view:string}[]=[];
 let status=201;
 globalThis.fetch=async(input,init)=>{
   assert.equal(input,endpoint);assert.equal(init?.redirect,'error');
   const h=new Headers(init?.headers);assert.equal(h.get('Content-Encoding'),'aes128gcm');
   const m=h.get('Authorization')?.match(/^vapid t=([^,]+), k=(.+)$/);
   assert.ok(m);assert.equal(m[2],key);
   const [header,payload,sig]=m[1].split('.');
   const raw=Buffer.from(key,'base64url');
   const vapid=createPublicKey({format:'jwk',key:{kty:'EC',crv:'P-256',x:raw.subarray(1,33).toString('base64url'),y:raw.subarray(33).toString('base64url')}});
   assert.ok(verify('sha256',Buffer.from(header+'.'+payload),{key:vapid,dsaEncoding:'ieee-p1363'},Buffer.from(sig,'base64url')));
   assert.equal(JSON.parse(Buffer.from(payload,'base64url').toString()).aud,'https://web.push.apple.com');
   const b=Buffer.from(init?.body as Uint8Array);
   const end=21+b[20],server=b.subarray(21,end);
   assert.equal(b[20],65);assert.equal(b.readUInt32BE(16),4096);
   const hk=(secret:Buffer,salt:Buffer,info:Buffer,n:number)=>Buffer.from(hkdfSync('sha256',secret,salt,info,n));
   const ikm=hk(client.computeSecret(server),auth,Buffer.concat([Buffer.from('WebPush: info\0'),pub,server]),32);
   const salt=b.subarray(0,16);
   const decipher=createDecipheriv('aes-128-gcm',hk(ikm,salt,Buffer.from('Content-Encoding: aes128gcm\0'),16),hk(ikm,salt,Buffer.from('Content-Encoding: nonce\0'),12));
   decipher.setAuthTag(b.subarray(-16));
   const clear=Buffer.concat([decipher.update(b.subarray(end,-16)),decipher.final()]);
   assert.equal(clear.at(-1),2);
   deliveries.push(JSON.parse(clear.subarray(0,-1).toString()));
   return new Response(null,{status});
 };
 try{
   assert.equal((await route.POST(req({action:'test',endpoint}))).status,409);
   await sendDriftPush('new_booking','before-opt-in');assert.equal(deliveries.length,0);
   assert.equal((await route.POST(req(sub))).status,200);
   assert.deepEqual(await (await route.POST(req({action:'status',endpoint}))).json(),{enabled:true});
   assert.equal((await route.POST(req({action:'test',endpoint}))).status,202);
   assert.equal((await route.POST(req({action:'test',endpoint}))).status,429);
   assert.equal(deliveries[0].view,'varsler');
   await sendDriftPush('new_booking','fake-customer-id');
   await sendDriftPush('new_booking','fake-customer-id');
   assert.equal(deliveries.length,2);
   assert.equal(deliveries[1].view,'bestillinger');
   assert.doesNotMatch(deliveries[1].body,/fake-customer-id/);
   assert.equal((await route.POST(req({action:'unsubscribe',endpoint}))).status,200);
   await sendDriftPush('new_booking','after-opt-out');
   assert.equal(deliveries.length,2);
   assert.equal((await route.POST(req(sub))).status,200);
   status=410;await sendDriftPush('new_application','expired');
   assert.equal(deliveries[2].view,'soknader');
   assert.deepEqual(await (await route.POST(req({action:'status',endpoint}))).json(),{enabled:false});
 }finally{globalThis.fetch=original;}
});

test('Drift snow points keep real 0 cm, exact map rounding and private legacy upgrades',async()=>{
 const route=await import('../app/api/drift-snow/route');
 const {projectSnowPoint,unprojectSnowPoint}=await import('../lib/snow-map');
 const url='https://test.local/api/drift-snow',cookie=fixtureOwnerCookie();
 const req=(method='GET',body?:unknown,c=cookie,origin='https://test.local')=>new Request(url,{method,headers:{origin,cookie:c,'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 const sample={id:crypto.randomUUID(),place:'kongsberg',site:'Testpunkt ved depot',depth:'0',measuredAt:null,notes:''};
 const position={lat:59.667123456,lon:9.65412345};
 const shown={lat:59.66712,lon:9.65412};
 const projected=unprojectSnowPoint(projectSnowPoint(shown,16),16);
 assert.ok(Math.abs(projected.lat-shown.lat)<1e-9&&Math.abs(projected.lon-shown.lon)<1e-9);
 assert.equal((await route.GET(req('GET',undefined,''))).status,401);
 assert.equal((await route.POST(req('POST',{...sample,position},''))).status,401);
 assert.equal((await route.POST(req('POST',{...sample,position},cookie,'https://wrong.test'))).status,403);
 assert.equal((await route.POST(req('POST',{...sample,position:{lat:92,lon:0}}))).status,400);
 assert.equal((await route.POST(req('POST',{...sample,position:{lat:1}}))).status,400);
 const post=()=>route.POST(req('POST',{...sample,position}));
 const created=await post();assert.equal(created.status,201);
 const {item}=await created.json() as {item:{depthMm:number;latitude:number;longitude:number}};
 assert.equal(item.depthMm,0);assert.equal(item.latitude,shown.lat);assert.equal(item.longitude,shown.lon);
 assert.equal((await post()).status,200);
 assert.equal((await route.POST(req('POST',{...sample,position:{lat:59.2,lon:9.6}}))).status,409);
 const oldId=crypto.randomUUID();
 db.prepare('INSERT INTO drift_snow_measurements (id,place,site,depth_mm,measured_at,notes,created_at) VALUES (?,?,?,?,?,?,?)')
   .run(oldId,'kongsberg','Eldre prøvepunkt',125,Date.now(),'historisk',Date.now());
 const feed=async()=>((await (await route.GET(req())).json()) as {items:{id:string;latitude:number|null;longitude:number|null;depthMm:number}[]}).items;
 assert.equal((await feed()).find(r=>r.id===oldId)?.latitude,null);
 const attach={id:oldId,position};
 assert.equal((await route.PATCH(req('PATCH',attach,''))).status,401);
 assert.equal((await route.PATCH(req('PATCH',attach,cookie,'https://wrong.test'))).status,403);
 assert.equal((await route.PATCH(req('PATCH',attach))).status,200);
 assert.equal((await route.PATCH(req('PATCH',attach))).status,200);
 assert.equal((await route.PATCH(req('PATCH',{id:oldId,position:{lat:59.6,lon:9.6}}))).status,409);
 const old=(await feed()).find(r=>r.id===oldId)!;
 assert.deepEqual([old.latitude,old.longitude,old.depthMm],[shown.lat,shown.lon,125]);
});

test('a receipt publishes once with completed status, explicit note and owner-only photo',async()=>{
 const receiptRoute=await import('../app/api/drift-receipt/route');
 const imageRoute=await import('../app/api/booking-receipt-photo/route');
 const cookie=fixtureOwnerCookie(),customer=await guestCookie(),other=await guestCookie();
 const form=booking({email:'receipt-owner@example.com',phone:'+47 97557428'});
 assert.equal((await guestBookings.POST(bookingRequest(form,'POST','https://test.local',customer))).status,201);
 const run=demoDispatch(Date.now());run.settings.autoDispatch=false;
 const job={...run.jobs[0],id:crypto.randomUUID(),bookingId:form.id as string,status:'accepted' as const,driverId:run.drivers[0].id,notes:'Privat arbeidsnotat'};
 run.drivers[0].status='busy';run.jobs=[job];await mutate(()=>run);
 const jpeg=readFileSync('tests/fixtures/receipt-photo.jpg');
 const upload={jobId:job.id,receiptId:crypto.randomUUID(),note:'Ryddet innkjørselen.',photo:jpeg.toString('base64')};
 const req=(v:unknown,c=cookie,o='https://test.local')=>new Request('https://test.local/api/drift-receipt',{method:'POST',headers:{origin:o,cookie:c,'content-type':'application/json'},body:JSON.stringify(v)});
 const photoReq=(c:string)=>new Request('https://test.local/api/booking-receipt-photo?booking='+form.id,{headers:{cookie:c}});
 assert.equal((await imageRoute.GET(photoReq(customer))).status,404);
 assert.equal((await receiptRoute.POST(req(upload,customer))).status,401);
 assert.equal((await receiptRoute.POST(req(upload,cookie,'https://example.org'))).status,403);
 assert.equal((await receiptRoute.POST(req({...upload,photo:btoa('not a photo')}))).status,400);
 assert.equal((await readState()).state.jobs[0].status,'accepted');
 const exif=Buffer.concat([jpeg.subarray(0,2),Buffer.from([255,225,0,8,69,120,105,102,0,0]),jpeg.subarray(2)]);
 assert.equal((await receiptRoute.POST(req({...upload,photo:exif.toString('base64')}))).status,400);
 const uploaded=await receiptRoute.POST(req(upload));assert.equal(uploaded.status,200);
 const retry=await receiptRoute.POST(req(upload));assert.equal(retry.status,200);
 assert.equal((await receiptRoute.POST(req({...upload,receiptId:crypto.randomUUID()}))).status,409);
 assert.equal((await readState()).state.jobs[0].status,'completed');
 const mine=await (await guestBookings.GET(historyRequest(customer))).json() as {bookings:{status:string;receipt:object}[]};
 assert.equal(mine.bookings[0].status,'completed');
 assert.deepEqual(mine.bookings[0].receipt,{completedAt:(await readState()).state.jobs[0].updatedAt,service:job.service,note:upload.note,hasPhoto:true});
 assert.doesNotMatch(JSON.stringify(mine),/Privat arbeidsnotat|photoId|jpeg_base64/);
 assert.equal((await imageRoute.GET(photoReq(''))).status,401);
 assert.equal((await imageRoute.GET(photoReq(other))).status,404);
 const response=await imageRoute.GET(photoReq(customer));
 assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),jpeg);
 assert.equal((db.prepare('SELECT COUNT(*) AS count FROM drift_receipt_photos').get() as any).count,1);
 assert.equal((await guestBookings.PATCH(bookingRequest({id:form.id,status:'cancelled'},'PATCH','https://test.local',customer))).status,409);
});

test('public snow status only exposes the latest actively shared whole-centimeter reading for its own area',async()=>{
 const drift=await import('../app/api/drift-snow/route'),ground=await import('../app/api/snow-ground/route');
 const cookie=fixtureOwnerCookie(),now=Date.now(),id=crypto.randomUUID(),privateId=crypto.randomUUID(),oldId=crypto.randomUUID();
 const insert=db.prepare('INSERT INTO drift_snow_measurements (id,place,site,depth_mm,measured_at,notes,created_at,latitude,longitude) VALUES (?,?,?,?,?,?,?,?,?)');
 for(const [key,depth,time] of [[id,125,now-5000],[privateId,830,now-1000],[oldId,890,now-25*3600_000]] as const)
   insert.run(key,'svene','Ikke offentlig målepunkt',depth,time,'Privat notat',now,59.85,9.61);
 insert.run(crypto.randomUUID(),'flesberg','Lokalt nullpunkt',0,now-8000,'',now,59.85,9.61);
 db.prepare("UPDATE drift_snow_measurements SET public_depth=1 WHERE id=? OR place='flesberg'").run(oldId);
 for(const place of ['svene','flesberg'])db.prepare('INSERT OR REPLACE INTO weather_cache (key,payload,fetched_at,expires_at) VALUES (?,?,?,?)').run('senorge:v2:'+place,JSON.stringify({depth:{cm:6},newSnow:{cm:2},unavailable:false}),now,now+60_000);
 const get=async(place='svene')=>await (await ground.GET(new Request('https://test.local/api/snow-ground?place='+place))).json() as {fieldDepth:{cm:number}|null;newSnow:{cm:number}};
 const patch=(key:string,publicDepth:boolean,origin='https://test.local',c=cookie)=>drift.PATCH(new Request('https://test.local/api/drift-snow',{method:'PATCH',headers:{origin,cookie:c,'content-type':'application/json'},body:JSON.stringify({id:key,publicDepth})}));
 assert.equal((await get()).fieldDepth,null);
 assert.equal((await patch(id,true,'https://test.local','')).status,401);
 assert.equal((await patch(id,true,'https://other.test')).status,403);
 assert.equal((await patch(oldId,true)).status,404);
 assert.equal((await patch(id,true)).status,200);
 const result=await get();assert.deepEqual(result.fieldDepth,{cm:13});assert.equal(result.newSnow.cm,2);
 assert.doesNotMatch(JSON.stringify(result),/Ikke offentlig|Privat notat|latitude|longitude|measuredAt|59\.85/);
 assert.deepEqual((await get('flesberg')).fieldDepth,{cm:0});
 assert.equal((await patch(id,false)).status,200);
 assert.equal((await get()).fieldDepth,null);
});

test('new live snow readings are public automatically, and a retry never reverses an owner hiding one',async()=>{
 const drift=await import('../app/api/drift-snow/route'),ground=await import('../app/api/snow-ground/route');
 const url='https://test.local/api/drift-snow',cookie=fixtureOwnerCookie();
 const req=(method:string,body:unknown)=>new Request(url,{method,headers:{origin:'https://test.local',cookie,'content-type':'application/json'},body:JSON.stringify(body)});
 const now=Date.now(),place='lampeland',id=crypto.randomUUID();
 db.prepare('INSERT OR REPLACE INTO weather_cache (key,payload,fetched_at,expires_at) VALUES (?,?,?,?)').run('senorge:v2:'+place,JSON.stringify({depth:{cm:6},newSnow:{cm:2},unavailable:false}),now,now+60_000);
 const payload={id,place,site:'Privat navn',depth:'11,8',measuredAt:null,notes:'Privat notat',position:{lat:59.8,lon:9.6}};
 const post=()=>drift.POST(req('POST',payload));
 const get=async()=>await (await ground.GET(new Request('https://test.local/api/snow-ground?place='+place))).json() as {fieldDepth:{cm:number}|null};
 const response=await post();assert.equal(response.status,201);assert.deepEqual((await get()).fieldDepth,{cm:12});
 assert.equal((await drift.PATCH(req('PATCH',{id,publicDepth:false}))).status,200);
 assert.equal((await post()).status,200);
 assert.equal((await get()).fieldDepth,null);
 const old=await drift.POST(req('POST',{...payload,id:crypto.randomUUID(),measuredAt:now-25*3600_000}));
 assert.equal(old.status,201);assert.equal((await get()).fieldDepth,null);
});

test('fixed rate catalog, coverage, special work and season requests keep the quote approval flow',async()=>{
 const prices=await import('../app/api/estimate-prices/route');
 const inbox=await import('../app/api/drift-bookings/route');
 const {findEstimate,wholeArea}=await import('../lib/estimate-prices');
 const owner=fixtureOwnerCookie(), c=await guestCookie();
 const cat=await (await prices.GET()).json() as import('../lib/estimate-prices').PriceCatalog;
 const expectMatrix=[[850,600,1250],[1100,750,1650],[1400,900,2100],[1900,1250,2900],[2500,1650,3900]];
 const pricesFor=(m2:number,catalog=cat)=>['Brøyting','Strøing','Brøyting og strøing'].map(s=>(findEstimate(catalog,s,`${m2} m²`,'Så snart som mulig','kongsberg')??0)/100);
 assert.equal(cat.rates.length,15);
 for(const [i,[a,b]] of [[1,100],[101,200],[201,300],[301,500],[501,800]].entries()){
   assert.deepEqual(pricesFor(a),expectMatrix[i]);assert.deepEqual(pricesFor(b),expectMatrix[i]);
 }
 assert.deepEqual(pricesFor(801),[0,0,0]);assert.equal(wholeArea('1e2'),null);assert.equal(wholeArea('0'),null);
 const put=(data:unknown,cookie=owner,origin='https://test.local')=>prices.PUT(new Request('https://test.local/api/estimate-prices',{method:'PUT',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(data)}));
 assert.equal((await put({coverage:['kongsberg']},c)).status,401);
 assert.equal((await put({coverage:['kongsberg']},owner,'https://other.test')).status,403);
 assert.equal((await put({coverage:['ukjent']})).status,400);
 assert.equal((await put({service:'Håndstrøing',size:'Inntil 100 m²',total:'800'})).status,400);
 assert.equal((await put({coverage:['kongsberg','drammen']})).status,200);
 const updated=await (await prices.GET()).json() as typeof cat;
 assert.deepEqual(updated.coverage,['drammen','kongsberg']);
 assert.equal(findEstimate(updated,'Strøing','100 m²','Så snart som mulig','drammen'),60000);
 const samples=[
   [{size:'100 m²',service:'Brøyting og strøing'},125000],
   [{size:'801 m²'},null],
   [{size:'120 m²',place:'ovre-eiker'},null],
   [{size:'70 m²',special:true},null],
   [{size:'90 m²',timing:'Sesongavtale'},null],
   [{size:'55 m²',service:'Håndbrøyting'},null],
 ] as const;
 let firstId='';
 let n=0;
 for(const [v,amount] of samples){
   const form=booking({...v,email:`catalog${n}@example.com`,phone:`+47 9762311${n++}`});
   if(!firstId)firstId=form.id as string;
   assert.equal((await guestBookings.POST(bookingRequest(form,'POST','https://test.local',c))).status,201);
   const row=db.prepare('SELECT fixed_price_amount AS amount,price_required AS review,special_scope AS special,status,timing FROM bookings WHERE id=?').get(form.id as string) as Record<string,unknown>;
   assert.equal(row.amount,amount);assert.equal(row.review,1);assert.equal(row.status,'registered');
   if('special' in v)assert.equal(row.special,1);
   if('timing' in v)assert.equal(row.timing,'Sesongavtale');
 }
 assert.equal((await put({service:'Brøyting og strøing',size:'Inntil 100 m²',total:'1300'})).status,200);
 const detail=await inbox.GET(new Request('https://test.local/api/drift-bookings?id='+firstId,{headers:{cookie:owner}}));
 assert.equal((await detail.json() as {item:{fixedPriceAmount:number}}).item.fixedPriceAmount,125000);
 assert.equal((await put({service:'Håndbrøyting og strøing',size:'Inntil 100 m²',total:'1400'})).status,200);
 const handForm=booking({service:'Håndbrøyting og strøing',size:'55 m²',email:'hand-rate@example.com',phone:'+47 97584411'});
 assert.equal((await guestBookings.POST(bookingRequest(handForm,'POST','https://test.local',c))).status,201);
 assert.equal((db.prepare('SELECT fixed_price_amount FROM bookings WHERE id=?').get(handForm.id as string) as {fixed_price_amount:number}).fixed_price_amount,140000);
 const {hasWinterEquipment}=await import('../lib/winter-services');
 assert.equal(hasWinterEquipment('Håndbrøyting og strøing',['plow','sand']),false);
 assert.equal(hasWinterEquipment('Håndbrøyting og strøing',['hand','sand']),true);
 const history=await (await guestBookings.GET(historyRequest(c))).json() as {bookings:{id:string;fixedPriceAmount:number;offer:unknown}[]};
 const saved=history.bookings.find(b=>b.id===firstId);assert.equal(saved?.fixedPriceAmount,125000);assert.equal(saved?.offer,null);
});

test('public snow reports show only coarse points, expire, and can be hidden only by Drift',async()=>{
 const reports=await import('../app/api/snow-reports/route');
 const id=crypto.randomUUID(),owner=fixtureOwnerCookie(),now=Date.now();
 const url='https://test.local/api/snow-reports';
 const req=(method:string,body:unknown,origin='https://test.local',cookie='')=>new Request(url,{method,headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(body)});
 const gps={lat:59.668621,lon:9.652421};
 const sample={id,...gps,depth:'0',temp:'-2,5',consent:true};
 assert.equal((await reports.POST(req('POST',sample,'https://else.test'))).status,403);
 assert.equal((await reports.POST(req('POST',{...sample,consent:false}))).status,400);
 assert.equal((await reports.POST(req('POST',{...sample,lat:12,lon:24}))).status,400);
 assert.equal((await reports.POST(req('POST',{...sample,notes:'Personal data'}))).status,400);
 assert.equal((await reports.POST(req('POST',{...sample,temp:'-90'}))).status,400);
 assert.equal((await reports.POST(req('POST',sample))).status,201);
 assert.equal((await reports.POST(req('POST',sample))).status,200);
 assert.equal((await reports.POST(req('POST',{...sample,id:crypto.randomUUID()}))).status,429);
 const get=async()=>((await (await reports.GET(new Request(url))).json()) as {items:import('../lib/snow-reports').SnowReport[]}).items;
 const row=(await get()).find(x=>x.id===id)!;
 assert.deepEqual([row.depthMm,row.tempTenths,row.latitude,row.longitude,row.area],[0,-25,59.67,9.65,'kongsberg']);
 assert.equal(row.measuredAt%3600000,0);
 assert.doesNotMatch(JSON.stringify(row),/59\.668621|9\.652421|created_at|hidden|cell|notes|ipAddress/);
 assert.equal((await reports.DELETE(req('DELETE',{id}))).status,401);
 assert.equal((await reports.DELETE(req('DELETE',{id},'https://other.test',owner))).status,403);
 assert.equal((await reports.DELETE(req('DELETE',{id},'https://test.local',owner))).status,200);
 assert.equal((await get()).find(x=>x.id===id),undefined);
 const other=crypto.randomUUID();
 assert.equal((await reports.POST(req('POST',{...sample,id:other,lat:59.7,temp:''}))).status,201);
 assert.equal((await get()).find(x=>x.id===other)?.tempTenths,null);
 db.prepare('UPDATE snow_reports SET created_at=? WHERE id=?').run(now-25*3600000,other);
 assert.equal((await get()).find(x=>x.id===other),undefined);
});

test('48-hour map and older history keep source, consent and privacy boundaries',async()=>{
 const route=await import('../app/api/snow-reports/route');
 const url='https://test.local/api/snow-reports',now=Date.now();
 const H=3600000,D=24*H;
 const inputs=db.prepare('INSERT INTO snow_reports(id,cell,area,latitude,longitude,depth_mm,temp_tenths,created_at,history_consent) VALUES (?,?,?,?,?,?,?,?,?)');
 const ds=db.prepare('INSERT INTO drift_snow_measurements(id,place,site,depth_mm,measured_at,notes,created_at,latitude,longitude,public_depth) VALUES (?,?,?,?,?,?,?,?,?,?)');
 const freshPublic=crypto.randomUUID(),olderPublic=crypto.randomUUID(),legacy=crypto.randomUUID(),expired=crypto.randomUUID();
 for(const [key,age,consent] of [[freshPublic,30*H,1],[olderPublic,3*D,1],[legacy,30*H,0],[expired,31*D,1]] as const)
   inputs.run(key,key,'kongsberg',59.67,9.65,15,-15,now-age,consent);
 const freshDrift=crypto.randomUUID(),olderDrift=crypto.randomUUID(),privateDrift=crypto.randomUUID();
 for(const [key,age,share] of [[freshDrift,30*H,1],[olderDrift,3*D,1],[privateDrift,2*H,0]] as const)
   ds.run(key,'kongsberg','Private place label',128,now-age,'Private comment',now-age,59.668621,9.652421,share);
 const json=async(suffix='')=>await (await route.GET(new Request(url+suffix))).json() as {items:import('../lib/snow-reports').SnowReport[];next:{id:string;time:number}|null};
 const map=(await json()).items;
 assert.equal(map.find(x=>x.id===freshPublic)?.source,'public');
 const shared=map.find(x=>x.id==='drift-'+freshDrift)!;
 assert.deepEqual([shared.source,shared.latitude,shared.longitude,shared.depthMm],['drift',59.67,9.65,130]);
 assert.doesNotMatch(JSON.stringify(shared),/59\.668621|9\.652421|Private place|Private comment/);
 for(const invalid of [olderPublic,legacy,expired,'drift-'+olderDrift,'drift-'+privateDrift])assert.ok(!map.some(x=>x.id===invalid));
 const history=(await json('?view=history')).items;
 assert.ok(history.find(x=>x.id===olderPublic));
 assert.ok(history.find(x=>x.id==='drift-'+olderDrift));
 assert.ok(history.every(x=>!('latitude' in x)&&!('longitude' in x)));
 assert.ok(!history.some(x=>[legacy,expired,'drift-'+privateDrift].includes(x.id)));
 assert.ok((await json('?view=history&source=public')).items.every(x=>x.source==='public'));
 for(let i=0;i<30;i++){const key=crypto.randomUUID();inputs.run(key,key,'kongsberg',59.67,9.65,5,null,now-4*D,1);}
 const page1=await json('?view=history');assert.equal(page1.items.length,25);assert.ok(page1.next);
 const page2=await json('?view=history&before='+page1.next.time+'&id='+page1.next.id);
 assert.ok(page2.items.length>0);assert.ok(page2.items.every(row=>!page1.items.some(p=>p.id===row.id)));
});

test('a partner Vipps link requires a completed job, an agreed amount and an authorized owner',async()=>{
 const api=await import('../app/api/partner-vipps/route');
 const legacy=await import('../app/api/payments/route');
 const owner=fixtureOwnerCookie(),customer=await guestCookie(),other=await guestCookie();
 const form=booking({email:'vipps-test@example.com',phone:'+47 97557454'});
 assert.equal((await guestBookings.POST(bookingRequest(form,'POST','https://test.local',customer))).status,201);
 const id=String(form.id);
 const run=demoDispatch(Date.now());run.settings.autoDispatch=false;
 const job={...run.jobs[0],id:crypto.randomUUID(),bookingId:id,status:'accepted' as const};
 run.jobs=[job];await mutate(()=>run);
 const data={action:'publish',bookingId:id,seller:'Testpartner AS',invoice:'TEST-123',url:'https://betal.vipps.no/testfixture',verifiedDetails:true};
 const post=(body:unknown,cookie=owner,origin='https://test.local')=>new Request('https://test.local/api/partner-vipps',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(body)});
 const get=(cookie:string,booking=id)=>new Request('https://test.local/api/partner-vipps?booking='+booking,{headers:{cookie}});
 assert.equal((await api.POST(post(data,customer))).status,403);
 assert.equal((await api.POST(post(data,owner,'https://example.org'))).status,403);
 assert.equal((await api.POST(post({...data,url:'https://betal.vipps.no.evil.example/testfixture'}))).status,400);
 assert.equal((await api.POST(post({...data,url:'https://betal.vipps.no/testfixture?next=destination'}))).status,400);
 assert.equal((await api.POST(post({...data,url:'https://pay-mt.vipps.no/testfixture'}))).status,400);
 assert.equal((await api.POST(post(data))).status,409);
 await mutate(s=>({...s,jobs:s.jobs.map(j=>j.id===job.id?{...j,status:'completed' as const}:j)}));
 assert.equal((await api.POST(post(data))).status,409);
 db.prepare("INSERT INTO booking_price_offers (booking_id,revision,amount,scope,status,offered_at,expires_at,responded_at) VALUES (?,?,?,?,?,?,?,?)")
   .run(id,crypto.randomUUID(),125000,'Test only','accepted',Date.now(),Date.now()+1e5,Date.now());
 assert.equal((await api.POST(post({...data,verifiedDetails:false}))).status,400);
 const entry=await api.POST(post(data));
 assert.equal(entry.status,200);
 const {revision}=(await entry.json() as any).link;
 assert.equal((await api.POST(post(data))).status,409);
 assert.equal((await api.GET(get(''))).status,401);
 assert.equal((await api.GET(get(other))).status,404);
 const response=await api.GET(get(customer));
 assert.match(response.headers.get('cache-control')??'',/no-store/);
 assert.deepEqual((await response.json() as any).link,{bookingId:id,seller:data.seller,invoice:data.invoice,amount:125000,url:data.url,verified:false,revision});
 assert.equal((await legacy.POST(new Request('https://test.local/api/payments',{method:'POST',headers:{origin:'https://test.local',cookie:customer,'content-type':'application/json'},body:JSON.stringify({action:'start',bookingId:id})}))).status,400);
 assert.equal((await api.POST(post({action:'verify',bookingId:id,revision},customer))).status,403);
 assert.equal((await api.POST(post({action:'verify',bookingId:id,revision:revision-1}))).status,409);
 assert.equal((await api.POST(post({action:'verify',bookingId:id,revision}))).status,200);
 assert.equal((await api.GET(get(customer)).then(r=>r.json()) as any).link.url,null);
 assert.equal((await api.GET(get(customer)).then(r=>r.json()) as any).link.verified,true);
 assert.equal((await api.POST(post(data))).status,409);
});

test('approved mobile drivers see and update only their own work; revocation ends access',async()=>{
 const access=await import('../app/api/driver-access/route');
 const session=await import('../app/api/driver-session/route');
 const work=await import('../app/api/driver-work/route');
 const owner=fixtureOwnerCookie();
 const guest=await guestCookie();
 const form=booking({email:'driver-job-test@example.com',phone:'+47 97557468'});
 assert.equal((await guestBookings.POST(bookingRequest(form,'POST','https://test.local',guest))).status,201);
 const n=Date.now(),d=demoDispatch(n);
 const one={...d.drivers[0],id:'driver-mobile-one',email:'one-driver@example.com',source:'manual' as const};
 const two={...d.drivers[1],id:'driver-mobile-two',email:'two-driver@example.com',source:'manual' as const};
 const jobA={...d.jobs[0],id:'driver-test-own-job',bookingId:String(form.id),address:'Egen testadresse 1',notes:'Særskilt arbeidsbeskjed.'};
 const jobB={...d.jobs[0],id:'driver-test-other-job',bookingId:null,address:'Annen privat testadresse 99',notes:'Skal aldri vises',service:'Brøyting' as const};
 let local={...d,drivers:[one,two],jobs:[jobA,jobB],settings:{...d.settings,autoDispatch:false}};
 local=applyCommand(local,{type:'assign',jobId:jobA.id,driverId:one.id},n);
 local=applyCommand(local,{type:'assign',jobId:jobB.id,driverId:two.id},n);
 await mutate(()=>local);
 const api=(path:string,cookie='',body?:unknown,origin='https://test.local')=>new Request('https://test.local/api/'+path,{method:body===undefined?'GET':'POST',headers:{cookie,origin,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 assert.equal((await access.POST(api('driver-access',guest,{action:'reset',driverId:one.id}))).status,403);
 assert.equal((await work.GET(api('driver-work',owner))).status,401);
 const invite=await access.POST(api('driver-access',owner,{action:'reset',driverId:one.id}));
 assert.equal(invite.status,200);
 const {code,username}=await invite.json() as {code:string;username:string};
 assert.match(code,/^[0-9]{8}$/);
 const stored=db.prepare("SELECT activation_digest AS digest FROM driver_accounts WHERE driver_id=?").get(one.id) as {digest:string};
 assert.notEqual(stored.digest,createHash('sha256').update(code).digest('hex'));
 assert.equal((await work.GET(api('driver-work',guest))).status,401);
 const activate=(email=username,password='T6mf!zq')=>session.POST(api('driver-session','',{action:'activate',code,username:email,password}));
 assert.equal((await activate(username,'T6mf!z')).status,400);
 assert.equal((await activate(username,'1234567')).status,400);
 assert.equal((await activate(username,'passord7')).status,400);
 assert.equal((await activate('wrong-driver@example.com')).status,403);
 assert.equal((await session.POST(api('driver-session','',{action:'activate',code,password:'Vintertest-kontroll#1775'}))).status,403);
 const activated=await activate();assert.equal(activated.status,200);
 const driverCookie=cookieFrom(activated);assert.match(driverCookie,/^__Host-vaervakt_sjafor=/);
 assert.notEqual((await activate()).status,200);
 assert.equal((await route.GET(api('dispatch',driverCookie))).status,401);
 assert.equal((await access.GET(api('driver-access',driverCookie))).status,403);
 const temperature=(id:string,cookie=driverCookie)=>work.GET(api('driver-work?temperatureFor='+encodeURIComponent(id),cookie));
 assert.equal((await temperature(jobA.id,guest)).status,401);
 assert.equal((await temperature(jobA.id)).status,404);
 assert.equal((await temperature(jobB.id)).status,404);
 const first=await work.GET(api('driver-work',driverCookie));
 assert.equal(first.status,200);assert.match(first.headers.get('cache-control')??'',/no-store/);
 const view=await first.json() as {offers:{id:string}[];jobs:unknown[]};
 assert.equal(view.offers.length,1);assert.equal(view.jobs.length,0);
 assert.doesNotMatch(JSON.stringify(view),/Annen privat|Skal aldri|Egen testadresse|one-driver@example.com/);
 const otherOffer=local.offers.find(o=>o.driverId===two.id)!;
 const doWork=(body:unknown)=>work.POST(api('driver-work',driverCookie,body));
 assert.equal((await doWork({action:'respond',offerId:otherOffer.id,response:'accept'})).status,409);
 assert.equal((await doWork({action:'respond',offerId:view.offers[0].id,response:'accept',driverId:two.id})).status,400);
 assert.equal((await work.POST(api('driver-work',driverCookie,{action:'availability',available:true},'https://evil.example'))).status,403);
 const accepted=await doWork({action:'respond',offerId:view.offers[0].id,response:'accept'});
 assert.equal(accepted.status,200);
 const acceptedPayload=await accepted.json();assert.match(JSON.stringify(acceptedPayload),/Egen testadresse/);
 assert.doesNotMatch(JSON.stringify(acceptedPayload),/Annen privat/);
 const fetchOriginal=globalThis.fetch,lookups:string[]=[];
 globalThis.fetch=async(input)=>{
  lookups.push(String(input));
  return Response.json({properties:{meta:{updated_at:new Date(n-60_000).toISOString()},timeseries:[
   {time:new Date(n).toISOString(),data:{instant:{details:{air_temperature:-2.4}}}},
  ]}});
 };
 try{
  const wx=await temperature(jobA.id);
  assert.equal(wx.status,200);assert.match(wx.headers.get('cache-control')??'',/no-store/);
  assert.equal((await wx.json() as any).temperature.celsius,-2.4);
  assert.equal((await temperature(jobA.id)).status,200);
  assert.equal((await temperature(jobB.id)).status,404);
  assert.deepEqual(lookups,[`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${jobA.position!.lat.toFixed(2)}&lon=${jobA.position!.lon.toFixed(2)}`]);
 }finally{globalThis.fetch=fetchOriginal;}
 assert.equal((await doWork({action:'en_route',jobId:jobB.id})).status,409);
 assert.equal((await doWork({action:'en_route',jobId:jobA.id})).status,200);
 assert.equal((await doWork({action:'arrive',jobId:jobB.id})).status,409);
 const eta=await import('../app/api/driver-eta/route');
 const etaResponse=await eta.POST(api('driver-eta',driverCookie,{jobId:jobA.id,minutes:20,sendSms:false}));
 assert.equal(etaResponse.status,200);
 const etaAt=(await etaResponse.json() as {etaAt:number}).etaAt;
 assert.ok(etaAt>=n+20*60000);
 const mineHistory=await guestBookings.GET(historyRequest(guest)).then(r=>r.json()) as {bookings:{id:string;estimatedArrivalAt:number|null}[]};
 assert.equal(mineHistory.bookings.find(b=>b.id===form.id)?.estimatedArrivalAt,etaAt);
 assert.deepEqual(await guestBookings.GET(historyRequest(await guestCookie())).then(r=>r.json()),{bookings:[]});

 const receiptId=crypto.randomUUID();
 const premature=await doWork({action:'complete',jobId:jobA.id,receiptId});
 assert.equal(premature.status,409);assert.match(JSON.stringify(await premature.json()),/fremme/);
 const arrival=await doWork({action:'arrive',jobId:jobA.id});
 assert.equal(arrival.status,200);
 const arrivedAt=(await arrival.json() as {jobs:{arrivedAt:number}[]}).jobs[0].arrivedAt;
 assert.ok(arrivedAt>=n);
 const arrivedHistory=await guestBookings.GET(historyRequest(guest)).then(r=>r.json()) as {bookings:{id:string;status:string;estimatedArrivalAt:number|null}[]};
 assert.equal(arrivedHistory.bookings.find(b=>b.id===form.id)?.status,'arrived');
 assert.equal(arrivedHistory.bookings.find(b=>b.id===form.id)?.estimatedArrivalAt,null);
 const retry=await doWork({action:'arrive',jobId:jobA.id});
 assert.equal(retry.status,200);
 assert.equal((await retry.json() as {jobs:{arrivedAt:number}[]}).jobs[0].arrivedAt,arrivedAt);
 assert.equal((await readState()).state.events.filter(e=>e.jobId===jobA.id&&e.message.includes('registrert ankomst')).length,1);
 assert.equal((await doWork({action:'complete',jobId:jobA.id})).status,409);
 assert.equal((await doWork({action:'complete',jobId:jobA.id,note:'Arbeidet er ferdig.',receiptId})).status,200);
 assert.equal((await doWork({action:'complete',jobId:jobA.id,note:'Ikke overskriv.',receiptId})).status,200);
 const done=await work.GET(api('driver-work',driverCookie)).then(r=>r.json());
 assert.doesNotMatch(JSON.stringify(done),/Egen testadresse|Særskilt arbeidsbeskjed/);
 assert.equal((await temperature(jobA.id)).status,404);
 assert.equal((await readState()).state.jobs.find(j=>j.id===jobA.id)?.receipt?.note,'Arbeidet er ferdig.');
 assert.equal((await access.POST(api('driver-access',owner,{action:'revoke',driverId:one.id}))).status,200);
 assert.equal((await work.GET(api('driver-work',driverCookie))).status,401);
 assert.equal((await doWork({action:'availability',available:true})).status,401);
});

test('map temperatures are forecasts for the current hour only',async()=>{
 const {jobForecastGrid,temperatureNearNow}=await import('../lib/driver-weather');
 const now=Date.parse('2026-12-09T15:36:00Z');
 const t=(hours:number)=>new Date(now+hours*3600000).toISOString();
 const forecast=(updated:number,hour:number,celsius:number)=>({properties:{meta:{updated_at:t(updated)},timeseries:[
  {time:t(hour),data:{instant:{details:{air_temperature:celsius}}}}
 ]}});
 assert.deepEqual(jobForecastGrid({lat:59.79564,lon:9.83671}),{lat:'59.80',lon:'9.84'});
 assert.equal(jobForecastGrid({lat:0,lon:0}),null);
 assert.equal(temperatureNearNow(forecast(-2,-.25,0),now)?.celsius,0);
 assert.equal(temperatureNearNow(forecast(-7,0,4),now),null);
 assert.equal(temperatureNearNow(forecast(-2,3,4),now),null);
});
