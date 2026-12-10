import vinext from "vinext";
import {defineConfig} from "vite";
import {cloudflare} from "@cloudflare/vite-plugin";
import {readFileSync} from "node:fs";
const config=JSON.parse(readFileSync(process.env.VAERVAKT_WRANGLER??"wrangler.local.json","utf8"));
export default defineConfig({
 plugins:[vinext(),cloudflare({config,inspectorPort:false,viteEnvironment:{name:"rsc",childEnvironments:["ssr"]}})]
});
