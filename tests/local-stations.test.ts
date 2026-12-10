import {test} from "node:test";
import assert from "node:assert/strict";
import {readLocalObservation} from "../lib/local-stations.ts";
import {stationsByDistance,ROAD_STATIONS} from "../lib/road-weather.ts";
const now=Date.parse("2026-12-08T22:35:00Z");
const e=(field:string,value:number|null,time="2026-12-08T21:00:00Z")=>({elementMeasurementTypeId:field,logIntervalId:1,timeMeasured:time,value});
test("LMT uses latest valid hour, won't combine different hours or invent zero",()=>{
  const raw=[e("TM",-8.81),e("FM2",.241),e("RR",0,"2026-12-08T20:00:00Z"),e("TM",null,"2026-12-08T22:00:00Z"),e("FM2",.3,"2026-12-08T23:00:00Z")];
  assert.deepEqual(readLocalObservation(raw,now),{measuredAt:"2026-12-08T21:00:00.000Z",air:-8.81,wind:.241,rain:null});
  assert.equal(readLocalObservation([e("RR",0)],now)?.rain,0);
});
test("invalid LMT sentinel and unexpected formats are discarded",()=>{
 for(const raw of [{records:[]},[e("TM",9999)],[e("FM2",-1)],[e("RR",null)],[e("NOT_A_FIELD",5)]])assert.equal(readLocalObservation(raw,now),null);
});
test("all nine road stations ordered by distance, closest when near their exact site",()=>{
  assert.equal(ROAD_STATIONS.length,9);
  assert.equal(stationsByDistance(59.702625,9.777627)[0].name,"E134 Darbu");
  assert.equal(stationsByDistance(60.03945,9.1672325)[0].name,"Fv. 40 Veggli");
  assert.equal(stationsByDistance(59.7439,10.2045)[0].name,"Fv. 319 Tangen Fjordpark");
  assert.equal(stationsByDistance(59.7708,9.9099)[0].name,"E134 Darbu");
  assert.equal(new Set(stationsByDistance(59.6686,9.6502).map(s=>s.id)).size,9);
});
