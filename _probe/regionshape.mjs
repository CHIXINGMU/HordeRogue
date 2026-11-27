import { hash2 } from "../src/pixel.js";
function smooth(t) { return t * t * (3 - 2 * t); }
function noise(x, y, cell) {
  const cx = x / cell, cy = y / cell;
  const x0 = Math.floor(cx), y0 = Math.floor(cy);
  const fx = smooth(cx - x0), fy = smooth(cy - y0);
  const h = (ix, iy) => hash2(ix, iy, 777);
  const a = h(x0, y0), b = h(x0 + 1, y0), c = h(x0, y0 + 1), d = h(x0 + 1, y0 + 1);
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}
const vals = [];
for (let i = 0; i < 20000; i++) vals.push(noise((Math.random() - 0.5) * 60000, (Math.random() - 0.5) * 60000, 1100));
vals.sort((a, b) => a - b);
const q = (p) => vals[Math.floor(p * vals.length)].toFixed(3);
console.log("p10/30/50/70/85/92/96:", q(0.10), q(0.30), q(0.50), q(0.70), q(0.85), q(0.92), q(0.96));
for (const cell of [720, 1100, 1500]) {
  let same = 0, n = 0;
  for (let i = 0; i < 600; i++) {
    const x = (Math.random() - 0.5) * 20000, y = (Math.random() - 0.5) * 20000;
    const a = noise(x, y, cell) < 0.42, b = noise(x + 500, y + 500, cell) < 0.42;
    n++; if (a === b) same++;
  }
  console.log("cell", cell, "500px 同区比例", (same / n).toFixed(2));
}
