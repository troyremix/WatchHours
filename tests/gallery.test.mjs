import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,stat} from "node:fs/promises";
import {summarize,fillRoundedRect} from "../dist/src/report.js";
import {coverModels,shortModel,productLayout,calendarDots,photoURL} from "../dist/src/gallery.js";
const root=new URL("../dist/",import.meta.url);
const readJSON=async name=>JSON.parse(await readFile(new URL(name,root),"utf8"));
const [catalog,models,report]=await Promise.all(["assets/devices/catalog.json","assets/models.json","assets/demo.json"].map(readJSON));
assert.deepEqual(new Set(Object.keys(catalog)),new Set(Object.values(models)));
assert.equal(new Set(Object.values(catalog).map(p=>p.file)).size,72);
for (const [name,art] of Object.entries(catalog)) {
  assert.ok((await stat(new URL("assets/devices/"+art.file,root))).size>1000,name);
  assert.match(new URL(art.source).hostname,/(^|\.)apple\.com$/);
  assert.match(new URL(art.asset).hostname,/(^|\.)(apple\.com|cdn-apple\.com)$/);
  const url=new URL(photoURL(art));
  assert.equal(url.pathname.split("/").at(-1),art.file);
  if (art.revision) {
    const bytes=await readFile(new URL("assets/devices/"+art.file,root));
    assert.equal(art.revision,createHash("sha256").update(bytes).digest("hex").slice(0,10),name);
    assert.equal(url.searchParams.get("v"),art.revision);
  }
}
const totals=new Map(report.devices.map(d=>[d.name,summarize(d.days,report.first,report.last)]));
const overview=coverModels(report.devices,totals,"",false,catalog);
assert.deepEqual(overview.map(x=>x.name),["Apple Watch Ultra 2","Apple Watch Series 9","Apple Watch Series 7"]);
for(const d of report.devices) {
  const chosen=coverModels(report.devices,totals,d.name,d.family==="phone",catalog);
  assert.deepEqual(chosen.map(p=>p.file),[catalog[d.name].file]);
}
assert.equal(coverModels([{name:"Watch99,99",family:"watch"}],new Map(),"Watch99,99",false,catalog).length,0);
const zeroRange=new Map(report.devices.map(d=>[d.name,summarize(d.days,report.last+1,report.last+1)]));
assert.equal(coverModels(report.devices,zeroRange,"",false,catalog).length,0);
assert.equal(coverModels(report.devices,totals,"",true,catalog).length,2);
assert.deepEqual(calendarDots([{day:7},{day:9}],7,10),[true,false,true,false]);
assert.equal(shortModel("Apple Watch SE (2nd generation)"),"SE （第 2 代）");
for(const n of [1,2,3]) assert.equal(productLayout(n).length,n);
// A context without roundRect must still draw sparklines and poster corners.
const corners=[];
let fills=0;
const olderContext={
  beginPath(){}, moveTo(){}, closePath(){},
  arcTo(...args){corners.push(args);},
  fill(){fills++;}
};
fillRoundedRect(olderContext,2,3,4,6,10);
assert.deepEqual(corners,[[6,3,6,9,2],[6,9,2,9,2],[2,9,2,3,2],[2,3,6,3,2]]);
assert.equal(fills,1);
console.log("72 model-specific photos validated. Model selection, discovery, source URLs, device family, missing artwork and date filtering passed.");
