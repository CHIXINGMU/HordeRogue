// 软渲染基础：帧缓冲、调色板、精灵、光照、文字。
// 整个游戏世界画进 pixelfx 的 color+light 双缓冲，最后 composite 一次上屏。
import {
  createFrame, clearFrame, composite, painterFor, hex, mix, clamp,
} from "../vendor/pixelfx/src/core/index.js";

export const W = 360;
export const H = 720;
export const TAU = Math.PI * 2;

const hx = (s) => hex(s);

// CSS 用的十六进制（DOM UI 与 canvas 共用一套颜色）
export const CSS = {
  ink: "#08060c", void: "#0b0a12", night: "#0e0d18",
  ground: "#151d24", ground2: "#192429", moss: "#20302b", mossHi: "#2b4238",
  dirt: "#221d18", dirtHi: "#2d271f",
  stone: "#2b323d", stoneHi: "#3d4855", stoneLo: "#1e242c",
  bone: "#cfc7ae", boneLo: "#8b8471", blood: "#5c1e29", bloodHi: "#8f2f3c",
  ember: "#ff9a45", emberHi: "#ffe6a8", emberLo: "#a84c1e",
  moon: "#9fe3f2", moonLo: "#4a8fa6",
  gold: "#e0b04a", goldHi: "#ffe9a8", goldLo: "#8a6420",
  hp: "#c23a4b", hpLo: "#5e1a24", xp: "#58c8f0", xpLo: "#1d4d63",
  frenzy: "#ff5a3c",
  panel: "#15111c", panelHi: "#221c2c", line: "#3a3048",
  text: "#e8dfc8", textDim: "#a29680",
  purple: "#8a5cd6", green: "#6fcf7c", blue: "#5aa9e6", red: "#e0574f",
};

export const C = {
  ink: hx(CSS.ink), void: hx(CSS.void), night: hx(CSS.night),
  ground: hx(CSS.ground), ground2: hx(CSS.ground2), moss: hx(CSS.moss), mossHi: hx(CSS.mossHi),
  dirt: hx(CSS.dirt), dirtHi: hx(CSS.dirtHi),
  stone: hx(CSS.stone), stoneHi: hx(CSS.stoneHi), stoneLo: hx(CSS.stoneLo),
  bone: hx(CSS.bone), boneLo: hx(CSS.boneLo), blood: hx(CSS.blood), bloodHi: hx(CSS.bloodHi),
  ember: hx(CSS.ember), emberHi: hx(CSS.emberHi), emberLo: hx(CSS.emberLo),
  moon: hx(CSS.moon), moonLo: hx(CSS.moonLo),
  gold: hx(CSS.gold), goldHi: hx(CSS.goldHi), goldLo: hx(CSS.goldLo),
  hp: hx(CSS.hp), hpLo: hx(CSS.hpLo), xp: hx(CSS.xp), xpLo: hx(CSS.xpLo),
  frenzy: hx(CSS.frenzy), purple: hx(CSS.purple), green: hx(CSS.green), blue: hx(CSS.blue),
  red: hx(CSS.red), white: 0xffffffff,
  text: hx(CSS.text), textDim: hx(CSS.textDim),
};

export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x, y) => (BAYER[((y & 3) << 2) | (x & 3)] + 0.5) / 16;

export function newFrame(w = W, h = H) {
  return createFrame(w, h);
}

export function blitFrame(frame, out, bg = C.void) {
  return composite(frame, out, bg, 1);
}

// ---------------------------------------------------------------- 基础绘制

export function fillRect(f, x, y, w, h, c) {
  const x0 = Math.max(0, Math.floor(x)), x1 = Math.min(f.w, Math.ceil(x + w));
  const y0 = Math.max(0, Math.floor(y)), y1 = Math.min(f.h, Math.ceil(y + h));
  const Cc = f.color;
  for (let py = y0; py < y1; py++) {
    const row = py * f.w;
    Cc.fill(c, row + x0, row + x1);
  }
}

export function rectLine(f, x, y, w, h, c) {
  fillRect(f, x, y, w, 1, c);
  fillRect(f, x, y + h - 1, w, 1, c);
  fillRect(f, x, y, 1, h, c);
  fillRect(f, x + w - 1, y, 1, h, c);
}

export function pixel(f, x, y, c) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= f.w || y >= f.h) return;
  f.color[y * f.w + x] = c;
}

