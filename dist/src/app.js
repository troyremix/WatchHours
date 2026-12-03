import {summarize,trendBuckets,sparkValues,sparkline,renderIcons,isoDay,shortDay,parseDay,numeric,hours,duration,sleepMetric,sportName,sportColors} from "./report.js?v=3";
import {posterBlob} from "./poster.js?v=3";
import {paletteFor,shortModel,photoURL,coverModels,productLayout,calendarDots} from "./gallery.js?v=3";

const $=id=>document.getElementById(id);
const make=(tag,cls,content)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(content!=null)node.textContent=content;return node;};
const icon=name=>{const el=make("i");el.dataset.icon=name;return el;};
const familyNames={watch:"手表",phone:"iPhone",other:"其他"};
const compactScreen=matchMedia("(max-width: 760px), (max-width: 960px) and (pointer: coarse), (max-width: 960px) and (max-height: 500px)");
let report, demoReport, modelRequest, demo=true, scope="", from=0, to=0, preset="all", family="watch", scale="month";
let summary, allDevicesSummary, deviceTotals=new Map(), chartItems=[], activeBar=-1, shareTheme="light", shareRatio="portrait";
let catalog={}, cover=[], studioKey="";
let posterURL=null, posterFile=null, posterRun=0, readRun=0, reading=false, worker=null, toastTimer;
let dialogScrollY=null;
const selected=()=>report?.devices.find(d=>d.name===scope);
function phoneView() {
  if (scope) return selected()?.family==="phone";
  return Boolean(report?.devices.length && report.devices.every(d=>d.family==="phone"));
}

