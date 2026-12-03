const dayMs=86400000;
export const numeric = n => Math.round(n).toLocaleString("zh-CN");
export function hours(seconds) {
  return (seconds/3600).toLocaleString("zh-CN",{maximumFractionDigits:1});
}
export function sleepMetric(seconds) {
  if (!seconds) return ["—","小时"];
  if (seconds<3600) return [numeric(seconds/60),"分钟"];
  return [seconds<86400?hours(seconds):numeric(seconds/3600),"小时"];
}
export function duration(seconds) {
  const m=Math.round(seconds/60);
  return m>=60 ? Math.floor(m/60)+" 小时"+(m%60?" "+m%60+" 分钟":"") : m+" 分钟";
}
export const isoDay=day=>new Date(day*dayMs).toISOString().slice(0,10);
export const shortDay=day=>isoDay(day).replaceAll("-",".");
export const parseDay=str=>str ? Math.floor(Date.parse(str+"T00:00:00Z")/dayMs) : NaN;
export function summarize(days,from,to) {
  const result={days:[],exercise:0,sessions:0,sports:Object.create(null),trainingDays:0,hrSum:0,hrCount:0,hrMin:Infinity,hrMax:0,beats:0,beatTime:0,sleep:0,nights:0,phone:0,phoneDays:0,km:0,steps:0};
  const nights=new Set();
  for (const d of days) {
    if (d.day<from || d.day>to) continue;
    result.days.push(d);
    for (const key of ["exercise","sessions","hrSum","hrCount","beats","beatTime","sleep","phone","km","steps"]) result[key]+=d[key] || 0;
    if (d.exercise>0) result.trainingDays++;
    if (d.phone!=null) result.phoneDays++;
    if (d.hrCount) {result.hrMin=Math.min(result.hrMin,d.hrMin);result.hrMax=Math.max(result.hrMax,d.hrMax);}
    for (const n of d.nights || []) nights.add(n);
    for (const [kind,sec] of Object.entries(d.sports || {})) result.sports[kind]=(result.sports[kind] || 0)+sec;
  }
  result.nights=nights.size;
  result.bpm=result.hrCount ? result.hrSum/result.hrCount : null;
  return result;
}
export function trendBuckets(days,from,to,scale,key="exercise") {
  const buckets=[];
  const end=new Date(to*dayMs);
  const last=scale==="month" ? Math.floor(Date.UTC(end.getUTCFullYear(),end.getUTCMonth(),1)/dayMs) : to-(end.getUTCDay()+6)%7;
  for (let back=11;back>=0;back--) {
    const d=new Date(last*dayMs);
    const start=scale==="month"?Math.floor(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()-back,1)/dayMs):last-7*back;
    const date=new Date(start*dayMs);
    const stop=scale==="month"?Math.floor(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,1)/dayMs)-1:start+6;
    if (stop<from) continue;
    const a=Math.max(start,from), b=Math.min(stop,to);
    const label=scale==="month"?(date.getUTCMonth()+1)+"月":(date.getUTCMonth()+1)+"/"+date.getUTCDate();
    const full=scale==="month"?date.getUTCFullYear()+" 年 "+label:shortDay(a)+" – "+shortDay(b);
    buckets.push({start:a,end:b,label,full,seconds:0});
  }
  for (const row of days) {
    const bucket=buckets.find(b=>row.day>=b.start && row.day<=b.end);
    if(bucket) bucket.seconds+=row[key] || 0;
  }
  return buckets;
}
export function sparkValues(days,from,to,key,n=16) {
  const sums=Array(n).fill(0),counts=Array(n).fill(0);
  for (const d of days) {
    const i=Math.min(n-1,Math.floor((d.day-from)*n/(to-from+1)));
    if (i<0) continue;
    if (key==="hr") {sums[i]+=d.hrSum || 0;counts[i]+=d.hrCount || 0;}
    else {sums[i]+=d[key] || 0;counts[i]++;}
  }
  return sums.map((v,i)=>key==="hr"?(counts[i]?v/counts[i]:null):v);
}
const sports={Running:"跑步",Cycling:"骑行",Walking:"步行",Hiking:"徒步",Swimming:"游泳",TraditionalStrengthTraining:"力量训练",FunctionalStrengthTraining:"功能性力量训练",Yoga:"瑜伽",Dance:"舞蹈",Soccer:"足球",Basketball:"篮球",Badminton:"羽毛球",Tennis:"网球",Elliptical:"椭圆机",StairClimbing:"爬楼梯",HighIntensityIntervalTraining:"高强度间歇训练",MixedCardio:"混合有氧",CoreTraining:"核心训练",Rowing:"划船",Pilates:"普拉提",Cooldown:"冷身",Other:"其他运动",Flexibility:"柔韧训练",CrossTraining:"交叉训练",SkatingSports:"滑冰",SnowSports:"雪上运动",PaddleSports:"桨类运动",TableTennis:"乒乓球",Boxing:"拳击",MartialArts:"武术",JumpRope:"跳绳",MindAndBody:"身心训练",DownhillSkiing:"高山滑雪",Racquetball:"短柄墙球"};
export const sportName=kind=>sports[kind] || kind.replace(/([a-z])([A-Z])/g,"$1 $2").slice(0,60);
export const sportColors=["#ed6839","#52677a","#8999a5","#c29f81","#a7a1b8","#b5c2b7","#d2d1c7","#c0c3c6"];
const iconPaths={
  import:"M6 3h8l4 4v5 M14 3v5h4 M6 3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5 M17.5 13v8 M13.5 17h8",
  calendar:"M4 6h16v15H4z M4 10h16 M8 3v5 M16 3v5 M8 14h2 M14 14h2",
  image:"M3 4h18v16H3z M3 17l5.5-5.5 4.1 4.1 2.6-2.6L21 19 M16 9a1.4 1.4 0 1 0 .01 0",
  chevron:"M6.5 9.5l5.5 5 5.5-5",
  timer:"M12 6a7.5 7.5 0 1 0 .01 0 M10 2h4 M12 2v3.5 M18 7l1.6-1.6 M12 9v4l2.8 1.4",
  layers:"M2.5 8l9.5-5 9.5 5-9.5 5z M3 12.5l9 4.8 9-4.8 M3 17l9 4.5 9-4.5",
  activity:"M13.5 2.7 5.1 13.2h5.7l-.7 8.1 8.8-12.1h-5.7z",
  heart:"M12 20.7 4.5 14a5.4 5.4 0 1 1 7.5-7.5A5.4 5.4 0 1 1 19.5 14z",
  moon:"M20 15a8.6 8.6 0 0 1-11-11 8.7 8.7 0 1 0 11 11z",
  pulse:"M1.8 12.4h4.3l3-6.8 4.2 13.2 3-7.2h5.9",
  steps:"M6 4c-2.3.5-2.3 5.6-.1 6.6 2.5 1.2 4.7-1.8 3.7-4.5C9 4.3 7.5 3.7 6 4z M6.1 13l2.8-.4.3 2.1-2.7.4z M15.7 9.5c-2.6.5-2.7 5.3-.6 6.7 2.5 1.5 4.9-1.3 4.4-4-.5-2-1.9-3-3.8-2.7z M15.1 18.4l2.8.2-.1 2-2.8-.2z",
  book:"M3 4.5c3-.9 6.4-.3 9 1.7 2.6-2 6-2.6 9-1.7V19c-3-.8-6.4-.2-9 1.6-2.6-1.8-6-2.4-9-1.6z M12 6.2v14",
  lock:"M5.5 10.5h13v10h-13z M8.5 10.5v-4a3.5 3.5 0 0 1 7 0v4 M12 14v3",
  file:"M5 2.5h9l5 5v14H5z M14 2.5v5h5 M8.5 13h7 M8.5 17h5",
  x:"M6 6l12 12 M18 6 6 18",
  watch:"M8 6.5l1-4h6l1 4 M8 17.5l1 4h6l1-4 M7 6.5h10q2 0 2 2v7q0 2-2 2H7q-2 0-2-2v-7q0-2 2-2z M12 9v3l2 1 M20.5 10.3v3",
  phone:"M7 2.5h10q1.5 0 1.5 1.5v16q0 1.5-1.5 1.5H7q-1.5 0-1.5-1.5V4q0-1.5 1.5-1.5z M10 5h4 M10 18.5h4",
  clock:"M12 3a9 9 0 1 0 .01 0 M12 7v5l3.5 2"
};
export function renderIcons(container=document) {
  for (const el of container.querySelectorAll("i[data-icon]")) {
    const path=iconPaths[el.dataset.icon];
    if (!path || el.dataset.painted===el.dataset.icon) continue;
    const c=document.createElement("canvas"), size=64;
    c.width=size;c.height=size;el.replaceChildren(c);el.setAttribute("aria-hidden","true");
    const ctx=c.getContext("2d");ctx.scale(size/24,size/24);ctx.lineWidth=1.7;ctx.lineCap="round";ctx.lineJoin="round";
    ctx.strokeStyle=getComputedStyle(el).color;ctx.stroke(new Path2D(path));el.dataset.painted=el.dataset.icon;
  }
}
export function fillRoundedRect(ctx,x,y,width,height,radius) {
  const r=Math.min(radius,width/2,height/2);
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x,y,width,height,r);
  else {
    ctx.moveTo(x+r,y);
    ctx.arcTo(x+width,y,x+width,y+height,r);
    ctx.arcTo(x+width,y+height,x,y+height,r);
    ctx.arcTo(x,y+height,x,y,r);
    ctx.arcTo(x,y,x+width,y,r);
    ctx.closePath();
  }
  ctx.fill();
}
export function sparkline(canvas,values,color,bars=false) {
  const w=canvas.clientWidth || 85,h=canvas.clientHeight || 30,dpr=Math.min(window.devicePixelRatio || 1,3);
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  const ctx=canvas.getContext("2d");ctx.scale(dpr,dpr);
  const list=values.filter(Number.isFinite),max=Math.max(0,...list);
  if (!max) return;
  if (bars) {
    const step=w/values.length;
    values.forEach((v,i)=>{
      const height=Math.max(1,(v || 0)/max*(h-2));
      ctx.fillStyle=i===values.indexOf(max)?color:color+"80";
      fillRoundedRect(ctx,i*step,h-height,Math.max(1,step*.64),height,1.5);
    });return;
  }
  const min=Math.min(...list), range=Math.max(1,max-min);
  let last=null;
  const runs=[];
  for (let i=0;i<values.length;i++) {
    if (values[i]==null) {last=null;continue;}
    if (!last) {last=[];runs.push(last);}
    last.push([2+i*(w-4)/Math.max(1,values.length-1),h-4-(values[i]-min)/range*(h-10)]);
  }
  for (const pts of runs) {
    ctx.beginPath();ctx.moveTo(...pts[0]);
    for(let i=1;i<pts.length;i++){
      const prev=pts[i-1],next=pts[i],mid=(prev[0]+next[0])/2;
      ctx.bezierCurveTo(mid,prev[1],mid,next[1],next[0],next[1]);
    }
    ctx.strokeStyle=color;ctx.lineWidth=1.8;ctx.lineJoin="round";ctx.stroke();
    ctx.lineTo(pts.at(-1)[0],h);ctx.lineTo(pts[0][0],h);ctx.closePath();
    const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,color+"33");g.addColorStop(1,color+"03");ctx.fillStyle=g;ctx.fill();
  }
}
