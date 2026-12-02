// The worker keeps only records relevant to this report. Its output contains
// daily aggregates and model names, never raw XML, device identifiers or nicknames.
export const DAY = 86400;
const HEART = "HKQuantityTypeIdentifierHeartRate";
const STEPS = "HKQuantityTypeIdentifierStepCount";
const DISTANCE = "HKQuantityTypeIdentifierDistanceWalkingRunning";
const SLEEP = "HKCategoryTypeIdentifierSleepAnalysis";
const recordTypes = new Set([HEART, STEPS, DISTANCE, SLEEP]);
const asleep = /^(?:HKCategoryValueSleepAnalysisAsleep(?:Unspecified|Core|Deep|REM)?|[1345])$/;
const timePattern = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d):(\d\d)(\.\d+)?\s*(?:([+-])(\d\d):?(\d\d)|Z)?$/;

function timestamp(value) {
  const m = timePattern.exec(value || "");
  if (!m) return null;
  const offset = ((+m[9] || 0) * 3600 + (+m[10] || 0) * 60) * (m[8] === "-" ? -1 : 1);
  const sec = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) / 1000 + (+m[7] || 0) - offset;
  return Number.isFinite(sec) ? {sec, offset, day: Math.floor((sec + offset) / DAY)} : null;
}

function unescapeXML(str) {
  if (!str.includes("&")) return str;
  const named = {amp:"&", lt:"<", gt:">", quot:'"', apos:"'"};
  return str.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi, (token, name) => {
    if (Object.hasOwn(named, name)) return named[name];
    const n = name[1] === "x" ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : token;
  });
}

function attributes(tag) {
  const result = Object.create(null);
  const attr = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (const match of tag.matchAll(attr)) result[match[1]] = unescapeXML(match[2] ?? match[3]);
  return result;
}

