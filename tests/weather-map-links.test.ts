import {test} from "node:test";
import assert from "node:assert/strict";
import {windyMapLinks} from "../lib/weather-map-links.ts";
test("all three external Windy maps use the selected weather place and different layers",()=>{
 const result=windyMapLinks(59.7385,9.48);
 assert.deepEqual(result.map(w=>new URL(w.href).origin),Array(3).fill("https://www.windy.com"));
 assert.deepEqual(result.map(w=>new URL(w.href).search),[
  "?wind,59.7385,9.4800,9","?radar,59.7385,9.4800,9","?snowAccu,59.7385,9.4800,9",
 ]);
});
