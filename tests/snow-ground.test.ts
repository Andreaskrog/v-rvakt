import { test } from "node:test";
import assert from "node:assert/strict";
import { readGroundSnow, readGroundWater, SNOW_CELLS } from "../lib/snow-ground.ts";
const raw={Theme:"sd",NoDataValue:65535,X:198836,Y:6626654,StartDate:"04.12.2026 06:00:00",EndDate:"08.12.2026 06:00:00",Unit:"cm",TimeResolution:1440,Altitude:165,Data:[2,3,0,65535,-999]};
test("seNorge takes the latest valid date and distinguishes real zero from missing data",()=>{
  assert.deepEqual(SNOW_CELLS.kongsberg,[198836,6626654]);
  assert.deepEqual(SNOW_CELLS.drammen,[230609,6632637]);
  assert.deepEqual(SNOW_CELLS["ovre-eiker"],[214310,6636862]);
  assert.deepEqual(readGroundSnow(raw,"sd","2026-12-08"),{day:"2026-12-06",cm:0,altitudeM:165});
  assert.deepEqual(readGroundSnow(raw,"sd","2026-12-05"),{day:"2026-12-05",cm:3,altitudeM:165});
});
test("seNorge rejects wrong theme, units, malformed dates and all-missing values",()=>{
  assert.equal(readGroundSnow(raw,"sdfsw","2026-12-08"),null);
  assert.equal(readGroundSnow({...raw,Unit:"mm"},"sd","2026-12-08"),null);
  assert.equal(readGroundSnow({...raw,EndDate:"31.02.2026 06:00:00"},"sd","2026-12-08"),null);
  assert.equal(readGroundSnow({...raw,Data:[65535,65535,null,-1,65535]},"sd","2026-12-08"),null);
});
test("xGeo layers keep millimeters separate from modeled depth in centimeters",()=>{
 const water={...raw,Theme:"qtt",Unit:"mm",NoDataValue:255,Data:[1,0,255,255,255]};
 assert.deepEqual(readGroundWater(water,"qtt","2026-12-08"),{day:"2026-12-05",mm:0,altitudeM:165});
 assert.equal(readGroundWater({...water,Unit:"cm"},"qtt","2026-12-08"),null);
 assert.equal(readGroundSnow(water,"sd","2026-12-08"),null);
 assert.deepEqual(readGroundWater({...water,Theme:"swe",NoDataValue:65535,Data:[1,2,3,4,23]},"swe","2026-12-08"),{day:"2026-12-08",mm:23,altitudeM:165});
});