async function jsonAsset(name) {
  const res=await fetch(new URL("../assets/"+name,import.meta.url));
  if (!res.ok) throw Error("无法读取网站资源，请刷新页面重试。");
  return res.json();
}
function notice(message) {
  $("toast").textContent=message;$("toast").hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").hidden=true,3200);
}
function releaseDialogScroll() {
  if (dialogScrollY===null || document.querySelector("dialog[open]")) return;
  const top=dialogScrollY;
  dialogScrollY=null;
  document.documentElement.classList.remove("dialog-locked");
  document.body.style.removeProperty("--dialog-offset");
  window.scrollTo({top,behavior:"instant"});
}
function openDialog(name) {
  const next=$("dialog-"+name);
  const old=document.querySelector("dialog[open]");
  if (old===next) return;
  if(old) {
    if(old.id==="dialog-import" && reading) stopRead();
    old.close();
  }
  if (compactScreen.matches && dialogScrollY===null) {
    dialogScrollY=window.scrollY;
    document.body.style.setProperty("--dialog-offset",-dialogScrollY+"px");
    document.documentElement.classList.add("dialog-locked");
  }
  next.showModal();
  next.scrollTop=0;
  renderIcons(next);
}
function closeDialog() {
  const dialog=document.querySelector("dialog[open]");
  if(dialog?.id==="dialog-import" && reading) stopRead();
  dialog?.close();
  releaseDialogScroll();
}
for(const dialog of document.querySelectorAll("dialog")) {
  dialog.addEventListener("close",releaseDialogScroll);
  dialog.addEventListener("click",e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)closeDialog();
  });
  dialog.addEventListener("cancel",()=>{if(dialog.id==="dialog-import" && reading)stopRead();});
}
function setNav(name) {
  document.querySelectorAll("[data-nav]").forEach(b=>{
    const current=b.dataset.nav===name;b.classList.toggle("nav-active",current);
    if(current)b.setAttribute("aria-current","location");else b.removeAttribute("aria-current");
  });
}
function showScopeOptions() {
  const select=$("scope"),tabs=$("family-switch");
  tabs.replaceChildren();
  select.replaceChildren(new Option("全部设备",""));
  for(const f of ["watch","phone","other"]) {
    const devices=report.devices.filter(d=>d.family===f);
    if(!devices.length)continue;
    const tab=make("button","",familyNames[f]);tab.dataset.family=f;tabs.append(tab);
    const group=make("optgroup");group.label=familyNames[f];
    for(const dev of devices)group.append(new Option(dev.name,dev.name));
    select.append(group);
  }
}
function loadReport(data,isDemo) {
  report=data;demo=isDemo;scope="";from=data.first;to=data.last;preset="all";
  family=["watch","phone","other"].find(f=>data.devices.some(d=>d.family===f)) || "other";
  showScopeOptions();activeBar=-1;studioKey="";refreshRange();
}
function refreshRange() {
  deviceTotals=new Map(report.devices.map(d=>[d.name,summarize(d.days,from,to)]));
  allDevicesSummary=summarize(report.days,from,to);
  refresh();
}
function refresh(keepDeviceList=false) {
  if(!report)return;
  const device=selected(), phone=phoneView();
  summary=device?deviceTotals.get(scope):allDevicesSummary;
  $("source-badge").textContent=demo?"示例数据":"本机数据";
  $("source-badge").classList.toggle("real",!demo);$("back-demo").hidden=demo;
  $("period-label").textContent=shortDay(from)+" — "+shortDay(to);
  $("period-button").querySelector("span").textContent={all:"全部时间","365":"近一年","90":"近 90 天","30":"近 30 天",custom:"自选时间"}[preset];
  $("scope").value=scope;$("scope-label").textContent=scope || "全部设备";
  $("device-view-report").hidden=!scope;
  $("cover-reset").hidden=!scope;
  const watchers=report.devices.filter(d=>d.family==="watch" && deviceTotals.get(d.name).days.length).length;
  const phones=report.devices.filter(d=>d.family==="phone" && deviceTotals.get(d.name).days.length).length;
  $("scope-meta").textContent=[watchers?watchers+" 款手表":"",phones?phones+" 款 iPhone":""].filter(Boolean).join(" · ") || "所选时段的设备";
  $("cover-name").textContent=device ? shortModel(device.name) : phone ? "随身时光" : "腕上时光";
  $("cover-name").classList.toggle("model-title",Boolean(device));
  $("hero-title").textContent=phone?"活动记录时长":"累计运动时长";
  const minutes=Math.round((phone?summary.phone:summary.exercise)/60);
  const hero=$("hero-number");
  hero.replaceChildren(make("span","",numeric(Math.floor(minutes/60))),make("small","","h"),make("span","",String(minutes%60).padStart(2,"0")),make("small","","m"));
  hero.setAttribute("aria-label",duration(minutes*60));
  renderStudio(phone);
  const matrix=phone?[
    ["training","有记录的日期",numeric(summary.phoneDays),"天","来自所选手机的活动样本","calendar"],
    ["heart","记录步数",numeric(summary.steps),"步","按所选手机型号汇总","steps"],
    ["sleep","步行跑步距离",hours(summary.km*3600),"公里","来自步行与跑步距离记录","activity"]
  ]:[
    ["training","训练次数",numeric(summary.sessions),"次",summary.trainingDays+" 个有运动记录的日子","activity"],
    ["heart","平均心率",summary.bpm==null?"—":numeric(summary.bpm),"次/分",summary.hrCount?numeric(summary.hrMin)+"–"+numeric(summary.hrMax)+" 次/分 · 记录范围":"该范围内暂无心率记录","heart"],
    ["sleep","累计睡眠",...sleepMetric(summary.sleep),summary.nights?"共记录 "+numeric(summary.nights)+" 晚睡眠":"该范围内暂无睡眠记录","moon"]
  ];
  for(const [key,title,value,unit,foot,glyph] of matrix) {
    $("metric-title-"+key).textContent=title;
    const metric=$("metric-"+key);
    if (phone && key==="heart" && summary.steps>=1000000) {
      const compact=new Intl.NumberFormat("zh-CN",{notation:"compact",maximumFractionDigits:1}).format(summary.steps);
      metric.replaceChildren(make("span","wide-count",value),make("span","small-count",compact),make("small","",unit));
    } else metric.replaceChildren(document.createTextNode(value),make("small","",unit));
    $("foot-"+key).textContent=foot;
    const b=document.querySelector('[data-metric="'+key+'"]');
    b.setAttribute("aria-label",title+" "+value+" "+unit+"，查看统计详情");
    b.querySelector("i").dataset.icon=glyph;
  }
  paintSparks();drawTrend();
  if (keepDeviceList) updateDeviceSelection(); else drawDevices();
  drawDetails();renderIcons();
}
function paintSparks() {
  if(!summary)return;
  const keys=phoneView()?["phone","steps","km"]:["sessions","hr","sleep"];
  ["training","heart","sleep"].forEach((id,i)=>sparkline($("spark-"+id),sparkValues(summary.days,from,to,keys[i]),["#4f7d67","#b65f76","#7573a6"][i],i===0));
}
function renderStudio(phone) {
  cover=coverModels(report.devices,deviceTotals,scope,phone,catalog);
  const theme=paletteFor(scope,phone);
  ["--studio-paper","--studio-glow","--accent"].forEach((prop,i)=>document.documentElement.style.setProperty(prop,theme[i]));
  const key=[scope,phone,cover.map(p=>p.name).join("|"),cover.length?"":from+"/"+to].join(";");
  if (studioKey===key) return;
  studioKey=key;
  const stage=$("product-deck");
  stage.replaceChildren();
  $("studio").classList.toggle("no-photo",!cover.length);
  if (!cover.length) {
    const dots=make("div","record-dots");
    for (const active of calendarDots(summary.days,from,to)) dots.append(make("i",active?"on":""));
    dots.setAttribute("aria-hidden","true");
    const note=make("div","record-caption");
    note.append(make("strong","",numeric(summary.days.length)),make("span","","个有记录的日期"));
    stage.append(dots,note);
    $("studio-caption").textContent="记录日历 · "+(scope || "全部设备");
    return;
  }
  const layout=productLayout(cover.length,phone);
  for (const [i,entry] of cover.entries()) {
    const pos=layout[i],layer=make("button","studio-product");
    layer.type="button";
    if(scope) layer.dataset.zoom=entry.name; else layer.dataset.device=entry.name;
    layer.setAttribute("aria-label",scope?"查看 "+entry.name+" 产品大图":"查看 "+entry.name+" 的报告");
    layer.title=scope?"查看产品大图":entry.name;
    layer.style.left=pos.x*100+"%";layer.style.top=pos.y*100+"%";
    layer.style.width=pos.w*100+"%";layer.style.height=pos.h*100+"%";
    layer.style.setProperty("--rotate",pos.angle+"deg");layer.style.zIndex=pos.z;
    const img=make("img");
    img.alt=entry.name;img.src=photoURL(entry);img.draggable=false;img.fetchPriority=i===0?"high":"auto";
    layer.append(img);stage.append(layer);
  }
  const caption=cover.length===1?cover[0].name:[cover[2],cover[0],cover[1]].filter(Boolean).map(e=>shortModel(e.name)).join("  /  ");
  $("studio-caption").textContent=caption;
}
if("ResizeObserver" in window) new ResizeObserver(paintSparks).observe(document.querySelector(".metrics"));
function axisTop(val) {
  if(val<=0)return 3;
  const p=10**Math.floor(Math.log10(val));
  return ([1,1.5,2,3,4,5,6,8,10].find(v=>v*p>=val) || 10)*p;
}
function drawTrend() {
  const phone=phoneView();
  $("trend-title").textContent=phone?"活动记录趋势":"运动趋势";
  $("chart-unit").textContent=(phone?"活动记录":"运动时长")+" · 小时";
  for(const b of document.querySelectorAll("[data-scale]")) {
    const on=b.dataset.scale===scale;b.classList.toggle("chosen",on);b.setAttribute("aria-pressed",String(on));
  }
  chartItems=trendBuckets(summary.days,from,to,scale,phone?"phone":"exercise");
  const caption=scale==="week"?"周":"月";
  $("chart-caption").textContent="按"+caption+"查看 · "+shortDay(chartItems[0].start).slice(2)+" – "+shortDay(chartItems.at(-1).end).slice(2);
  const peak=Math.max(...chartItems.map(b=>b.seconds)), top=axisTop(peak/3600);
  const axis=make("div","y-axis");
  for(let i=3;i>=0;i--)axis.append(make("span","",Number((top*i/3).toFixed(1)).toString()));
  const columns=make("div",chartItems.length>7?"plot-columns dense":"plot-columns");
  const grid=make("div","plot-grid");grid.setAttribute("aria-hidden","true");
  for(let i=0;i<4;i++)grid.append(make("i"));
  columns.append(grid);
  chartItems.forEach((item,i)=>{
    const b=make("button","plot-column"+(item.seconds>0 && item.seconds===peak?" peak":""));
    b.dataset.bucket=i;b.setAttribute("aria-label",item.full+"，"+duration(item.seconds));
    const well=make("span","bar-well"), bar=make("span","chart-bar"+(item.seconds?"":" bar-empty"));
    bar.style.height=Math.max(.5,item.seconds/3600/top*100)+"%";
    well.append(bar);b.append(well,make("span","x-label",item.label));columns.append(b);
    b.addEventListener("pointerenter",event=>{if(event.pointerType==="mouse")markBar(i);});
    b.addEventListener("focus",()=>{if(b.matches(":focus-visible"))markBar(i);});
  });
  $("trend-chart").replaceChildren(axis,columns);
  markBar(activeBar>=0 && activeBar<chartItems.length?activeBar:chartItems.findIndex(b=>b.seconds===peak));
}
function markBar(index) {
  if(index<0 || !chartItems[index])return;
  activeBar=index;const item=chartItems[index];
  $("chart-readout").textContent=item.label+" · "+duration(item.seconds);
  document.querySelectorAll("[data-bucket]").forEach((b,i)=>b.setAttribute("aria-pressed",String(i===index)));
}
function chooseDevice(name) {
  const previousFamily=family;
  scope=name;family=selected()?.family || family;activeBar=-1;
  refresh(family===previousFamily);
}
function updateDeviceSelection() {
  for (const button of $("device-list").children) {
    const active=button.dataset.device===scope;
    button.setAttribute("aria-pressed",String(active));
    button.classList.toggle("selected",active);
    button.querySelector(".select-mark").textContent=active?"✓":"+";
  }
}
function drawDevices() {
  const list=$("device-list");list.replaceChildren();
  for(const tab of $("family-switch").children) {
    const active=tab.dataset.family===family;
    tab.classList.toggle("chosen",active);tab.setAttribute("aria-pressed",String(active));
  }
  const data=report.devices.filter(d=>d.family===family)
    .map(d=>({d,value:deviceTotals.get(d.name)[family==="phone"?"phone":"exercise"],records:deviceTotals.get(d.name).days.length}))
    .sort((a,b)=>b.value-a.value || b.records-a.records || a.d.name.localeCompare(b.d.name));
  for(const {d,value} of data) {
    const b=make("button","device-row");
    b.dataset.device=d.name;
    b.setAttribute("aria-label",d.name+"，"+(family==="phone"?"活动记录":"运动时长")+duration(value)+"，筛选报告");
    const entry=catalog[d.name], box=make("span","device-photo");
    const palette=paletteFor(d.name,d.family==="phone");
    b.style.setProperty("--card-tone",palette[0]);b.style.setProperty("--card-accent",palette[2]);
    if (entry) {
      const img=make("img");img.src=photoURL(entry);img.alt="";img.loading="lazy";img.decoding="async";
      box.append(img);
    } else {
      box.classList.add("no-image");
      box.append(make("span","",numeric(deviceTotals.get(d.name).days.length)),make("small","","记录日"));
    }
    const inner=make("span","device-inner");
    const label=d.family==="watch" && d.name.startsWith("Apple Watch ")?"Apple Watch":d.family==="phone"?"活动记录":"记录来源";
    inner.append(make("span","device-kind",label),make("span","device-name",shortModel(d.name)),make("span","device-hours",duration(value)));
    const pick=make("span","select-mark");pick.setAttribute("aria-hidden","true");
    b.append(box,inner,pick);list.append(b);
  }
  updateDeviceSelection();
}
function artworkDialog() {
  const list=$("art-sources");list.replaceChildren();
  for (const d of report?.devices || []) {
    const entry=catalog[d.name];if (!entry) continue;
    const link=make("a","art-source"), name=make("strong","",d.name);
    link.href=entry.source;link.target="_blank";link.rel="noreferrer";
    link.append(name,make("small","",entry.finish || "Apple 官方产品图"));list.append(link);
  }
  if(!list.children.length) list.append(make("p","metric-note","当前报告中没有匹配的产品图。"));
  openDialog("art");
}
function productDialog(name) {
  const item=catalog[name];
  if (!item) return;
  $("product-title").textContent=name;
  $("product-photo").src=photoURL(item);$("product-photo").alt=name;
  $("product-finish").textContent=item.finish ? "官方示例搭配 · "+item.finish : "Apple 官方产品图";
  $("product-source").href=item.source;
  openDialog("product");
}
function facts(container,rows) {
  container.replaceChildren();
  for(const [name,value] of rows) {
    const row=make("div","fact");row.append(make("span","",name),make("strong","",value));container.append(row);
  }
}
function drawDetails() {
  const phone=phoneView(), sports=$("sports");sports.replaceChildren();
  $("breakdown-title").textContent=phone?"手机活动记录":"运动项目";
  $("breakdown-desc").textContent=phone?"按手机传感器写入的步行数据汇总":"各项运动占累计时长的比例";
  if(phone){
    facts(sports,[["活动记录时长",duration(summary.phone)],["有记录的日期",numeric(summary.phoneDays)+" 天"],["记录步数",numeric(summary.steps)+" 步"],["步行跑步距离",hours(summary.km*3600)+" 公里"]]);
  }else{
    const entries=Object.entries(summary.sports).filter(([,t])=>t>0).sort((a,b)=>b[1]-a[1]);
    if (!entries.length)sports.append(make("p","empty","所选范围内没有训练记录。"));
    else{
      const strip=make("div","sport-strip"), labels=make("div","sport-list");
      entries.forEach(([kind,sec],i)=>{
        const clr=sportColors[Math.min(i,sportColors.length-1)],p=sec/summary.exercise*100;
        const s=make("span");s.style.background=clr;s.style.flex=String(sec);s.title=sportName(kind)+" "+p.toFixed(1)+"%";strip.append(s);
        const row=make("div","sport-row"),dot=make("i");dot.style.background=clr;
        row.append(dot,make("span","",sportName(kind)),make("strong","",hours(sec)+" h"));labels.append(row);
      });sports.append(strip,labels);
    }
  }
  $("detail-title").textContent=phone?"记录范围":"健康记录";
  $("detail-caption").textContent=phone?"已选择的 iPhone 型号":"当前设备与时间范围";
  const phoneDays=phone?summary.days.filter(d=>d.phone!=null):[];
  const rows=phone?[
    ["设备型号",scope || "全部 iPhone"],["首个记录日",phoneDays.length?shortDay(phoneDays[0].day):"—"],["最近记录日",phoneDays.length?shortDay(phoneDays.at(-1).day):"—"],["日均记录距离",summary.phoneDays?(summary.km/summary.phoneDays).toFixed(2)+" 公里":"—"]
  ]:[
    ["有效心率读数",numeric(summary.hrCount)+" 条"],["连续采样内估算心跳",summary.beatTime?("≈ "+numeric(summary.beats)+" 次"):"—"],
    ["心跳估算覆盖",summary.beatTime?duration(summary.beatTime):"—"],["每个记录夜平均睡眠",summary.nights?duration(summary.sleep/summary.nights):"—"]
  ];
  facts($("health-facts"),rows);
}
function metricDetail(key) {
  if(!summary)return;
  $("metric-dialog-title").textContent=$("metric-title-"+key).textContent;
  $("metric-dialog-sub").textContent=(scope || "全部设备")+" · "+shortDay(from)+" — "+shortDay(to);
  let rows,note;
  if(phoneView()){
    rows=[["活动记录时长",duration(summary.phone)],["有记录的日期",numeric(summary.phoneDays)+" 天"],["步数",numeric(summary.steps)+" 步"],["步行跑步距离",hours(summary.km*3600)+" 公里"]];
    note="选取此型号写入的步数和步行跑步距离记录，重叠的时段只计一次。屏幕使用情况在系统「屏幕时间」中查看。";
  } else if(key==="training"){
    rows=[["累计运动时长",duration(summary.exercise)],["训练次数",numeric(summary.sessions)+" 次"],["运动日",numeric(summary.trainingDays)+" 天"],["每次平均时长",summary.sessions?duration(summary.exercise/summary.sessions):"—"]];
    note="按训练开始的本地日期计次。跨午夜的训练时长分配到各自的日期。";
  } else if(key==="heart"){
    rows=[["平均心率",summary.bpm==null?"—":numeric(summary.bpm)+" 次/分"],["记录范围",summary.hrCount?numeric(summary.hrMin)+"–"+numeric(summary.hrMax)+" 次/分":"—"],["心率读数",numeric(summary.hrCount)+" 条"],["连续采样覆盖",summary.beatTime?duration(summary.beatTime):"—"],["覆盖内估算心跳",summary.beatTime?"≈ "+numeric(summary.beats)+" 次":"—"]];
    note="只在同型号、同一记录来源的相邻读数之间估算心跳，最长间隔 60 秒。记录较稀疏的时段留空。";
  }else{
    rows=[["累计睡眠",summary.sleep?duration(summary.sleep):"—"],["记录夜数",numeric(summary.nights)+" 晚"],["每个记录夜平均",summary.nights?duration(summary.sleep/summary.nights):"—"]];
    note="统计入睡、核心、深睡和快速眼动阶段的时间并集。每晚以当地中午为分界，跨午夜仍算同一晚。";
  }
  facts($("metric-detail"),rows);$("metric-detail-note").textContent=note;openDialog("detail");
}

