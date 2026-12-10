import { test } from "node:test";
import assert from "node:assert/strict";
import { isOldRoadObservation, readMeheia, readRoadStation } from "../lib/road-weather.ts";

const now = Date.parse("2026-12-05T16:20:00Z");
const record = (props: Record<string, unknown> = {}) => ({
  properties: {
    referenceId: "629005",
    measurementTime: "2026-12-05T17:10:00+0100",
    airTemperature: "2.7",
    roadSurfaceTemperature: "-1.9",
    ...props,
  },
});

test("keeps separate observed air and pavement temperatures, converts local timestamp", () => {
  assert.deepEqual(readMeheia({ features: [record()] }, now), {
    measuredAt: "2026-12-05T16:10:00.000Z", airTemperature: 2.7, roadTemperature: -1.9,
  });
});
test("uses newest valid record for this station only", () => {
  const data = { features: [
    record({ referenceId: "123", airTemperature: "55" }),
    record({ measurementTime: "2026-12-05T17:00:00+0100" }),
    record({ measurementTime: "2026-12-05T17:50:00+0100" }),
    record({ measurementTime: "2026-12-05T17:19:00+0100", airTemperature: "0", roadSurfaceTemperature: "" }),
  ] };
  assert.deepEqual(readMeheia(data, now), { measuredAt: "2026-12-05T16:19:00.000Z", airTemperature: 0, roadTemperature: null });
});
test("does not invent data for missing, invalid or unrelated records", () => {
  for (const raw of [null, {}, { features: [] }, { features: [record({ referenceId: "0" })] }, { features: [record({ measurementTime: "invalid" })] }]) {
    assert.equal(readMeheia(raw, now), null);
  }
  const obs = readMeheia({ features: [record({ airTemperature: null, roadSurfaceTemperature: "-999" })] }, now);
  assert.equal(obs?.airTemperature, null);
  assert.equal(obs?.roadTemperature, null);
});
test("marks readings stale from actual observation time", () => {
  const obs = readMeheia({ features: [record()] }, now)!;
  assert.equal(isOldRoadObservation(obs, now), false);
  assert.equal(isOldRoadObservation(obs, Date.parse("2026-12-05T16:40:00Z")), true);
});
test("independent road stations keep their own measurements and missing pavement stays null",()=>{
  const items={features:[record(),record({referenceId:"629024",airTemperature:"-4.6",roadSurfaceTemperature:undefined}),
    record({referenceId:"629026",airTemperature:"-7.6",roadSurfaceTemperature:"-8.1"})]};
  assert.equal(readRoadStation(items,"629024",now)?.roadTemperature,null);
  assert.equal(readRoadStation(items,"629024",now)?.airTemperature,-4.6);
  assert.equal(readRoadStation(items,"629026",now)?.roadTemperature,-8.1);
  assert.equal(readMeheia(items,now)?.roadTemperature,-1.9);
});