function tagEnd(str,start) {
  const delimiters = /["'>]/g;
  delimiters.lastIndex = start;
  let match;
  while ((match = delimiters.exec(str))) {
    if (match[0] === ">") return match.index;
    const close = str.indexOf(match[0], match.index+1);
    if (close < 0) break;
    delimiters.lastIndex = close+1;
  }
  return str.length;
}

// Apple exports a DTD before the root element. Skip it and comments without
// expanding entities. A quoted > and a tag crossing a chunk boundary are valid.
export class HealthXML {
  constructor(collector) {
    this.collector = collector;
    this.buffer = "";
    this.root = false;
    this.closed = false;
    this.workout = null;
  }
  push(text) {
    this.buffer += text;
    const str = this.buffer;
    let p = 0;
    while (p < str.length) {
      const i = str.indexOf("<", p);
      if (i < 0) { p = str.length; break; }
      const special = str.startsWith("<!--", i) ? "-->" : str.startsWith("<![CDATA[", i) ? "]]>" : str.startsWith("<?", i) ? "?>" : null;
      if (special) {
        const end = str.indexOf(special, i + 2);
        if (end < 0) { p = i; break; }
        p = end + special.length;
        continue;
      }
      let end = i + 1, quote = "", brackets = 0;
      const doctype = str.startsWith("<!DOCTYPE", i);
      if (!doctype) end = tagEnd(str,end);
      else for (; end < str.length; end++) {
        const c = str[end];
        if (quote) { if (c === quote) quote = ""; }
        else if (c === '"' || c === "'") quote = c;
        else if (doctype && c === "[") brackets++;
        else if (doctype && c === "]") brackets--;
        else if (c === ">" && !brackets) break;
      }
      if (end === str.length) { p = i; break; }
      if (str.startsWith("<HealthData", i)) this.root = true;
      else if (str.startsWith("</HealthData", i)) this.closed = true;
      else if (this.root && !this.closed) this.tag(str, i, end);
      p = end + 1;
    }
    this.buffer = str.slice(p);
    if (this.buffer.length > 8 * 1024 * 1024) throw Error("XML 中的标记过长。请重新导出健康数据。");
  }
  tag(str, i, end) {
    if (str.startsWith("<Record", i) && /\s/.test(str[i+7])) {
      const tag = str.slice(i, end + 1);
      if (/HKQuantityTypeIdentifier(?:HeartRate|StepCount|DistanceWalkingRunning)["']|HKCategoryTypeIdentifierSleepAnalysis["']/.test(tag)) {
        this.collector.record(attributes(tag));
      } else this.collector.observeHardware(tag);
    } else if (str.startsWith("<Workout", i) && /\s/.test(str[i+8])) {
      this.workout = {attrs: attributes(str.slice(i, end + 1)), events: []};
      if (str[end-1] === "/") this.finishWorkout();
    } else if (this.workout && str.startsWith("<WorkoutEvent", i) && /\s/.test(str[i+13])) {
      this.workout.events.push(attributes(str.slice(i, end+1)));
    } else if (this.workout && str.startsWith("</Workout>", i)) this.finishWorkout();
  }
  finishWorkout() {
    this.collector.workout(this.workout);
    this.workout = null;
  }
  finish() {
    if (!this.root) throw Error("没有找到 Apple 健康数据。请选择「导出所有健康数据」生成的 ZIP 或 XML。");
    if (!this.closed || this.workout) throw Error("健康文件不完整。请先将导出包完整保存到「文件」再试。");
    this.buffer = "";
  }
}

const hardwarePattern = /(?:hardware(?:Version)?|model)\s*:\s*((?:Watch|iPhone)\d+,\d+)\b/i;
function hardwareInfo(hardware,models) {
  const family = /^watch/i.test(hardware) ? "watch" : "phone";
  const id = hardware.replace(/^(watch|iphone)/i, family === "watch" ? "Watch" : "iPhone");
  return {family,name:models[id] || id,known:true};
}
function deviceInfo(a, models) {
  const raw = a.device || "";
  const hardware = hardwarePattern.exec(raw)?.[1];
  if (hardware) return hardwareInfo(hardware,models);
  const source = (a.sourceName || "") + " " + raw;
  const watch = /Apple Watch (?:Series \d+|Ultra(?: \d+)?|SE(?: \(\d(?:st|nd|rd|th) generation\))?)/i.exec(source);
  const phone = /iPhone (?:\d+(?:e| Pro Max| Pro| Plus| mini| Air)?|Air|SE(?: \(\d(?:st|nd|rd|th) generation\))?)/i.exec(source);
  if (watch || phone) {
    const found = (watch || phone)[0].trim();
    const name = Object.values(models).find(v => v.toLowerCase() === found.toLowerCase()) || found;
    return {family:watch ? "watch" : "phone", name, known:true};
  }
  if (/watch|手表/i.test(source)) return {family:"watch", name:"Apple Watch（型号未知）", known:false};
  if (/iphone/i.test(source)) return {family:"phone", name:"iPhone（型号未知）", known:false};
  return {family:"other", name:"其他记录来源", known:false};
}

function emptyRaw() { return {work:[], hr:[], beat:[], sleep:[], motion:[]}; }
function dayBucket(map, day) {
  if (!map.has(day)) map.set(day, emptyRaw());
  return map.get(day);
}
function splitDays(start, end, offset, fn) {
  let cursor = start;
  while (cursor < end) {
    const day = Math.floor((cursor + offset) / DAY);
    const stop = Math.min(end, (day+1)*DAY-offset);
    fn(day, cursor, stop);
    cursor = stop;
  }
}
const durationUnits = {s:1, sec:1, second:1, seconds:1, min:60, minute:60, minutes:60, h:3600, hr:3600, hour:3600, hours:3600};
function trainingIntervals(start, end, events) {
  const boundaries = events.map(e => ({t:timestamp(e.date || e.startDate)?.sec, type:(e.type || "").replace("HKWorkoutEventType","")}))
    .filter(e => Number.isFinite(e.t) && e.t >= start && e.t <= end).sort((a,b) => a.t-b.t);
  const result = [];
  let active = start;
  for (const b of boundaries) {
    if (["Pause","MotionPaused"].includes(b.type) && active !== null) {
      if (b.t > active) result.push([active,b.t]);
      active = null;
    } else if (["Resume","MotionResumed"].includes(b.type) && active === null) active = b.t;
  }
  if (active !== null && end > active) result.push([active,end]);
  return result;
}

export class HealthCollector {
  constructor(models) {
    this.models = models;
    this.sources = new Map();
    this.aliases = new Map();
    this.lastIdentity = null;
    this.lastHint = "";
  }
  remember(label,info) {
    if (!label || !info.known) return;
    if (!this.aliases.has(label)) this.aliases.set(label,new Map());
    this.aliases.get(label).set(info.name,info);
  }
  observeHardware(tag) {
    // Some exports give hardware information only on energy or other records.
    const hardware = hardwarePattern.exec(tag)?.[1];
    if (!hardware) return;
    const source = /\bsourceName\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(tag);
    if (!source) return;
    const rawLabel = source[1] ?? source[2], hint = hardware+"\u001f"+rawLabel;
    if (hint === this.lastHint) return;
    this.lastHint = hint;
    this.remember(unescapeXML(rawLabel),hardwareInfo(hardware,this.models));
  }
  source(a) {
    const label = a.sourceName || "";
    const raw = a.device || "";
    if (this.lastIdentity?.label === label && this.lastIdentity.raw === raw) return this.lastIdentity.group;
    const info = deviceInfo(a, this.models);
    const local = /\blocalIdentifier\s*:\s*([^,>]+)/i.exec(raw)?.[1].trim() || "";
    const origin = label+"\u001f"+local;
    const key = origin + "\u001f" + info.name;
    let group = this.sources.get(key);
    if (!group) {
      group = {label,info,origin,days:new Map()};
      this.sources.set(key, group);
      this.remember(label,info);
    }
    this.lastIdentity = {label,raw,group};
    return group;
  }
  record(a) {
    if (!recordTypes.has(a.type)) return;
    const isSleep = a.type === SLEEP;
    const group = this.source(a);
    if (isSleep && !asleep.test(a.value)) return;
    const movement = a.type === STEPS || a.type === DISTANCE;
    if (movement && group.info.family === "watch") return;
    const start = timestamp(a.startDate);
    if (!start) return;
    const n = Number(a.value);
    if (a.type === HEART) {
      const bpm = /^(?:count|beats?)\/s$/i.test(a.unit || "") ? n*60 : n;
      if (Number.isFinite(bpm) && bpm > 0) dayBucket(group.days,start.day).hr.push([start.sec,bpm,start.offset]);
      return;
    }
    const end = timestamp(a.endDate);
    if (!end || end.sec < start.sec) return;
    if (movement && !(Number.isFinite(n) && n > 0)) return;
    let amount = n;
    if (a.type === DISTANCE) {
      const scale = {km:1, m:0.001, mi:1.609344, yd:0.0009144, ft:0.0003048}[a.unit];
      amount = scale ? n*scale : 0;
    }
    if (movement && end.sec === start.sec) {
      dayBucket(group.days,start.day).motion.push([start.sec,end.sec,a.type===STEPS?1:0,amount]);
      return;
    }
    splitDays(start.sec,end.sec,start.offset,(day,from,to) => {
      const bucket = dayBucket(group.days,day);
      if (isSleep) {
        const night = Math.floor((from+start.offset+DAY/2)/DAY);
        const noon = (night+.5)*DAY-start.offset;
        bucket.sleep.push([from,Math.min(noon,to),night]);
        if (to>noon) bucket.sleep.push([noon,to,night+1]);
      }
      else bucket.motion.push([from,to,a.type===STEPS?1:0,amount*(to-from)/(end.sec-start.sec)]);
    });
  }
  workout({attrs:a,events}) {
    const start = timestamp(a.startDate), end = timestamp(a.endDate);
    if (!start || !end || end.sec <= start.sec) return;
    const source = this.source(a);
    const kind = (a.workoutActivityType || "Other").replace(/^HKWorkoutActivityType/,"");
    const id = [start.sec,end.sec,kind].join("/");
    let intervals = trainingIntervals(start.sec,end.sec,events);
    const reported = a.duration == null ? NaN : Number(a.duration) * (durationUnits[a.durationUnit || "min"] || NaN);
    let wall = intervals.reduce((sum,[s,e]) => sum + e-s,0);
    if (!wall && Number.isFinite(reported) && reported > 0) { intervals = [[start.sec,end.sec]]; wall = end.sec-start.sec; }
    const seconds = Number.isFinite(reported) && reported >= 0 ? Math.min(reported,end.sec-start.sec) : wall;
    const parts = new Map([[start.day,0]]);
    for (const [s,e] of intervals) splitDays(s,e,start.offset,(day,from,to) => {
      parts.set(day,(parts.get(day) || 0) + (to-from)*seconds/wall);
    });
    for (const [day,duration] of parts) dayBucket(source.days,day).work.push([id,kind,duration,day === start.day ? 1 : 0]);
  }
  finish() {
    const pools = new Map(), dates = new Set();
    for (const source of this.sources.values()) {
      let info = source.info;
      const aliases = this.aliases.get(source.label);
      if (!info.known && aliases?.size === 1) info = aliases.values().next().value;
      if (!pools.has(info.name)) pools.set(info.name,{name:info.name,family:info.family,raw:new Map(),days:[],previous:new Map()});
      const pool = pools.get(info.name);
      for (const [day,b] of source.days) {
        if (info.family !== "phone") b.motion = [];
        if (!b.work.length && !b.hr.length && !b.sleep.length && !b.motion.length) continue;
        b.origin = source.origin;
        dates.add(day);
        if (!pool.raw.has(day)) pool.raw.set(day,[]);
        pool.raw.get(day).push(b);
      }
    }
    this.sources.clear(); this.aliases.clear(); this.lastIdentity = null;
    if (!dates.size) throw Error("这份导出中没有找到支持的运动、心率、睡眠或 iPhone 活动记录。");
    const sorted = [...dates].sort((a,b)=>a-b);
    const all = [];
    for (let i=0; i<=sorted.length; i++) {
      // The first reading after midnight can complete a previous day's interval.
      if (i<sorted.length) for (const pool of pools.values()) linkHeartReadings(pool,sorted[i]);
      if (!i) continue;
      const day = sorted[i-1], combined = [];
      for (const pool of pools.values()) {
        const chunks = pool.raw.get(day);
        if (!chunks) continue;
        pool.days.push(summarizeDay(day,chunks));
        for (const b of chunks) combined.push(b);
        pool.raw.delete(day);
      }
      all.push(summarizeDay(day,combined));
    }
    const devices = [...pools.values()].filter(p=>p.days.length).map(({name,family,days})=>({name,family,days}));
    return {version:1,first:sorted[0],last:sorted.at(-1),days:all,devices};
  }
}

function linkHeartReadings(pool,day) {
  const byOrigin = new Map();
  for (const chunk of pool.raw.get(day) || []) {
    if (!chunk.hr.length) continue;
    if (!byOrigin.has(chunk.origin)) byOrigin.set(chunk.origin,[]);
    byOrigin.get(chunk.origin).push(chunk);
  }
  for (const [origin,chunks] of byOrigin) {
    let previous = pool.previous.get(origin);
    for (const point of heartPoints(chunks)) {
      const gap = previous ? point[0]-previous[0] : 0;
      if (gap>0 && gap<=60) splitDays(previous[0],point[0],previous[2],(date,start,end)=>{
        const portion = ((start+end)/2-previous[0])/gap;
        const bpm = previous[1]+portion*(point[1]-previous[1]);
        pool.raw.get(date)?.[0].beat.push([start,end,bpm]);
      });
      previous = point;
    }
    pool.previous.set(origin,previous);
  }
}

function heartPoints(chunks) {
  const points = chunks.flatMap(c=>c.hr).sort((a,b)=>a[0]-b[0] || a[1]-b[1]);
  return points.filter((p,i)=>!i || p[0]!==points[i-1][0] || p[1]!==points[i-1][1]);
}
function covered(intervals, callback) {
  intervals.sort((a,b)=>a[0]-b[0] || b[1]-a[1]);
  let last = -Infinity, total = 0;
  for (const row of intervals) {
    const added = Math.max(0,row[1]-Math.max(row[0],last));
    if (added && callback) callback(added,row);
    total += added;
    last = Math.max(last,row[1]);
  }
  return total;
}
function summarizeDay(day,chunks) {
  const d = {day};
  const workouts = new Map();
  for (const c of chunks) for (const row of c.work) if (!workouts.has(row[0])) workouts.set(row[0],row);
  if (workouts.size) {
    d.exercise = 0; d.sessions = 0; d.sports = Object.create(null);
    for (const [,sport,t,count] of workouts.values()) {
      d.exercise += t; d.sessions += count;
      d.sports[sport] = (d.sports[sport] || 0) + t;
    }
  }
  const points = heartPoints(chunks);
  if (points.length) {
    d.hrCount = points.length; d.hrSum = 0; d.hrMin = Infinity; d.hrMax = 0;
    for (const [,bpm] of points) { d.hrSum += bpm; d.hrMin = Math.min(d.hrMin,bpm); d.hrMax = Math.max(d.hrMax,bpm); }
  }
  const beatIntervals = chunks.flatMap(c=>c.beat);
  if (beatIntervals.length) {
    let beats = 0;
    d.beatTime = covered(beatIntervals,(seconds,row)=>{ beats += seconds*row[2]/60; });
    d.beats = beats;
  }
  const sleep = chunks.flatMap(c=>c.sleep);
  if (sleep.length) {
    d.sleep = covered(sleep);
    d.nights = [...new Set(sleep.map(s=>s[2]))];
  }
  const motion = chunks.flatMap(c=>c.motion);
  if (motion.length) {
    d.phone = covered(motion); d.steps = 0; d.km = 0;
    const seen = new Set();
    for (const row of motion) {
      const key = row.join("/");
      if (seen.has(key)) continue;
      seen.add(key);
      if (row[2]) d.steps += row[3]; else d.km += row[3];
    }
  }
  return d;
}