function periodDialog() {
  if(!report)return;
  $("available-range").textContent="文件记录覆盖 "+shortDay(report.first)+" — "+shortDay(report.last);
  for(const el of [$("date-from"),$("date-to")]){el.min=isoDay(report.first);el.max=isoDay(report.last);}
  $("date-from").value=isoDay(from);$("date-to").value=isoDay(to);$("date-error").hidden=true;rangeDraft=preset;
  updatePresets();openDialog("period");
}
let rangeDraft="all";
function updatePresets(){document.querySelectorAll("[data-preset]").forEach(b=>{b.classList.toggle("chosen",rangeDraft===b.dataset.preset);b.setAttribute("aria-pressed",String(rangeDraft===b.dataset.preset));});}
$("range-form").addEventListener("submit",e=>{
  e.preventDefault();
  const f=parseDay($("date-from").value),t=parseDay($("date-to").value);
  if(!Number.isFinite(f) || !Number.isFinite(t) || f>t || f<report.first || t>report.last){
    $("date-error").textContent="请选择记录范围内的日期，开始日期应早于或等于结束日期。";$("date-error").hidden=false;return;
  }
  from=f;to=t;preset=rangeDraft;activeBar=-1;closeDialog();refreshRange();
});
for(const el of [$("date-from"),$("date-to")])el.addEventListener("input",()=>{rangeDraft="custom";updatePresets();$("date-error").hidden=true;});
$("scope").addEventListener("change",e=>chooseDevice(e.target.value));
document.querySelector("a.brand")?.addEventListener("click",()=>setNav("overview"));
function resetImportUI() {
  $("drop-zone").hidden=false;$("parse-progress").hidden=true;$("import-error").hidden=true;$("drop-zone").classList.remove("dragging");
}
function stopRead() {
  readRun++;worker?.terminate();worker=null;reading=false;resetImportUI();
}
function importDialog() { if(!reading)resetImportUI();openDialog("import"); }
function showImportError(msg) {
  worker?.terminate();worker=null;reading=false;resetImportUI();$("import-error").textContent=msg;$("import-error").hidden=false;
}
async function importFile(file) {
  if(!file)return;
  stopRead();const run=readRun;openDialog("import");reading=true;
  $("drop-zone").hidden=true;$("parse-progress").hidden=false;
  function progress(percent,label){if(run!==readRun)return;$("progress-label").textContent=label;$("progress-number").textContent=percent+"%";$("progress-bar").value=percent;}
  function success(data){
    if(run!==readRun)return;
    reading=false;worker?.terminate();worker=null;closeDialog();loadReport(data,false);setNav("overview");
    window.scrollTo({top:0,behavior:"instant"});notice("已在本机生成设备报告");
  }
  progress(0,"准备读取文件");
  try {
    modelRequest ||= jsonAsset("models.json").catch(e=>{modelRequest=null;throw e;});
    const models=await modelRequest;if(run!==readRun)return;
    let fallbackStarted=false;
    const fallback=async()=>{
      if(fallbackStarted || run!==readRun)return;fallbackStarted=true;worker?.terminate();worker=null;
      try {
        const {readHealthFile}=await import("./reader.js");
        const data=await readHealthFile(file,models,(n,t)=>{if(run!==readRun)throw Error("已取消");progress(n,t);});
        success(data);
      }catch(e){if(run===readRun)showImportError(e.message);}
    };
    if(!window.Worker){await fallback();return;}
    try {worker=new Worker(new URL("./worker.js",import.meta.url),{type:"module"});}catch(_){await fallback();return;}
    worker.onmessage=e=>{
      if(run!==readRun)return;
      const d=e.data;
      if(d.type==="progress")progress(d.percent,d.label);
      else if(d.type==="result")success(d.report);
      else if(d.type==="error")showImportError(d.message);
    };
    worker.onerror=e=>{e.preventDefault();fallback();};
    worker.postMessage({file,models});
  }catch(e){if(run===readRun)showImportError(e.message || "无法读取文件。");}
}
$("choose-file").onclick=()=>$("file-input").click();
$("file-input").onchange=e=>{const file=e.target.files?.[0];e.target.value="";importFile(file);};
$("cancel-read").onclick=stopRead;
document.addEventListener("dragover",e=>{
  if(![...e.dataTransfer.types].includes("Files"))return;e.preventDefault();
  if($("dialog-import").open)$("drop-zone").classList.add("dragging");
});
$("drop-zone").addEventListener("dragleave",()=>$("drop-zone").classList.remove("dragging"));
document.addEventListener("drop",e=>{
  if(!e.dataTransfer.files.length)return;e.preventDefault();$("drop-zone").classList.remove("dragging");importFile(e.dataTransfer.files[0]);
});
$("back-demo").onclick=async()=>{try{demoReport ||= await jsonAsset("demo.json");loadReport(demoReport,true);window.scrollTo({top:0,behavior:"instant"});setNav("overview");notice("已返回示例，个人报告已从页面移除");}catch(e){notice(e.message);}};

