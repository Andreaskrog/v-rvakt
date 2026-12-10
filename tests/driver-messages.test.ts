import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash,randomBytes} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';

const db=new DatabaseSync(':memory:');
for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort()) db.exec(readFileSync('drizzle/'+file,'utf8'));
class Statement {
 args:unknown[]=[];
 constructor(public sql:string){}
 bind(...args:unknown[]){this.args=args;return this;}
 async first(){return db.prepare(this.sql).get(...this.args as any[])??null;}
 async all(){return {results:db.prepare(this.sql).all(...this.args as any[])};}
 async run(){const r=db.prepare(this.sql).run(...this.args as any[]);return {meta:{changes:Number(r.changes)}};}
}
const env={DRIFT_SETUP_OWNER_EMAIL:"owner@example.com",DB:{prepare:(sql:string)=>new Statement(sql)}} as any;
(globalThis as any).__testEnv=env;
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
const digest=()=>randomBytes(32).toString('hex');
const now=Date.now(),own='own-job-1',other='other-job-1',cancelled='cancelled-job-1',old='old-job-1';
const one='one-driver',two='two-driver';
const forDriver=(id:string,email:string)=>{
 const t=digest(),g=digest();
 db.prepare("INSERT INTO driver_accounts (driver_id,username,status,generation,updated_at) VALUES(?,?,'active',?,?)").run(id,email,g,now);
 db.prepare('INSERT INTO driver_sessions VALUES(?,?,?,?)').run(hash(t),id,g,now+100000);
 return '__Host-vaervakt_sjafor='+t;
};
const owner=()=>{
 const t=digest(),g=digest();
 db.prepare("INSERT INTO drift_owner VALUES ('andreas2','owner@example.com',?,?,?)").run('a'.repeat(64),'a'.repeat(128),g);
 db.prepare("INSERT INTO drift_sessions VALUES (?,'andreas2',?,?)").run(hash(t),g,now+100000);
 return '__Host-vaervakt_drift='+t;
};
const api=(path:string,cookie='',method='GET',body?:unknown,origin='https://test.local')=>new Request('https://test.local/api/'+path,{method,headers:{cookie,origin,'content-type':'application/json'},...(body!==undefined?{body:JSON.stringify(body)}:{})});
const route=await import('../app/api/driver-messages/route');
const photos=await import('../app/api/driver-message-photo/route');
const {MESSAGE_WINDOW_MS}=await import('../lib/driver-messages-types');