export function pixelA(f, x, y, c, a) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= f.w || y >= f.h) return;
  if (a < 1 && a <= bayer(x, y)) return;
  f.color[y * f.w + x] = c;
}

export function line(f, x0, y0, x1, y1, c, a = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    pixelA(f, x0, y0, c, a);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

export function circleLine(f, cx, cy, r, c, a = 1, width = 1) {
  const rr = r * r;
  const r0 = (r - width) * (r - width);
  const x0 = Math.max(0, Math.floor(cx - r - 1)), x1 = Math.min(f.w - 1, Math.ceil(cx + r + 1));
  const y0 = Math.max(0, Math.floor(cy - r - 1)), y1 = Math.min(f.h - 1, Math.ceil(cy + r + 1));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = dx * dx + dy * dy;
    if (d <= rr && d >= r0) pixelA(f, x, y, c, a);
  }
}

export function disc(f, cx, cy, r, c, a = 1) {
  const rr = r * r;
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(f.w - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(f.h - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
    if (dx * dx + dy * dy <= rr) pixelA(f, x, y, c, a);
  }
}

// ---------------------------------------------------------------- 文字

export function text(f, str, x, y, c, o = {}) {
  const p = painterFor(f);
  p.place(0, 0);
  p.text(String(str), x, y, c, o);
}

export function measureText(str, font = "mini", scale = 1) {
  const p = painterFor(nullFrame);
  return p.measure(str, { font, scale });
}

const nullFrame = createFrame(1, 1);

// ---------------------------------------------------------------- 精灵

/**
 * 从字符网格编译精灵。pal: { 字符 -> '#hex' | 颜色 }。'.' 与空格为透明。
 * 预编译翻转版本和 1px 描边，运行时零分配。
 */
export function makeSprite(rows, pal, name = "") {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  if (typeof console !== "undefined" && rows.some((r) => r.length !== w) && !makeSprite.warned?.has(name)) {
    makeSprite.warned ??= new Set();
    makeSprite.warned.add(name);
    console.warn(`[sprite] ${name}: ragged rows`, rows.map((r) => r.length).join(","));
  }
  const data = new Uint32Array(w * h);
  const mask = new Uint8Array(w * h);
  const cache = {};
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === "." || ch === " ") continue;
      let c = cache[ch];
      if (c === undefined) c = cache[ch] = (typeof pal[ch] === "string" ? hex(pal[ch]) : pal[ch]) || C.ink;
      data[y * w + x] = c;
      mask[y * w + x] = 1;
    }
  }
  const flipData = new Uint32Array(w * h);
  const flipMask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    flipData[y * w + (w - 1 - x)] = data[y * w + x];
    flipMask[y * w + (w - 1 - x)] = mask[y * w + x];
  }
  const outline = outlineOf(mask, w, h);
  const flipOutline = outlineOf(flipMask, w, h);
  return { name, w, h, data, mask, flipData, flipMask, outline, flipOutline, foot: footOf(mask, w, h), selfOutlined: !!(pal.k || pal.__selfOutlined) };
}

/** 精灵脚底锚点：最后一个有像素的行（用于站在 y 坐标上）。 */
function footOf(mask, w, h) {
  for (let y = h - 1; y >= 0; y--) {
    for (let x = 0; x < w; x++) if (mask[y * w + x]) return y + 1;
  }
  return h;
}

/** 从像素画布生成精灵（不带描边数据，绘制时自动描边）。 */
export function spriteFromPixels(w, h, data, name = "") {
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < data.length; i++) if (data[i]) mask[i] = 1;
  const flipData = new Uint32Array(w * h);
  const flipMask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    flipData[y * w + (w - 1 - x)] = data[y * w + x];
    flipMask[y * w + (w - 1 - x)] = mask[y * w + x];
  }
  const outline = outlineOf(mask, w, h);
  const flipOutline = outlineOf(flipMask, w, h);
  return { name, w, h, data, mask, flipData, flipMask, outline, flipOutline, foot: footOf(mask, w, h), selfOutlined: false };
}

function outlineOf(mask, w, h) {
  const out = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (mask[y * w + x]) continue;
    if ((x > 0 && mask[y * w + x - 1]) || (x < w - 1 && mask[y * w + x + 1]) ||
        (y > 0 && mask[(y - 1) * w + x]) || (y < h - 1 && mask[(y + 1) * w + x])) out.push(x, y);
  }
  return out;
}

