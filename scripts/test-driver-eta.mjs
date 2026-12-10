import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
const require = createRequire(import.meta.url);
const esbuild = require(require.resolve("esbuild",{paths:[require.resolve("wrangler/package.json")]}));
const output=".sites-runtime/tests/driver-eta.test.mjs";
await esbuild.build({entryPoints:["tests/driver-eta.test.ts"],bundle:true,platform:"node",format:"esm",outfile:output,
 plugins:[{name:"stub-worker",setup(b){
  b.onResolve({filter:/^cloudflare:workers$/},()=>({path:"env",namespace:"test"}));
  b.onLoad({filter:/.*/,namespace:"test"},()=>({contents:"export const env=globalThis.__etaTestEnv;",loader:"js"}));
 }}]});
execFileSync(process.execPath,["--test",output],{stdio:"inherit"});
