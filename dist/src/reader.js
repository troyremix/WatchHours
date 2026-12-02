import {HealthXML,HealthCollector} from "./health.js";

const blockSize = 256 * 1024;
const decoder = new TextDecoder();
const badZip = () => Error("无法读取这个 ZIP。请在 iPhone「文件」中确认下载完成，再重新选择。");
async function bytes(file, offset, size) {
  if (offset < 0 || offset + size > file.size) throw badZip();
  return new Uint8Array(await file.slice(offset,offset+size).arrayBuffer());
}
const view = b => new DataView(b.buffer,b.byteOffset,b.byteLength);
function uint64(v,offset) {
  const n = v.getUint32(offset,true) + v.getUint32(offset+4,true) * 0x100000000;
  if (!Number.isSafeInteger(n)) throw badZip();
  return n;
}
function parseEntry(data) {
  const v = view(data);
  const nameLength = v.getUint16(28,true), extraLength = v.getUint16(30,true);
  const entry = {
    name:decoder.decode(data.subarray(46,46+nameLength)), flags:v.getUint16(8,true), method:v.getUint16(10,true),
    crc:v.getUint32(16,true), packed:v.getUint32(20,true), plain:v.getUint32(24,true), offset:v.getUint32(42,true)
  };
  let p = 46+nameLength;
  const limit = p+extraLength;
  while (p+4 <= limit) {
    const tag = v.getUint16(p,true), size = v.getUint16(p+2,true); p += 4;
    if (p+size > limit) throw badZip();
    if (tag === 1) {
      let k = p;
      for (const key of ["plain","packed","offset"]) if (entry[key] === 0xffffffff) {
        if (k+8 > p+size) throw badZip();
        entry[key] = uint64(v,k); k += 8;
      }
    }
    p += size;
  }
  return entry;
}
function xmlPriority(name) {
  const clean = name.replaceAll("\\","/").toLowerCase();
  const base = clean.split("/").at(-1);
  if (!base.endsWith(".xml") || base.startsWith(".") || /(?:__macosx|_cda|clinical|workout-routes|electrocardiograms)/.test(clean)) return 0;
  if (/^(?:export|导出|匯出|輸出|导出的数据|导出数据)\.xml$/.test(base)) return 3;
  return clean.split("/").length <= 3 ? 2 : 1;
}
async function selectXML(file) {
  const tail = await bytes(file,Math.max(0,file.size-65557),Math.min(file.size,65557));
  const v = view(tail);
  let end = -1;
  for (let p=tail.length-22;p>=0;p--) if (v.getUint32(p,true)===0x06054b50 && p+22+v.getUint16(p+20,true)===tail.length) { end=p; break; }
  if (end<0 || v.getUint16(end+4,true)!==0) throw badZip();
  let size=v.getUint32(end+12,true), start=v.getUint32(end+16,true);
  if (start===0xffffffff || size===0xffffffff || v.getUint16(end+10,true)===0xffff) {
    const locator=view(await bytes(file,file.size-tail.length+end-20,20));
    if (locator.getUint32(0,true)!==0x07064b50) throw badZip();
    const z64=view(await bytes(file,uint64(locator,8),56));
    if (z64.getUint32(0,true)!==0x06064b50) throw badZip();
    size=uint64(z64,40); start=uint64(z64,48);
  }
  if (start+size>file.size) throw badZip();
  let cache = new Uint8Array(), cacheAt = 0;
  async function directory(offset,length) {
    if (offset < cacheAt || offset+length > cacheAt+cache.length) {
      cacheAt=offset;
      cache=await bytes(file,offset,Math.min(Math.max(128*1024,length),start+size-offset));
    }
    const chunk=cache.subarray(offset-cacheAt,offset-cacheAt+length);
    if (chunk.length!==length) throw badZip();
    return chunk;
  }
  let choice=null, priority=0, p=start;
  while (p+46<=start+size) {
    const header=view(await directory(p,46));
    if (header.getUint32(0,true)!==0x02014b50) throw badZip();
    const n=header.getUint16(28,true), x=header.getUint16(30,true), c=header.getUint16(32,true);
    const entry=parseEntry(await directory(p,46+n+x));
    const rank=xmlPriority(entry.name);
    if (rank && (rank>priority || (rank===priority && entry.plain>choice.plain))) {choice=entry;priority=rank;}
    p+=46+n+x+c;
  }
  if (!choice) throw Error("压缩包里没有找到健康 XML。请直接选择 iPhone「健康」生成的原始导出包。");
  if (choice.flags & 1) throw Error("这是加密压缩包。请使用「健康」直接导出的 ZIP。");
  const local=view(await bytes(file,choice.offset,30));
  if (local.getUint32(0,true)!==0x04034b50) throw badZip();
  choice.dataAt=choice.offset+30+local.getUint16(26,true)+local.getUint16(28,true);
  if (choice.dataAt+choice.packed>file.size) throw badZip();
  return choice;
}

