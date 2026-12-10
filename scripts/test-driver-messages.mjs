import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
const require=createRequire(import.meta.url);
const esbuild=require(require.resolve('esbuild',{paths:[require.resolve('wrangler/package.json')]}));
await esbuild.build({entryPoints:['tests/driver-messages.test.ts'],bundle:true,platform:'node',format:'esm',outfile:'.sites-runtime/tests/driver-messages.test.mjs',plugins:[{name:'test-env',setup(build){build.onResolve({filter:/^cloudflare:workers$/},()=>({path:'env',namespace:'test'}));build.onResolve({filter:/chatgpt-auth$/},()=>({path:'auth',namespace:'test'}));build.onLoad({filter:/.*/,namespace:'test'},args=>({contents:args.path==='env'?'export const env=globalThis.__testEnv;export const waitUntil=p=>void p.catch(()=>{});':'export async function getChatGPTUser(){return globalThis.__testUser;}',loader:'js'}));}}]});
execFileSync(process.execPath,['--test','.sites-runtime/tests/driver-messages.test.mjs'],{stdio:'inherit'});
