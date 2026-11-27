import { regionAt, regionIdAt, regionNoise, REGIONS } from "../src/regions.js";
let counts = {};
for (let i = 0; i < 4000; i++) {
  const x = (Math.random() - 0.5) * 40000, y = (Math.random() - 0.5) * 40000;
  const id = regionIdAt(x, y);
  counts[id] = (counts[id] || 0) + 1;
}
console.log("region mix:", counts);
console.log("origin:", regionIdAt(0, 0), "| 300:", regionIdAt(300, 300), "| 1200,0:", regionIdAt(1200, 0), "| 2000,-800:", regionIdAt(2000, -800));
// 连片性：同一区域在 720 单位内的占比
let runs = 0, same = 0;
for (let i = 0; i < 400; i++) {
  const x = (Math.random() - 0.5) * 20000, y = (Math.random() - 0.5) * 20000;
  const a = regionIdAt(x, y), b = regionIdAt(x + 400, y + 400);
  runs++; if (a === b) same++;
}
console.log("400px 内外同区比例:", (same / runs).toFixed(2));
