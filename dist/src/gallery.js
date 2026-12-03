const palettes = {
  collection: ["#eaf1ee", "#d3e3dc", "#285e51"],
  titanium: ["#f3ede6", "#ead7c3", "#99502e"],
  rose: ["#f5ebef", "#ecd6df", "#8f4663"],
  forest: ["#e9f0e9", "#d0dfd1", "#39674e"],
  phone: ["#ebeff6", "#d6dfed", "#415d86"]
};

export function paletteFor(name,phone=false) {
  if (phone || name.startsWith("iPhone")) return palettes.phone;
  if (name.includes("Ultra")) return palettes.titanium;
  if (name === "Apple Watch Series 9") return palettes.rose;
  if (name === "Apple Watch Series 7") return palettes.forest;
  return palettes.collection;
}

export function shortModel(name) {
  return name.replace(/^Apple Watch\s+(?=[A-Za-z(])/,"")
    .replace(/\((\d+)(?:st|nd|rd|th) generation\)/g,"（第 $1 代）");
}

export function photoURL(entry) {
  const url=new URL("../assets/devices/"+encodeURIComponent(entry.file),import.meta.url);
  if (entry.revision) url.searchParams.set("v",entry.revision);
  return url.href;
}

export function coverModels(devices,totals,scope,phone,catalog) {
  const value = phone?"phone":"exercise";
  const candidates = scope ? devices.filter(d=>d.name===scope) :
    devices.filter(d=>d.family===(phone?"phone":"watch") && totals.get(d.name)?.days.length)
      .sort((a,b)=>totals.get(b.name)[value]-totals.get(a.name)[value] || a.name.localeCompare(b.name));
  return candidates.filter(d=>Object.hasOwn(catalog,d.name)).slice(0,3)
    .map(d=>({name:d.name,...catalog[d.name]}));
}

// Positions are fractions of the product stage, shared by the page and exported image.
export function productLayout(count, phone=false) {
  if (count===1) return [{x:.5,y:.5,w:phone ? .71 : .68,h:.92,angle:0,z:3}];
  if (count===2) return [
    {x:.37,y:.50,w:.46,h:.86,angle:-5,z:3},
    {x:.70,y:.50,w:.41,h:.74,angle:6,z:2}
  ];
  return [
    {x:.50,y:.48,w:.42,h:.90,angle:-3,z:3},
    {x:.83,y:.55,w:.30,h:.68,angle:8,z:2},
    {x:.17,y:.54,w:.30,h:.70,angle:-8,z:1}
  ];
}

export function calendarDots(rows,from,to) {
  const dates = new Set(rows.map(row=>row.day));
  const start=Math.max(from,to-167), count=to-start+1;
  return Array.from({length:count},(_,idx)=>dates.has(start+idx));
}
