import {numeric,shortDay,trendBuckets,hours,sleepMetric,fillRoundedRect} from "./report.js?v=3";
import {photoURL,productLayout,paletteFor,shortModel,calendarDots} from "./gallery.js?v=3";

const family='Geist,"PingFang SC","Microsoft YaHei",sans-serif';
const serif='"Instrument Serif",Georgia,serif';
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(n,lo));

function text(ctx,value,x,y,size,color,weight=500,maxWidth=Infinity,italic=false) {
  let fontSize=size;
  const face=italic?"italic 400 ":""+weight+" ";
  const font=italic?serif:family;
  ctx.font=face+fontSize+"px "+font;
  while (ctx.measureText(value).width>maxWidth && fontSize>15) {
    ctx.font=face+(--fontSize)+"px "+font;
  }
  ctx.fillStyle=color;
  ctx.fillText(value,x,y);
  return ctx.measureText(value).width;
}
function rect(ctx,x,y,w,h,r,color) {
  ctx.fillStyle=color;fillRoundedRect(ctx,x,y,w,h,r);
}
function clock(ctx,x,y,r,ink,paper) {
  ctx.fillStyle=ink;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();
  ctx.lineWidth=r*.125;ctx.strokeStyle=paper;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(x-r*.45,y-r*.2);ctx.lineTo(x,y);ctx.lineTo(x+r*.35,y-r*.55);ctx.stroke();
}
function ticks(ctx,cx,cy,r) {
  ctx.save();ctx.translate(cx,cy);
  ctx.beginPath();ctx.arc(0,0,r,0,2*Math.PI);ctx.lineWidth=1.3;ctx.strokeStyle="rgba(40,70,52,.12)";ctx.stroke();
  for(let i=0;i<60;i++) {
    const major=i%5===0;
    ctx.beginPath();ctx.moveTo(0,-r+4);ctx.lineTo(0,-r+(major?16:10));
    ctx.strokeStyle=major?"rgba(40,70,52,.30)":"rgba(40,70,52,.18)";ctx.lineWidth=major?1.75:1.3;ctx.stroke();ctx.rotate(Math.PI/30);
  }
  ctx.restore();
}
async function productImage(entry) {
  const img=new Image();
  img.src=photoURL(entry);
  await img.decode();
  return img;
}
function productStage(ctx,entries,images,x,y,w,h,palette,phone,summary,from,to) {
  const gradient=ctx.createLinearGradient(x,y,x+w,y+h);
  gradient.addColorStop(0,"#f6f8f4");gradient.addColorStop(.53,palette[0]);gradient.addColorStop(1,palette[1]);
  rect(ctx,x,y,w,h,28,gradient);
  const productH=h-45, productY=y+8;
  if (images.length) {
    ticks(ctx,x+w*.5,productY+productH*.5,productH*.46);
    const layout=productLayout(images.length,phone);
    const order=images.map((img,i)=>({img,pose:layout[i]})).sort((a,b)=>a.pose.z-b.pose.z);
    for(const {img,pose} of order) {
      const factor=Math.min(w*pose.w/img.naturalWidth,productH*pose.h/img.naturalHeight);
      const width=img.naturalWidth*factor,height=img.naturalHeight*factor;
      ctx.save();ctx.translate(x+w*pose.x,productY+productH*pose.y);ctx.rotate(pose.angle*Math.PI/180);
      ctx.drawImage(img,-width/2,-height/2,width,height);ctx.restore();
    }
    const names=entries.length===1?entries[0].name:[entries[2],entries[0],entries[1]].filter(Boolean).map(e=>shortModel(e.name)).join("    /    ");
    ctx.textAlign="center";text(ctx,names,x+w/2,y+h-14,22,"#4d6054",500,w-55);ctx.textAlign="left";
  } else {
    const dots=calendarDots(summary.days,from,to), cols=Math.min(24,dots.length);
    const step=clamp((w-140)/Math.max(cols,1),8,32);
    const rows=Math.ceil(dots.length/cols);
    const left=x+(w-cols*step)/2,top=y+(h-rows*step)/2;
    dots.forEach((active,i)=>rect(ctx,left+i%cols*step,top+Math.floor(i/cols)*step,step*.72,step*.72,3,active?palette[2]:"#c9d6ca"));
    ctx.textAlign="center";text(ctx,"有记录的日期",x+w/2,y+h-17,22,"#4d6054");ctx.textAlign="left";
  }
}
function timeNumber(ctx,seconds,x,y,size,ink,muted) {
  const minutes=Math.round(seconds/60);
  let at=x;
  at+=text(ctx,numeric(Math.floor(minutes/60)),at,y,size,ink,450,360);
  at+=text(ctx,"h",at+6,y,size*.53,muted,400,80,true)+29;
  at+=text(ctx,String(minutes%60).padStart(2,"0"),at,y,size,ink,450,205);
  text(ctx,"m",at+8,y,size*.53,muted,400,100,true);
}
function monthlyBars(ctx,items,x,y,w,h,accent,muted,light) {
  const step=w/items.length, max=Math.max(1,...items.map(d=>d.seconds));
  ctx.fillStyle=light?"#dde5dc":"#334a3b";ctx.fillRect(x,y+h,w,1.5);
  items.forEach((d,i)=>{
    const bar=Math.min(47,step*.6), high=Math.max(2,h*d.seconds/max);
    rect(ctx,x+(i+.5)*step-bar/2,y+h-high,bar,high,Math.min(4,high/2),d.seconds===max?accent:light?"#a9c4b4":"#587566");
    if(items.length<=7 || i%2===0 || i===items.length-1) {
      ctx.textAlign="center";text(ctx,d.label,x+(i+.5)*step,y+h+23,17,muted,450);ctx.textAlign="left";
    }
  });
}
export async function posterBlob({summary,scope,cover,phone,from,to,demo,theme,ratio}) {
  const [images]=await Promise.all([Promise.all(cover.map(productImage)),document.fonts.ready]);
  const portrait=ratio==="portrait",light=theme==="light";
  const canvas=document.createElement("canvas");canvas.width=1080;canvas.height=portrait?1350:1080;
  const ctx=canvas.getContext("2d"),height=canvas.height;
  const bg=light?"#fafbf7":"#14241e",ink=light?"#172d23":"#f0f6ea",muted=light?"#53675b":"#aabfb0",line=light?"#d6dfd4":"#3b5143";
  const palette=paletteFor(scope,phone), accent=light?palette[2]:"#bad8bf";
  ctx.fillStyle=bg;ctx.fillRect(0,0,1080,height);ctx.textBaseline="alphabetic";
  const left=61,right=1019,width=right-left,rule=(y)=>{ctx.fillStyle=line;ctx.fillRect(left,y,width,1.5);};
  clock(ctx,left+18,66,18,ink,bg);
  let logoX=left+49;
  logoX+=text(ctx,"Watch",logoX,80,41,ink,635);
  text(ctx,"Hours",logoX+1,81,49,ink,400,165,true);
  ctx.textAlign="right";text(ctx,demo?"示例数据":"本机报告",right,76,24,muted);ctx.textAlign="left";
  rule(105);
  text(ctx,scope || (phone?"随身时光":"腕上时光"),left,portrait?196:176,portrait?75:65,ink,620,width);
  text(ctx,shortDay(from)+"  —  "+shortDay(to),left,portrait?248:219,28,muted,450,width);
  const artY=portrait?279:246,artH=portrait?463:320;
  productStage(ctx,cover,images,left,artY,width,artH,palette,phone,summary,from,to);
  const afterArt=artY+artH;
  text(ctx,phone?"活动记录时长":"累计运动时长",left,afterArt+(portrait?61:47),27,muted,510);
  timeNumber(ctx,phone?summary.phone:summary.exercise,left-4,afterArt+(portrait?171:138),portrait?126:108,ink,muted);
  const metricY=afterArt+(portrait?251:207);
  rule(metricY-46);
  const data=phone?[
    ["记录日期",numeric(summary.phoneDays),"天"],["记录步数",numeric(summary.steps),"步"],["步行跑步距离",hours(summary.km*3600),"公里"]
  ]:[
    ["训练次数",numeric(summary.sessions),"次"],["平均心率",summary.bpm==null?"—":numeric(summary.bpm),"次/分"],["累计睡眠",...sleepMetric(summary.sleep)]
  ];
  data.forEach(([name,value,unit],i)=>{
    const x=left+width*i/3;
    text(ctx,name,x,metricY,25,muted);
    const valWide=text(ctx,value,x,metricY+54,54,ink,480,223);
    text(ctx,unit,x+valWide+8,metricY+52,21,muted,450);
  });
  const chartY=metricY+(portrait?117:102);
  rule(chartY-24);text(ctx,phone?"活动记录趋势":"运动趋势",left,chartY+15,29,ink,570);
  const items=trendBuckets(summary.days,from,to,"month",phone?"phone":"exercise");
  ctx.textAlign="right";text(ctx,items[0].start>from?"最近 12 个月 · 小时":"月度 · 小时",right,chartY+12,21,muted);ctx.textAlign="left";
  monthlyBars(ctx,items,left,chartY+36,width,portrait?85:65,accent,muted,light);
  rule(height-64);text(ctx,"WatchHours",left,height-28,24,ink,590);
  ctx.textAlign="right";text(ctx,"Apple 健康设备报告",right,height-30,21,muted,450);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("无法生成图片。")),"image/png"));
}