/** 用一组调色板覆盖替换精灵的某些颜色，返回新精灵（用于精英/角色换色）。 */
export function recolorSprite(spr, map) {
  const { w, h } = spr;
  const data = new Uint32Array(spr.data);
  const flipData = new Uint32Array(spr.flipData);
  for (let i = 0; i < data.length; i++) {
    if (map[data[i]] !== undefined) { data[i] = map[data[i]]; flipData[w * h - 1 - i] = data[i]; }
  }
  return { ...spr, data, flipData };
}

/**
 * 画精灵，坐标为左上角。o: {flip, flash(0..1), alpha, outline(Color|false), shadow}
 * flash 高时整只画成白剪影（受击闪白），这是像素游戏里最清晰的反馈。
 */
export function drawSprite(f, spr, x, y, o = {}) {
  if (!spr) return;
  const dx = Math.round(x), dy = Math.round(y);
  if (dx + spr.w < 0 || dy + spr.h < 0 || dx > f.w || dy > f.h) return;
  const w = spr.w, h = spr.h, fw = f.w, fh = f.h, Cc = f.color;
  const flip = !!o.flip;
  const data = flip ? spr.flipData : spr.data;
  const outline = flip ? spr.flipOutline : spr.outline;
  const alpha = o.alpha ?? 1;
  const outlineColor = o.outline === false || (o.outline === undefined && spr.selfOutlined) ? 0 : (o.outline ?? C.ink);
  const flash = o.flash ?? 0;
  const useFlash = flash > 0.34;
  if (outlineColor) {
    for (let i = 0; i < outline.length; i += 2) {
      const px = dx + outline[i], py = dy + outline[i + 1];
      if (px < 0 || py < 0 || px >= fw || py >= fh) continue;
      if (alpha < 1 && alpha <= bayer(px, py)) continue;
      Cc[py * fw + px] = outlineColor;
    }
  }
  for (let sy = 0; sy < h; sy++) {
    const py = dy + sy;
    if (py < 0 || py >= fh) continue;
    const row = py * fw;
    for (let sx = 0; sx < w; sx++) {
      const c = data[sy * w + sx];
      if (!c) continue;
      const px = dx + sx;
      if (px < 0 || px >= fw) continue;
      if (alpha < 1 && alpha <= bayer(px, py)) continue;
      Cc[row + px] = useFlash ? C.white : (flash > 0 ? mix(c, C.white, flash) : c);
    }
  }
}

// 接触阴影：把地面颜色按椭圆权重乘法压暗，而不是直接涂黑点。
// 直接涂 C.ink 会让阴影变成一圈"噪点"，在暗场景里几乎看不见，
// 敌人就会显得悬在地面上；乘法压暗能保留地面纹理，落地感更强。
export function drawShadow(f, cx, footY, rx, ry, a = 0.5) {
  const cy = footY + ry * 0.35;
  const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(f.w - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(footY - ry * 0.8)), y1 = Math.min(f.h - 1, Math.ceil(cy + ry));
  const Cc = f.color;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
      const d = nx * nx + ny * ny;
      if (d > 1) continue;
      const i = y * f.w + x, c = Cc[i];
      if (!c) continue;
      // 越靠边缘越淡；d 已经归一化，0 是中心
      const k = a * (1 - d * 0.72);
      const r = ((c & 255) * (1 - k)) | 0;
      const g = (((c >>> 8) & 255) * (1 - k)) | 0;
      const b = (((c >>> 16) & 255) * (1 - k)) | 0;
      Cc[i] = 0xff000000 | (b << 16) | (g << 8) | r;
    }
  }
}

/** 生成精灵的 canvas（UI 图标用），最近邻放大，透明背景。 */
export function spriteCanvas(spr, scale = 2, bg = null) {
  const small = document.createElement("canvas");
  small.width = spr.w; small.height = spr.h;
  const sctx = small.getContext("2d");
  const img = sctx.createImageData(spr.w, spr.h);
  for (let i = 0; i < spr.data.length; i++) {
    const c = spr.data[i];
    if (!c) continue;
    img.data[i * 4] = c & 255;
    img.data[i * 4 + 1] = (c >>> 8) & 255;
    img.data[i * 4 + 2] = (c >>> 16) & 255;
    img.data[i * 4 + 3] = (c >>> 24) & 255;
  }
  sctx.putImageData(img, 0, 0);
  const cv = document.createElement("canvas");
  cv.width = spr.w * scale; cv.height = spr.h * scale;
  const ctx = cv.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, cv.width, cv.height); }
  ctx.drawImage(small, 0, 0, cv.width, cv.height);
  return cv;
}