async function drawPoster() {
  const run=++posterRun;
  for(const [key,value] of [["theme",shareTheme],["ratio",shareRatio]])document.querySelectorAll("[data-"+key+"]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset[key]===value)));
  $("save-poster").disabled=true;$("native-share").hidden=true;
  $("share-hint").textContent="正在生成图片…";
  $("share-summary").textContent=(scope || "全部设备")+" · "+(demo?"示例数据":"本机数据");
  try{
    const blob=await posterBlob({summary,scope,cover,phone:phoneView(),from,to,demo,theme:shareTheme,ratio:shareRatio});
    if(run!==posterRun || !$("dialog-share").open)return;
    if(posterURL)URL.revokeObjectURL(posterURL);posterURL=URL.createObjectURL(blob);
    $("poster-preview").src=posterURL;
    const fileScope=scope ? shortModel(scope).replace(/[^\p{L}\p{N} -]/gu,"") : "全部设备";
    posterFile=new File([blob],"WatchHours-"+fileScope+"-"+(demo?"示例-":"")+isoDay(to)+".png",{type:"image/png"});
    $("save-poster").disabled=false;
    const shareButton=$("native-share"), downloadButton=$("save-poster");
    const canShareFile=typeof navigator.share==="function" && navigator.canShare?.({files:[posterFile]});
    const nativeFirst=canShareFile && compactScreen.matches;
    shareButton.hidden=!canShareFile;
    shareButton.textContent=nativeFirst?"分享或存储图像":"系统分享";
    shareButton.classList.toggle("btn-dark",Boolean(nativeFirst));
    downloadButton.classList.toggle("btn-dark",!nativeFirst);
    shareButton.parentElement.prepend(nativeFirst?shareButton:downloadButton);
    $("share-hint").textContent=nativeFirst?"在系统菜单中选择「存储图像」，或长按预览图保存。":"手机上也可以长按预览图保存。";
  }catch(_){if(run===posterRun){$("share-hint").textContent="图片生成失败，请重新选择风格再试。";}}
}
$("dialog-share").addEventListener("close",()=>{if($("dialog-share").open)return;posterRun++;if(posterURL)URL.revokeObjectURL(posterURL);posterURL=null;posterFile=null;$("poster-preview").removeAttribute("src");});
$("save-poster").onclick=()=>{
  if(!posterURL || !posterFile)return;
  const link=make("a");link.href=posterURL;link.download=posterFile.name;document.body.append(link);link.click();link.remove();
};
$("native-share").onclick=async()=>{if(!posterFile)return;try{await navigator.share({files:[posterFile]});}catch(e){if(e.name!=="AbortError")$("share-hint").textContent="系统分享未能打开。可以点「保存 PNG」，或长按预览图保存。";}};
function showReport() {
  setNav("overview");
  $("cover-name").focus({preventScroll:true});
  window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
}
document.addEventListener("click",e=>{
  const b=e.target.closest("button");
  if(!b)return;
  if(b.hasAttribute("data-close")){closeDialog();return;}
  const d=b.dataset;
  if(d.action==="import")importDialog();
  else if(d.action==="art")artworkDialog();
  else if(d.action==="guide" || d.action==="method")openDialog(d.action);
  else if(d.action==="period")periodDialog();
  else if(d.action==="selected-report")showReport();
  else if(d.action==="share" && summary){openDialog("share");drawPoster();}
  else if(d.nav){setNav(d.nav);if(d.nav==="overview")window.scrollTo({top:0,behavior:"smooth"});else $("devices").scrollIntoView({behavior:"smooth",block:"start"});}
  else if(d.metric)metricDetail(d.metric);
  else if(d.scale){scale=d.scale;activeBar=-1;drawTrend();}
  else if(d.family){family=d.family;drawDevices();}
  else if(d.zoom)productDialog(d.zoom);
  else if(d.device!==undefined){
    const row=b.classList.contains("device-row");
    const keepPosition=row && compactScreen.matches;
    const top=keepPosition?b.getBoundingClientRect().top:0;
    chooseDevice(row && scope===d.device?"":d.device);
    if(keepPosition) {
      // A longer model name can change the hero height above the tapped row.
      const shift=b.getBoundingClientRect().top-top;
      if(Math.abs(shift)>1)window.scrollBy({top:shift,behavior:"instant"});
    }
    else if(row)showReport();
    else if(e.detail===0)$("cover-name").focus({preventScroll:true});
  }
  else if(d.bucket!==undefined)markBar(+d.bucket);
  else if(d.preset){
    rangeDraft=d.preset;$("date-to").value=isoDay(report.last);
    $("date-from").value=isoDay(rangeDraft==="all"?report.first:Math.max(report.first,report.last-Number(rangeDraft)+1));
    $("date-error").hidden=true;updatePresets();
  }else if(d.theme){shareTheme=d.theme;drawPoster();}
  else if(d.ratio){shareRatio=d.ratio;drawPoster();}
});
renderIcons();
try {
  [demoReport,catalog]=await Promise.all([jsonAsset("demo.json"),jsonAsset("devices/catalog.json?v=3").catch(()=>({}))]);
  if(!report)loadReport(demoReport,true);else refresh();
}catch(_){$("period-label").textContent="导入健康文件即可生成报告";notice("示例暂未加载，可直接导入健康文件。");}
