import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {readFileSync,readdirSync} from "node:fs";
import {resolve} from "node:path";
const require=createRequire(import.meta.url);
const {Miniflare}=createRequire(require.resolve("wrangler/package.json"))("miniflare");
const cfg=JSON.parse(readFileSync("dist/server/wrangler.json","utf8"));
const server=resolve("dist/server");
const modules=[cfg.main,...readdirSync(server,{recursive:true}).filter(p=>p.endsWith(".js")&&p!==cfg.main)]
  .map(p=>({type:"ESModule",path:resolve(server,p)}));
const origin="https://vaervakt.test";
const owner="fiktiv-eier@example.invalid", token="e".repeat(64);
const cookie="__Host-vaervakt_drift="+token;
const mf=new Miniflare({modules,modulesRoot:server,compatibilityDate:cfg.compatibility_date,compatibilityFlags:cfg.compatibility_flags,
 d1Databases:{DB:"blank-test-db"},bindings:{VAERVAKT_STAGE:"test",DRIFT_SETUP_OWNER_EMAIL:owner},
 assets:{directory:resolve(server,cfg.assets.directory),routerConfig:{invoke_user_worker_ahead_of_assets:true,has_user_worker:true}}});
const api="/api/drift-editor";
const header={cookie,"content-type":"application/json",origin};
const get=(path,headers={})=>mf.dispatchFetch(origin+path,{headers,redirect:"manual"});
const post=(data,headers=header)=>mf.dispatchFetch(origin+api,{method:"POST",headers,body:JSON.stringify(data)});
try{
 const db=await mf.getD1Database("DB");
 for(const file of readdirSync("drizzle").filter(p=>p.endsWith(".sql")).sort()){
   const sql=readFileSync(resolve("drizzle",file),"utf8");
   try{await db.exec(sql.replace(/--> statement-breakpoint/g," ").split("\n").map(l=>l.trim()).filter(l=>!l.startsWith("--")).join(" "));}
   catch(err){throw new Error("Migration failed: "+file+" "+err.message);}
 }
 const site=await get("/");
 assert.equal(site.status,200);
 assert.match(site.headers.get("X-Robots-Tag"),/noindex/);
 assert.match(await site.text(),/Været samlet/);
 for(const route of ["/drift","/sjafor"])assert.equal((await get(route)).status,200);
 assert.ok([302,303,307,308].includes((await get("/drift/redaktor")).status),"anonymous editor page redirect");
 assert.equal((await get(api)).status,401);
 const draft={headline:"Fiktiv test av ny forside",description:"Dette er isolerte testdata.",showStations:false,showRoadWeather:true};
 assert.equal((await post({action:"publish",base:0,confirmed:true,content:draft},{"content-type":"application/json",origin})).status,401);
 assert.equal((await post({action:"publish",base:0,confirmed:true,content:draft},{...header,origin:"https://other.invalid"})).status,403);
 // Seed a fictitious owner session in this ephemeral database; no production login is used.
 await db.prepare("INSERT INTO drift_owner (username,email,salt,verifier,generation) VALUES (?,?,?,?,?)").bind("admin",owner,"test","test","generation-test").run();
 await db.prepare("INSERT INTO drift_sessions (digest,username,generation,expires) VALUES (?,?,?,?)")
  .bind(createHash("sha256").update(token).digest("hex"),"admin","generation-test",Date.now()+60_000).run();
 const ownerPage=await get("/drift/redaktor",{cookie});assert.equal(ownerPage.status,200);assert.match(await ownerPage.text(),/Nettredaktør/);
 const state=await (await get(api,{cookie})).json();
 assert.equal(state.versions[0].id,0);assert.equal(state.aiReady,false);
 assert.equal((await post({action:"suggest",prompt:"Gjør det kort",content:draft})).status,503);
 assert.equal((await post({action:"publish",base:0,confirmed:true,content:{...draft,price:9}})).status,400);
 assert.equal((await post({action:"publish",base:0,confirmed:true,content:{...draft,description:"Brøytegrense 8 cm"}})).status,400);
 assert.equal((await post({action:"publish",base:0,confirmed:false,content:draft})).status,400);
 assert.doesNotMatch(await (await get("/")).text(),/Fiktiv test av ny forside/);
 const success=await post({action:"publish",base:0,confirmed:true,content:draft});
 assert.equal(success.status,200,await success.clone().text());
 assert.equal((await success.json()).id,1);
 assert.match(await (await get("/")).text(),/Fiktiv test av ny forside/);
 assert.equal((await post({action:"publish",base:0,confirmed:true,content:draft})).status,409);
 const history=await (await get(api,{cookie})).json();assert.deepEqual(history.versions.map(v=>v.id),[1,0]);
 const restore=await post({action:"publish",base:1,confirmed:true,content:history.versions[1].content});
 assert.equal(restore.status,200,await restore.clone().text());assert.equal((await restore.json()).id,2);
 assert.match(await (await get("/")).text(),/Været samlet/);
 console.log("OK: ny database, offentlig forside og portaler, eiergrense, separat publisering, versjonskonflikt og gjenoppretting. Ingen ekte data brukt.");
}finally{await mf.dispose();}