// ---------------------------------------------------------------- 光照

/** 向 light 缓冲叠加一团径向光。color 为打包颜色，k 为强度。 */
export function addLight(f, x, y, r, color, k = 0.4, hole = 0) {
  if (r < 1 || k <= 0.002) return;
  const L = f.light, fw = f.w, fh = f.h;
  const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(fw - 1, Math.ceil(x + r));
  const y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(fh - 1, Math.ceil(y + r));
  const cr = color & 255, cg = (color >>> 8) & 255, cb = (color >>> 16) & 255;
  const inv = 1 / r;
  for (let py = y0; py <= y1; py++) {
    const dy = (py + 0.5 - y) * inv;
    for (let px = x0; px <= x1; px++) {
      const dx = (px + 0.5 - x) * inv, d = dx * dx + dy * dy;
      if (d >= 1) continue;
      const dd = Math.sqrt(d);
      let f0 = 1 - dd;
      if (hole > 0) { const h = (dd * r) / hole; f0 *= h >= 1 ? 1 : h * h; }
      const kk = f0 * f0 * k;
      const i = py * fw + px, cur = L[i];
      const nr = Math.min(255, (cur & 255) + cr * kk) | 0;
      const ng = Math.min(255, ((cur >>> 8) & 255) + cg * kk) | 0;
      const nb = Math.min(255, ((cur >>> 16) & 255) + cb * kk) | 0;
      L[i] = 0xff000000 | (nb << 16) | (ng << 8) | nr;
    }
  }
}

/**
 * 统一压暗：光源列表 + 环境光 + 屏幕暗角。颜色按比例混向 tint（不是直接涂黑），
 * 再叠一层 Bayer 颗粒，得到“只有火光照亮的一小圈”的夜战氛围而不糊成一团噪点。
 */
export function shadeDarkness(f, lights, ambient = 0.2, tint = C.void, vignette = 0.42, extra = 0) {
  const { w, h, color: Cc } = f;
  const BLK = 4;
  const cx0 = w / 2, cy0 = h / 2;
  const tr = tint & 255, tg = (tint >>> 8) & 255, tb = (tint >>> 16) & 255;
  for (let by = 0; by < h; by += BLK) {
    for (let bx = 0; bx < w; bx += BLK) {
      const cx = bx + 2, cy = by + 2;
      let lit = 0;
      for (let li = 0; li < lights.length; li++) {
        const L = lights[li];
        const dx = cx - L.x, dy = cy - L.y, d2 = dx * dx + dy * dy;
        if (d2 >= L.r * L.r) continue;
        const f0 = 1 - Math.sqrt(d2) / L.r;
        lit += f0 * f0 * L.k;
      }
      const vx = (cx - cx0) / cx0, vy = (cy - cy0) / cy0;
      const vig = Math.min(1, Math.max(0, (vx * vx * 0.6 + vy * vy * 0.4 - 0.30) / 0.9)) * vignette;
      const dark = clamp(1 - ambient - lit + vig + extra, 0, 0.95);
      if (dark < 0.004) continue;
      for (let y = 0; y < BLK; y++) {
        const py = by + y;
        if (py >= h) break;
        const row = py * w;
        for (let x = 0; x < BLK; x++) {
          const px = bx + x;
          if (px >= w) break;
          // Bayer 只做 ±0.035 的颗粒，避免大块抖动噪点
          const grain = ((BAYER[((py & 3) << 2) | (px & 3)] + 0.5) / 16 - 0.5) * 0.04;
          const k = Math.min(1, Math.max(0, dark + grain));
          const c = Cc[row + px];
          if (!c) continue;
          const r = c & 255, g = (c >>> 8) & 255, b = (c >>> 16) & 255;
          Cc[row + px] = 0xff000000 |
            (((b + (tb - b) * k) | 0) << 16) |
            (((g + (tg - g) * k) | 0) << 8) |
            ((r + (tr - r) * k) | 0);
        }
      }
    }
  }
}

// ---------------------------------------------------------------- 随机

/** 确定性 hash → 0..1 */
export function hash2(x, y, s = 0) {
  let n = (x | 0) * 374761393 + (y | 0) * 668265263 + (s | 0) * 1442695041;
  n = (n ^ (n >>> 13)) * 1274126177;
  n = n ^ (n >>> 16);
  return (n >>> 0) / 4294967296;
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export { clearFrame, composite, hex, mix, clamp };