const crcTable = Uint32Array.from({length:256},(_,i)=>{
  let n=i;
  for(let k=0;k<8;k++) n=(n>>>1)^((n&1)?0xedb88320:0);
  return n>>>0;
});
function checkCRC(crc,chunk) {
  for (let i=0;i<chunk.length;i++) crc=(crc>>>8)^crcTable[(crc^chunk[i])&255];
  return crc;
}
function encoding(head) {
  if (head[0]===255 && head[1]===254 || head[1]===0 && head[0]===60) return "utf-16le";
  if (head[0]===254 && head[1]===255 || head[0]===0 && head[1]===60) return "utf-16be";
  return "utf-8";
}
async function inflate(blob,consume) {
  let ds;
  try { ds=new DecompressionStream("deflate-raw"); } catch (_) { /* Use the local decoder on older Safari. */ }
  if (ds && blob.stream) {
    const reader=blob.stream().pipeThrough(ds).getReader();
    try {
      while (true) { const {done,value}=await reader.read(); if(done) break; consume(value); }
    } finally { reader.releaseLock(); }
    return;
  }
  await import("../vendor/fflate.min.js");
  const inflater=new globalThis.fflate.Inflate(consume);
  for (let p=0;p<blob.size;p+=65536) inflater.push(await bytes(blob,p,Math.min(65536,blob.size-p)),p+65536>=blob.size);
}
export async function readHealthFile(file, models, progress=()=>{}) {
  if (!file.size) throw Error("文件是空的。请先在「文件」里完成下载。");
  const head=await bytes(file,0,Math.min(file.size,4));
  const isZip=head[0]===0x50 && head[1]===0x4b;
  if (!isZip && !/^[\s\uFEFF]*</.test(new TextDecoder(encoding(head)).decode(await bytes(file,0,Math.min(200,file.size))))) {
    throw Error("请选择 Apple 健康导出的 ZIP 压缩包或 XML 文件。");
  }
  progress(1,"定位健康记录");
  const entry=isZip?await selectXML(file):null;
  const blob=entry?file.slice(entry.dataAt,entry.dataAt+entry.packed):file;
  const size=entry?entry.plain:file.size;
  const collector=new HealthCollector(models), xml=new HealthXML(collector);
  let dec=null, read=0, crc=-1, previous=-1;
  function consume(chunk) {
    if (!chunk.length) return;
    if (!dec) dec=new TextDecoder(encoding(chunk));
    read+=chunk.length;
    if (entry) { if (read>entry.plain) throw badZip(); crc=checkCRC(crc,chunk); }
    xml.push(dec.decode(chunk,{stream:true}));
    const percent=Math.min(94,Math.floor(3+91*read/Math.max(1,size)));
    if (percent!==previous) {progress(percent,"读取运动与健康记录");previous=percent;}
  }
  if (entry?.method===8) await inflate(blob,consume);
  else if (!entry || entry.method===0) {
    for (let p=0;p<blob.size;p+=blockSize) consume(await bytes(blob,p,Math.min(blockSize,blob.size-p)));
  } else throw Error("不支持这个 ZIP 的压缩方式。请解压后选择里面的健康 XML。");
  if (entry && (read!==entry.plain || ((crc^-1)>>>0)!==entry.crc)) throw badZip();
  xml.push(dec?.decode() || ""); xml.finish();
  progress(97,"合并重叠时段，生成设备报告");
  return collector.finish();
}