test('text, deviation photo and reading flow are private, session-bound and owner-only',async()=>{
 const a=forDriver(one,'one@example.com'),b=forDriver(two,'two@example.com'),admin=owner();
 const otherCookie='__Host-vaervakt_kunde=fake-customer';
 const sample=readFileSync('tests/fixtures/receipt-photo.jpg'),photo=sample.toString('base64');
 db.prepare("INSERT INTO bookings (id,user_id,name,phone,email,address,postcode,place,service,property,size,timing,date,notes,status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
 .run('cancelled-booking','u','Test','12345678','','Test','3611','kongsberg','Brøyting','x','x','x','','','cancelled',now);
 const state={drivers:[{id:one,name:'Alfa',source:'manual'},{id:two,name:'Bravo',source:'manual'}],jobs:[
  {id:own,driverId:one,status:'en_route',bookingId:null},{id:other,driverId:two,status:'accepted',bookingId:null},
  {id:cancelled,driverId:one,status:'accepted',bookingId:'cancelled-booking'},{id:old,driverId:one,status:'completed',bookingId:null}
 ]};
 db.prepare('INSERT INTO dispatch_workspace VALUES (?,?,?,?)').run('main',0,JSON.stringify(state),now);

 const id=crypto.randomUUID();
 const form={id,jobId:own,body:'Sperret innkjørsel. Foto til Drift.',photo};
 const post=(cookie:string,value:unknown=form,origin?:string)=>route.POST(api('driver-messages',cookie,'POST',value,origin));
 for(const cookie of ['',admin,otherCookie])assert.equal((await post(cookie)).status,401);
 assert.equal((await post(a,form,'https://evil.invalid')).status,403);
 for(const jobId of [other,cancelled,old])assert.equal((await post(a,{...form,jobId})).status,409);
 assert.equal((await post(a,{...form,body:'',photo:null})).status,400);
 assert.equal((await post(a,{...form,photo:'A'.repeat(147004)})).status,400);
 const exif=Buffer.concat([sample.subarray(0,2),Buffer.from([255,225,0,8,69,120,105,102,0,0]),sample.subarray(2)]);
 assert.equal((await post(a,{...form,photo:exif.toString('base64')})).status,400);
 assert.equal((await post(a)).status,201);
 assert.equal((await post(a)).status,201);
 assert.equal((await post(a,{id:crypto.randomUUID(),jobId:null,body:'',photo})).status,201);
 const mine=await (await route.GET(api('driver-messages',a))).json() as any;
 assert.equal(mine.messages.length,2);
 assert.ok(mine.messages.some((m:any)=>m.jobId===own&&m.hasPhoto&&m.readAt===null));
 assert.doesNotMatch(JSON.stringify(mine),/jpeg_base64|driver_id|\/9j\//);
 const notMine=await (await route.GET(api('driver-messages',b))).json() as any;
 assert.equal(notMine.messages.length,0);
 assert.equal((await route.GET(api('driver-messages?view=drift',a))).status,401);
 assert.equal((await route.GET(api('driver-messages?view=drift&preview=1',a))).status,401);
 assert.equal((await route.GET(api('driver-messages',otherCookie))).status,401);
 const queue=await (await route.GET(api('driver-messages?view=drift',admin))).json() as any;
 assert.equal(queue.messages.length,2);
 assert.equal(queue.messages[0].driverName,'Alfa');
 assert.deepEqual(await (await route.GET(api('driver-messages?view=drift&summary=1',admin))).json(),{unread:2});
 assert.equal((await route.GET(api('driver-messages?view=drift&summary=1',a))).status,401);

 const driverPhoto='driver-message-photo?id='+id;
 const ownerPhoto='driver-message-photo?view=drift&id='+id;
 assert.equal((await photos.GET(api(driverPhoto,b))).status,404);
 assert.equal((await photos.GET(api(ownerPhoto,a))).status,401);
 assert.equal((await photos.GET(api(driverPhoto,otherCookie))).status,401);
 const image=await photos.GET(api(ownerPhoto,admin));
 assert.equal(image.status,200);
 assert.match(image.headers.get('cache-control')??'',/no-store/);
 assert.equal(image.headers.get('content-type'),'image/jpeg');
 assert.deepEqual(Buffer.from(await image.arrayBuffer()),sample);
 assert.equal((await photos.GET(api(driverPhoto,a))).status,200);
 assert.equal((await route.PATCH(api('driver-messages',b,'PATCH',{id}))).status,401);
 assert.equal((await route.PATCH(api('driver-messages',admin,'PATCH',{id},'https://evil.invalid'))).status,403);
 const marked=await route.PATCH(api('driver-messages',admin,'PATCH',{id}));
 assert.equal(marked.status,200);
 const payload=await marked.json();
 assert.deepEqual(await (await route.PATCH(api('driver-messages',admin,'PATCH',{id}))).json(),payload);
 assert.deepEqual(await (await route.GET(api('driver-messages?view=drift&summary=1',admin))).json(),{unread:1});
 db.prepare('UPDATE driver_messages SET created_at=? WHERE id=?').run(now-MESSAGE_WINDOW_MS-5000,id);
 assert.equal((await photos.GET(api(ownerPhoto,admin))).status,404);
 assert.equal((await route.PATCH(api('driver-messages',admin,'PATCH',{id}))).status,404);
 assert.equal((await post(b,{id:crypto.randomUUID(),jobId:null,body:'Bare tekst.',photo:null})).status,201);
 assert.equal(db.prepare('SELECT count(*) AS count FROM driver_messages WHERE id=?').get(id)?.count,0);
 db.prepare("UPDATE driver_accounts SET status='revoked' WHERE driver_id=?").run(one);
 assert.equal((await route.GET(api('driver-messages',a))).status,401);
 assert.equal((await photos.GET(api(driverPhoto,a))).status,401);
 for(let i=0;i<23;i++)assert.equal((await post(b,{id:crypto.randomUUID(),jobId:null,body:'Avvik',photo:null})).status,201);
 assert.equal((await post(b,{id:crypto.randomUUID(),jobId:null,body:'Avvik',photo:null})).status,409);
 const overview=(await (await route.GET(api('driver-messages?view=drift&preview=1',admin))).json() as any).messages;
 const full=(await (await route.GET(api('driver-messages?view=drift',admin))).json() as any).messages;
 assert.equal(overview.length,3);
 assert.deepEqual(overview,full.slice(0,3));
});
