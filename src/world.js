// 世界：地面纹理（预烘焙 512×512 无缝贴图）+ 程序化场景道具。
import { C, W, H, hash2, rng, mix, clamp, hex, BAYER } from "./pixel.js";
import { PROPS, ITEMS } from "./sprites.js";
import { regionAt, pickPropKind } from "./regions.js";

const TEX = 512;           // 16×16 个 32px tile，正好整除，保证无缝
const CELL = 128;          // 道具分布单元

let tex = null;
export function __texForTest() { if (!tex) buildTex(); return tex; }

/** 周期性 value noise：x/y 以格为单位，period 为格数（必须整除 TEX/格宽）。 */
function pn(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const w = (a, b) => hash2(((a % period) + period) % period, ((b % period) + period) % period, seed);
  const v00 = w(xi, yi), v10 = w(xi + 1, yi), v01 = w(xi, yi + 1), v11 = w(xi + 1, yi + 1);
  const a = v00 + (v10 - v00) * sx, b = v01 + (v11 - v01) * sx;
  return a + (b - a) * sy;
}

function buildTex() {
  tex = new Uint32Array(TEX * TEX);
  const R = rng(20261124);
  // 冷灰蓝的石头地，五级色阶 + 有序抖动，保持像素颗粒感
  const ramp = [hex("#0d1215"), hex("#131a1f"), hex("#192228"), hex("#202b32"), hex("#28353d"), hex("#31404a")];
  const mossC = hex("#1d2f26"), mossHi = hex("#2a4636");
  const dirtC = hex("#221c16");
  const last = ramp.length - 1;
  for (let y = 0; y < TEX; y++) {
    for (let x = 0; x < TEX; x++) {
      const n1 = pn(x / 32, y / 32, 16, 3);
      const n2 = pn(x / 16, y / 16, 32, 5);
      const n3 = pn(x / 8, y / 8, 64, 7);
      const n4 = pn(x / 4, y / 4, 128, 11);
      const v = n1 * 0.2 + n2 * 0.26 + n3 * 0.3 + n4 * 0.24;
      // 抖动量化到色阶，避免大片平滑渐变糊成一片
      let fi = v * last;
      const fr = fi - Math.floor(fi);
      if (fr > (BAYER[((y & 3) << 2) | (x & 3)] + 0.5) / 16) fi += 1;
      let c = ramp[Math.max(0, Math.min(last, Math.floor(fi)))];
      // 苔藓与泥地：用 hash 打碎边缘，避免出现光滑的圆斑
      const moss = pn(x / 64, y / 64, 8, 13) + (hash2(x, y, 31) - 0.5) * 0.16;
      if (moss > 0.5) c = mix(c, moss > 0.68 ? mossHi : mossC, clamp((moss - 0.5) / 0.28, 0, 1) * 0.8);
      const dirt = pn(x / 64, y / 64, 8, 17) + (hash2(x, y, 37) - 0.5) * 0.14;
      if (dirt > 0.56) c = mix(c, dirtC, clamp((dirt - 0.56) / 0.3, 0, 1) * 0.65);
      // 碎石颗粒
      const g = hash2(x, y, 23);
      if (g < 0.026) c = mix(c, ramp[last], 0.55);
      else if (g > 0.988) c = mix(c, ramp[0], 0.65);
      tex[y * TEX + x] = c;
    }
  }
  // 裂缝：少量随机游走的暗线，给地面一点结构
  for (let i = 0; i < 26; i++) {
    let px = (R() * TEX) | 0, py = (R() * TEX) | 0;
    const len = 10 + ((R() * 22) | 0);
    const dirX = R() < 0.5 ? -1 : 1;
    for (let s = 0; s < len; s++) {
      if (px < 0 || py < 0 || px >= TEX || py >= TEX) break;
      tex[py * TEX + px] = hex("#0a0e11");
      if (R() < 0.4 && px + dirX >= 0 && px + dirX < TEX) tex[py * TEX + px + dirX] = hex("#141b20");
      py += R() < 0.6 ? 1 : 0;
      px += dirX * (R() < 0.35 ? 1 : 0);
    }
  }
}

/** 把烘焙地面按相机偏移铺满整帧（行拷贝，无逐像素判断）。 */
export function drawGround(f, cam) {
  if (!tex) buildTex();
  const cc = f.color;
  const offX = Math.round(cam.x - W / 2);
  const offY = Math.round(cam.y - H / 2);
  // 注意符号：屏幕像素 x 显示的是世界坐标 offX + x 处的地面，
  // 所以取样起点必须是 +offX（之前写成 -offX，导致地面朝相机移动的反方向滚）。
  const ox = ((offX % TEX) + TEX) % TEX;
  const oy = ((offY % TEX) + TEX) % TEX;
  for (let y = 0; y < H; y++) {
    const ty = (oy + y) % TEX;
    const srcRow = ty * TEX;
    const dstRow = y * W;
    const first = Math.min(W, TEX - ox);
    cc.set(tex.subarray(srcRow + ox, srcRow + ox + first), dstRow);
    if (first < W) cc.set(tex.subarray(srcRow, srcRow + (W - first)), dstRow + first);
  }
}

// ---------------------------------------------------------------- 道具

const cache = new Map();
let SEED = 1;

/** 每局换一次种子：同样的坐标会生成不同组合的墓碑/祭坛，保证"每局变化"。 */
export function setWorldSeed(s) {
  SEED = (s | 0) >>> 0;
  cache.clear();
}

function cellProps(cx, cy) {
  const key = cx + "," + cy;
  let arr = cache.get(key);
  if (arr) return arr;
  const r = rng((hash2(cx + SEED * 733, cy - SEED * 977, 91) * 4294967296) | 0);
  arr = [];
  const region = regionAt(cx * CELL + CELL / 2, cy * CELL + CELL / 2);
  const roll = r();
  const dens = region.density;
  const n = roll < 0.22 / dens ? 0 : roll < 0.80 / dens ? 1 : 2;
  for (let i = 0; i < n; i++) {
    const x = cx * CELL + 14 + r() * (CELL - 28);
    const y = cy * CELL + 14 + r() * (CELL - 28);
    const kind = pickPropKind(region, r());
    if (!kind) continue;
    arr.push({ kind, x, y, seed: r(), key: cx + "," + cy + ":" + i });
  }
  if (cache.size > 1200) cache.clear();
  cache.set(key, arr);
  return arr;
}

/** 返回镜头附近道具：实体（按 y 排序用）与地面贴花分开。 */
export function nearProps(cam, margin = 60) {
  const x0 = Math.floor((cam.x - W / 2 - margin) / CELL), x1 = Math.floor((cam.x + W / 2 + margin) / CELL);
  const y0 = Math.floor((cam.y - H / 2 - margin) / CELL), y1 = Math.floor((cam.y + H / 2 + margin) / CELL);
  const props = [], decals = [];
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    for (const pr of cellProps(cx, cy)) {
      if (pr.kind === "skull") decals.push(pr);
      else props.push(pr);
    }
  }
  return { props, decals };
}

export function propSprite(kind) {
  if (kind === "grave") return PROPS.grave;
  if (kind === "column") return PROPS.column;
  if (kind === "candle") return PROPS.candle;
  if (kind === "brazier") return PROPS.brazier;
  if (kind === "altar") return PROPS.altar;
  if (kind === "confess") return PROPS.confess;
  return ITEMS.skull;
}
