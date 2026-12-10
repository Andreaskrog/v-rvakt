import {writeFileSync} from "node:fs";
const input=process.env;
const stage=input.VAERVAKT_STAGE??"test";
const name=input.VAERVAKT_WORKER_NAME??"";
const id=input.VAERVAKT_D1_ID??"";
const database=input.VAERVAKT_D1_NAME??"";
const admin=input.VAERVAKT_DRIFT_USERNAME??"admin";
const aiModel=input.VAERVAKT_AI_MODEL;
if(!["test","production"].includes(stage)||!/^[a-z][a-z0-9-]{2,50}$/.test(name)||!/^[a-z][a-z0-9-]{2,50}$/.test(database)||
   !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)||id==="00000000-0000-4000-8000-000000000000"||
   !/^[a-z][a-z0-9._-]{2,40}$/.test(admin)||aiModel&&!/^@cf\/[a-z0-9._-]+\/[a-z0-9._-]+$/i.test(aiModel))
 throw new Error("Sett gyldige verdier for VAERVAKT_WORKER_NAME, VAERVAKT_D1_ID, VAERVAKT_D1_NAME og de valgfrie variablene.");
const config={name,main:"./worker/index.ts",compatibility_date:"2026-05-15",compatibility_flags:["nodejs_compat"],workers_dev:false,preview_urls:false,
 d1_databases:[{binding:"DB",database_name:database,database_id:id,migrations_dir:"drizzle"}],
 vars:{VAERVAKT_STAGE:stage,VAERVAKT_DRIFT_USERNAME:admin,...(aiModel?{VAERVAKT_AI_MODEL:aiModel}:{})},
 ...(aiModel?{ai:{binding:"AI"}}:{})};
writeFileSync("wrangler.release.json",JSON.stringify(config,null,2)+"\n",{mode:0o600});
console.log("Skrev wrangler.release.json. Ingen konto, database eller nettside er endret.");
