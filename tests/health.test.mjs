import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {readHealthFile} from "../dist/src/reader.js";
import {HealthXML,HealthCollector} from "../dist/src/health.js";
import {summarize,trendBuckets,sleepMetric} from "../dist/src/report.js";

const file=path=>readFile(new URL(path,import.meta.url));
const models=JSON.parse(await file("../dist/assets/models.json"));
const parse=content=>readHealthFile(new Blob([content]),models);
const fixture=await file("./fixtures/tiny.xml");
const zip=await file("./fixtures/tiny.zip");
const tiny=await parse(fixture);
const total=report=>summarize(report.days,report.first,report.last);
assert.deepEqual(await parse(zip),tiny);
assert.deepEqual(await parse(Buffer.from(fixture.toString(),"utf16le")),tiny);
const actual=total(tiny);
assert.deepEqual([actual.exercise/60,actual.sessions,actual.sleep/60,actual.nights,actual.bpm,actual.beats,actual.beatTime,actual.hrCount,actual.phone/60,actual.steps],
  [65,2,100,1,84,270,180,5,26,1680]);
assert.deepEqual(sleepMetric(actual.sleep),["1.7","小时"]);
assert.deepEqual(sleepMetric(1500),["25","分钟"]);
const xml='<?xml version="1.0"?><!DOCTYPE HealthData [<!ELEMENT HealthData ANY>]>'+fixture.toString().split("<HealthData")[1];
const streamFixture=xml.replace(']> locale=',']><HealthData locale=').replace('sourceVersion="11.5"','test="a>b" sourceVersion="11.5"');
for (const span of [1,7,239]) {
  const col=new HealthCollector(models),scanner=new HealthXML(col);
  for(let i=0;i<streamFixture.length;i+=span) scanner.push(streamFixture.slice(i,i+span));
  scanner.finish(); assert.deepEqual(col.finish(),tiny);
}
const fallbackNative=globalThis.DecompressionStream;
globalThis.DecompressionStream=undefined; globalThis.self=globalThis;
assert.deepEqual(await parse(zip),tiny);
globalThis.DecompressionStream=fallbackNative;
const badCRC=Buffer.from(zip);
const central=badCRC.indexOf(Buffer.from([0x50,0x4b,0x01,0x02]));
badCRC[central+16]^=255;
await assert.rejects(parse(badCRC),/ZIP/);
for (const corrupt of ["", "x", "<HealthData>", "<HealthData></HealthData>",zip.subarray(0,100)]) await assert.rejects(parse(corrupt));
const workout='<Workout workoutActivityType="HKWorkoutActivityTypeRunning" sourceName="测试手表" startDate="2026-02-01 23:40:00 +0800" endDate="2026-02-02 00:20:00 +0800"><WorkoutEvent type="HKWorkoutEventTypePause" date="2026-02-01 23:55:00 +0800"/><WorkoutEvent type="HKWorkoutEventTypeResume" date="2026-02-02 00:05:00 +0800"/></Workout>';
const info='<Record type="HKQuantityTypeIdentifierActiveEnergyBurned" sourceName="测试手表" device="hardware:Watch7,5,"/>';
const br=await parse("<HealthData>"+workout+info+"</HealthData>");
assert.deepEqual(br.devices.map(d=>d.name),["Apple Watch Ultra 2"]);
assert.deepEqual(br.days.map(d=>[d.sessions,d.exercise/60]),[[1,15],[0,15]]);
const pulse=(source,date,value)=>'<Record type="HKQuantityTypeIdentifierHeartRate" device="hardware:Watch7,5," sourceName="'+source+'" startDate="'+date+' +0800" value="'+value+'" unit="count/min"/>';
const hearts=pulse("A","2026-02-01 23:59:30",60)+pulse("A","2026-02-02 00:00:30",120)+pulse("B","2026-02-02 00:01:00",200);
const heartReport=await parse("<HealthData>"+hearts+"</HealthData>");
assert.deepEqual(heartReport.days.map(d=>[d.beatTime,d.beats]),[[30,37.5],[30,52.5]]);
const noon='<Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Watch" startDate="2026-02-01 11:50:00 +0800" endDate="2026-02-01 12:10:00 +0800" value="HKCategoryValueSleepAnalysisAsleepCore"/>';
const noonReport=total(await parse("<HealthData>"+noon+"</HealthData>"));
assert.deepEqual([noonReport.sleep,noonReport.nights],[1200,2]);
const expected=JSON.parse(await file("./fixtures/demo-expected.json"));
const demo=await parse(await file("../dist/assets/example.zip"));
const report=total(demo);
assert.deepEqual([report.sessions,report.exercise/60,report.sleep/60,report.hrCount,report.phone/60],
  [expected.totalWorkouts,expected.totalWorkoutMinutes,expected.totalSleepMinutes,expected.totalPulseReadings,16230]);
for(const d of demo.devices){
  const actual=summarize(d.days,demo.first,demo.last),want=expected.models[d.name];
  assert.deepEqual([actual.sessions,actual.exercise/60,actual.hrCount,actual.nights,actual.sleep/60,actual.phone/60,actual.phoneDays,actual.steps],
    [want.workouts,want.workoutMinutes,want.pulseReadings,want.sleepNights,want.sleepMinutes,want.phoneActivityMinutes,want.phoneDays,want.stepCount]);
  assert.ok(Math.abs(actual.km-want.distanceKm)<1e-6);
}
const months=trendBuckets(demo.days,demo.first,demo.last,"month");
assert.deepEqual(months.map(m=>m.seconds/60),Object.values(expected.months).map(m=>m.minutes));
assert.deepEqual(JSON.parse(JSON.stringify(demo)), JSON.parse(await file("../dist/assets/demo.json")));
console.log("Verified import, compression fallback, chunk boundaries, corruption, model attribution, overlap, paused workouts, heart sources, midnight splits, sleep noon split, per-device & monthly demo totals.");
