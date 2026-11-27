import { newFrame, clearFrame } from "../src/pixel.js";
import { drawGround } from "../src/world.js";

function row(f, y) { return f.color.subarray(y * f.w, y * f.w + f.w); }
const f1 = newFrame(360, 720), f2 = newFrame(360, 720);
drawGround(f1, { x: 1000, y: 800 });
drawGround(f2, { x: 1040, y: 800 });   // 相机右移 40

// 在 f1 的第 y 行里取一段，去 f2 的同一行找最匹配的水平位移
const y = 400;
const r1 = row(f1, y), r2 = row(f2, y);
let best = 0, bestErr = Infinity;
for (let s = -80; s <= 80; s++) {
  let err = 0, n = 0;
  for (let x = 100; x < 260; x++) {
    const sx = x + s;
    if (sx < 0 || sx >= 360) continue;
    const a = r1[x], b = r2[sx];
    err += Math.abs((a & 255) - (b & 255)) + Math.abs((a >>> 8 & 255) - (b >>> 8 & 255)) + Math.abs((a >>> 16 & 255) - (b >>> 16 & 255));
    n++;
  }
  if (n) { const e = err / n; if (e < bestErr) { bestErr = e; best = s; } }
}
console.log("相机 +40px 时，地面内容在屏幕上的位移 =", best, "px (期望 -40)");

// 纵向
const f3 = newFrame(360, 720), f4 = newFrame(360, 720);
drawGround(f3, { x: 1000, y: 800 });
drawGround(f4, { x: 1000, y: 840 });
const col = (f, x) => { const out = new Uint32Array(720); for (let yy = 0; yy < 720; yy++) out[yy] = f.color[yy * 360 + x]; return out; };
const c3 = col(f3, 180), c4 = col(f4, 180);
let best2 = 0, bestErr2 = Infinity;
for (let s = -80; s <= 80; s++) {
  let err = 0, n = 0;
  for (let yy = 200; yy < 500; yy++) {
    const sy = yy + s; if (sy < 0 || sy >= 720) continue;
    const a = c3[yy], b = c4[sy];
    err += Math.abs((a & 255) - (b & 255)) + Math.abs((a >>> 8 & 255) - (b >>> 8 & 255)) + Math.abs((a >>> 16 & 255) - (b >>> 16 & 255));
    n++;
  }
  if (n) { const e = err / n; if (e < bestErr2) { bestErr2 = e; best2 = s; } }
}
console.log("相机 +40px(向下) 时，地面内容纵向位移 =", best2, "px (期望 -40)");
