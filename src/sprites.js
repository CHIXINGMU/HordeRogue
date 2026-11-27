// 像素美术：全部手绘字符网格，用调色板换色。角色 22x32，敌人 16x24 起，Boss 48x64。
// 每个字符对应一个调色板槽位，'.' 透明；渲染时自动加 1px 描边。
import { makeSprite, spriteFromPixels, hex } from "./pixel.js";

const INK = "#07050b";

const HERO_PAL_WATCH = {
  k: INK, h: "#151b2c", H: "#27324c", d: "#3b4a6b",
  s: "#e8b78c", S: "#b98460", e: "#ffcf6a",
  r: "#a8342a", R: "#dd5a3a", c: "#1a2233", C: "#293750",
  g: "#c99a3f", G: "#ffe0a0", b: "#5a3a22", l: "#8a6420", t: "#3a2a1e",
};
const HERO_PAL_FROST = {
  k: INK, h: "#162a42", H: "#26446a", d: "#3d6290",
  s: "#e9d2cf", S: "#b8989a", e: "#aef2ff",
  r: "#3f8fb0", R: "#7fdcef", c: "#152636", C: "#254560",
  g: "#9fd8ea", G: "#e6fbff", b: "#4d7080", l: "#4a8fa6", t: "#233646",
};
const HERO_PAL_BREAKER = {
  k: INK, h: "#241813", H: "#40291d", d: "#5c3c27",
  s: "#d09062", S: "#9c6038", e: "#ffb347",
  r: "#7c4a1e", R: "#bd7830", c: "#221811", C: "#3a281b",
  g: "#c08030", G: "#ffc46a", b: "#4a2e18", l: "#8a5a2a", t: "#2b1d14",
};

const HERO_PAL_OATH = {
  k: INK, h: "#16241a", H: "#24382a", d: "#33513a",
  s: "#d9c39a", S: "#a08c60", e: "#b8f08a",
  r: "#3d6b3a", R: "#6fae5c", c: "#131f16", C: "#23392a",
  g: "#8fa83f", G: "#d6f08a", b: "#2f4226", l: "#5b7a34", t: "#1b2a1c",
};

// ------------------------------------------------------------------ 主角
// 程序化拼装：兜帽 + 斗篷 + 围巾 + 手脚，自动 1px 描边。三个角色共用骨架，
// 靠兜帽形状 / 调色板 / 手持物区分。每人生成 idle / walkA / walkB 三帧。
function pixCanvas(w, h) {
  const d = new Uint32Array(w * h);
  const px = (x, y, c) => {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && y >= 0 && x < w && y < h) d[y * w + x] = c;
  };
  const rect = (x, y, ww, hh, c) => {
    for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) px(x + i, y + j, c);
  };
  const ellipse = (cx, cy, rx, ry, c) => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny <= 1) px(x, y, c);
      }
  };
  const poly = (pts, c) => {
    const ys = pts.map((p) => p[1]);
    const y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
    for (let y = y0; y <= y1; y++) {
      const cy = y + 0.5, xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        if ((cy >= ay && cy < by) || (cy >= by && cy < ay)) {
          xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let x = Math.ceil(xs[k] - 0.5); x <= Math.floor(xs[k + 1] - 0.5); x++) px(x, y, c);
    }
  };
  const line = (x0, y0, x1, y1, c) => {
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      px(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  };
  return { w, h, d, px, rect, ellipse, poly, line };
}

/** 一套主角画法。step: 0 站立 / 1 左腿前 / 2 右腿前。 */
function drawHeroStep(pal, step = 0, opt = {}) {
  const P = {};
  for (const k in pal) if (typeof pal[k] === "string") P[k] = hex(pal[k]); else P[k] = pal[k];
  pal = P;
  const W = 24, H = 34;
  const cv = pixCanvas(W, H);
  const bob = step === 2 ? -1 : 0;
  const o = step === 1 ? 1 : step === 2 ? -1 : 0;
  const dy = bob;

  // 背后的斗篷（随风摆动）
  cv.poly([
    [8, 10 + dy], [16, 10 + dy], [20, 24 + dy], [19, 30 + dy],
    [16, 27 + dy], [13, 31 + dy], [10, 27 + dy], [5, 30 + dy], [4, 24 + dy],
  ], pal.c);
  cv.poly([[8, 12 + dy], [16, 12 + dy], [18, 25 + dy], [16, 28 + dy], [12, 29 + dy], [6, 28 + dy], [6, 25 + dy]], pal.c);

  // 腿与靴
  const legY = 22;
  cv.rect(8 + o, legY, 3, 7, pal.c);
  cv.rect(14 - o, legY, 3, 7, pal.c);
  cv.rect(7 + o, 28, 4, 3, pal.t);
  cv.rect(14 - o, 28, 4, 3, pal.t);
  cv.rect(7 + o, 28, 4, 1, pal.l);
  cv.rect(14 - o, 28, 4, 1, pal.l);

  // 斗篷主体
  cv.poly([[8.5, 11 + dy], [15.5, 11 + dy], [18, 23 + dy], [6, 23 + dy]], pal.C);
  cv.poly([[8.5, 11 + dy], [12, 11 + dy], [13, 23 + dy], [6.5, 23 + dy]], pal.c);
  cv.ellipse(12, 13 + dy, 5.8, 3.2, pal.C);
  cv.rect(11, 14 + dy, 2, 8, pal.c);

  // 手臂
  cv.poly([[6, 13 + dy], [8, 13 + dy], [7.5, 20 + dy], [4.5, 21 + dy], [4, 18 + dy]], pal.c);
  cv.poly([[6.2, 15 + dy], [7.2, 15 + dy], [6.6, 20 + dy], [5.2, 20 + dy]], pal.C);
  cv.ellipse(5, 20.5 + dy, 1.7, 1.7, pal.s);
  cv.poly([[16, 13 + dy], [18, 13 + dy], [19.5, 19 + dy], [18.5, 20.5 + dy], [17, 19 + dy]], pal.C);
  cv.poly([[17.2, 15 + dy], [18.2, 15 + dy], [19, 19 + dy], [17.8, 19 + dy]], pal.c);
  cv.ellipse(18.7, 20.2 + dy, 1.8, 1.8, pal.s);

  // 围巾
  cv.rect(6, 10 + dy, 12, 2, pal.r);
  cv.rect(6, 10 + dy, 12, 1, pal.R);
  cv.poly([[7, 11 + dy], [3, 12 + dy], [1, 15 + dy], [3, 15 + dy], [7, 13 + dy]], pal.r);
  cv.poly([[6, 12 + dy], [2, 14 + dy], [1, 15 + dy], [3, 15 + dy], [6, 13 + dy]], pal.R);

  // 兜帽
  cv.ellipse(12, 7.2 + dy, 6.0, 6.8, pal.h);
  cv.ellipse(10.8, 5.4 + dy, 4.6, 4.4, pal.H);
  cv.ellipse(12.2, 8.6 + dy, 4.9, 4.7, pal.h);
  if (opt.hood === "point") {
    cv.poly([[12, 0 + dy], [9.6, 3.4 + dy], [14.4, 3.4 + dy]], pal.h);
    cv.poly([[12, 0 + dy], [11, 3.4 + dy], [13, 3.4 + dy]], pal.H);
    cv.poly([[4.4, 8 + dy], [3.4, 10 + dy], [6, 9 + dy]], pal.g);
    cv.poly([[19.6, 8 + dy], [20.6, 10 + dy], [18, 9 + dy]], pal.g);
  } else if (opt.hood === "horn") {
    cv.poly([[6.4, 4 + dy], [4.2, 1 + dy], [5.2, 5.6 + dy]], pal.g);
    cv.poly([[17.6, 4 + dy], [19.8, 1 + dy], [18.8, 5.6 + dy]], pal.g);
    cv.poly([[4.4, 6 + dy], [3, 8 + dy], [5.6, 8.6 + dy]], pal.G);
  } else {
    cv.poly([[5.6, 5 + dy], [4.2, 8.4 + dy], [6.8, 8 + dy]], pal.H);
  }

  // 兜帽内的阴影与脸（面向右）
  cv.ellipse(12.9, 9.7 + dy, 3.1, 3.5, pal.s);
  cv.ellipse(14.3, 10.3 + dy, 1.3, 2.5, pal.S);
  cv.rect(9.4, 6.1 + dy, 7, 1, pal.h);
  cv.rect(9.8, 7.1 + dy, 1, 3, pal.h);
  cv.px(11, 9 + dy, pal.e);
  cv.px(14, 9 + dy, pal.e);
  cv.px(11, 10 + dy, pal.e);
  cv.px(14, 10 + dy, pal.e);
  cv.px(12, 12 + dy, pal.S);
  cv.px(13, 12 + dy, pal.S);

  // 腰带与扣
  cv.rect(6, 18 + dy, 12, 2, pal.b);
  cv.rect(11, 18 + dy, 2, 2, pal.g);
  return cv;
}

function heroFrames(pal, opt = {}) {
  return [0, 1, 2].map((s) => spriteFromPixels(24, 34, drawHeroStep(pal, s, opt).d, `${opt.name || "hero"}-${s}`));
}

export const HERO_SPRITES = {
  watch: heroFrames(HERO_PAL_WATCH, { name: "watch", hood: "round" }),
  frost: heroFrames(HERO_PAL_FROST, { name: "frost", hood: "point" }),
  breaker: heroFrames(HERO_PAL_BREAKER, { name: "breaker", hood: "horn" }),
  oath: heroFrames(HERO_PAL_OATH, { name: "oath", hood: "horn" }),
};

// 手持物（相对角色中心绘制）
export const HELD = {
  knife: makeSprite([
    "......kw",
    ".....kww",
    ".....kwk",
    "....kwk.",
    "....kwk.",
    "..kkwkk.",
    ".kGGGk..",
    ".kbbk...",
    "..kk....",
  ], { k: INK, w: "#eaf2ff", G: "#ffe0a0", b: "#5a3a22" }, "knife"),
  staff: makeSprite([
    "....kcCk....",
    "...kcCCCk...",
    "....kcCk....",
    ".....kl.....",
    ".....kl.....",
    ".....kl.....",
    ".....kl.....",
    ".....kl.....",
    ".....kl.....",
    ".....kl.....",
    ".....kl.....",
    ".....kl.....",
    ".....kk.....",
  ], { k: INK, l: "#3f5a6a", c: "#7fdcef", C: "#e6fbff" }, "staff"),
  axe: makeSprite([
    "..kGGGk.....",
    ".kGmmmGk....",
    "kGmmmmmGk...",
    "kGmmmmmGkk..",
    ".kGmmmGklk..",
    "..kGGGk.lk..",
    "........lk..",
    "........lk..",
    "........lk..",
    "........lk..",
    "........lk..",
    "........lk..",
    "........lk..",
    "........kk..",
  ], { k: INK, G: "#c9d2de", m: "#8a94a6", l: "#5a3a22" }, "axe"),
};

// ------------------------------------------------------------------ 敌人
const WISP_ROWS = [
  ".....kkkk.....",
  "....kcccck....",
  "...kcCCCCcck..",
  "..kcCCCCCCcck.",
  ".kcCCkkkkCCCCk",
  ".kcCkweeekCCCk",
  ".kcCkweeekCCCk",
  ".kcCCkkkkCCCCk",
  ".kcCCCCCCCCCCk",
  "..kcCCCCCCCCk.",
  "..kcCCCCCCCck.",
  "...kcCCCCCck..",
  "...kccCCCcck..",
  "....kccCcck...",
  ".....kcccck...",
  "......kkkk....",
];
const WISP_PAL = { k: INK, c: "#2f6478", C: "#7fd8ea", w: "#eafcff", e: "#0a1620" };

const GHOUL_ROWS = [
  "..................",
  "......kkkkkk......",
  ".....khHHHHhk.....",
  "....khHsssssHhk...",
  "....khssssssshk...",
  "....khsseesseshk..",
  "....khsssssssshk..",
  ".....kssSSsssk....",
  "....kksrrrrrskk...",
  "...kCccrrrrrccCk..",
  "..kCcccbbbbbccCk..",
  "..kCccbbbbbbbccCk.",
  "..kCckbbbbbbbkcCk.",
  "..kCckbbbbbbbkcCk.",
  "...kkkbbbbbbbkkk..",
  "....kCcckkkccCk...",
  "....kCck...kcCk...",
  "....kCck...kcCk...",
  "...kCck.....kcCk..",
  "...kCck.....kcCk..",
  "..kCck.......kcCk.",
  "..kllk.......kllk.",
  "..kttk.......kttk.",
  "...kk.........kk..",
];
const GHOUL_PAL = {
  k: INK, h: "#20261a", H: "#39402a", s: "#7d9463", S: "#556a42",
  e: "#e04a3a", r: "#6b2f2f", c: "#26251c", C: "#3a3828", b: "#4a4030",
  l: "#7a6a44", t: "#2b2618",
};

const ARCHER_ROWS = [
  "..................",
  "......kkkkkk......",
  ".....kHHhhHHhk....",
  "....kHhssssshHk...",
  "....kHhkkeekhHk...",
  "....kHhssssshHk...",
  ".....khssssshk....",
  "....kkkbbbbkkk....",
  "...kHhbbbbbbhHk...",
  "..kHhbbbbbbbbhHk..",
  "..kHhbkbbbbkbhHk..",
  "..kHhbkbbbbkbhHk..",
  "...kkbbbbbbbbkk...",
  "....kbbbbbbbbk....",
  "....kHhkkkkhHk....",
  "....kHhk..khHk....",
  "...kHhk....khHk...",
  "...kHhk....khHk...",
  "..kHhk......khHk..",
  "..kHhk......khHk..",
  "..kbbk......kbbk..",
  "..kbbk......kbbk..",
  "..kttk......kttk..",
  "...kk........kk...",
];
const ARCHER_PAL = {
  k: INK, h: "#2a2a22", H: "#46483a", s: "#d8d2bd", e: "#ff7a4a",
  b: "#5a4630", t: "#2b2518",
};

const BAT_ROWS = [
  "................",
  "..kk........kk..",
  ".kCCk..kk..kCCk.",
  "kCCCCkkCCkkCCCCk",
  "kCCCCCCCCCCCCCCk",
  ".kCCCCeCCeCCCCk.",
  "..kCCCCCCCCCCk..",
  "...kkCCCCCCkk...",
  ".....kkkkkk.....",
  "................",
];
const BAT_PAL = { k: INK, C: "#4a2f56", e: "#ff5a5a" };

const WARDEN_ROWS = [
  "......................",
  ".......kkkkkkkk.......",
  ".....kkHHHHHHHHkk.....",
  "....kHHssssssssHHk....",
  "....kHsssseeesssHk....",
  "....kHsssseeesssHk....",
  "....kHssssssssssHk....",
  ".....kHHssssssHHk.....",
  "...kkkkHHHHHHHHkkkk...",
  "..kHHHssssssssssHHHk..",
  ".kHHssssssssssssssHHk.",
  ".kHsssssssssssssssssk.",
  ".kHsssssssssssssssssk.",
  ".kHssSSSSSSSSSSSSsssHk",
  "..kHHssssssssssssHHk..",
  "...kkkkHHHHHHHHkkkk...",
  "......kHHssssHHk......",
  "......kHssssssHk......",
  "......kHssssssHk......",
  ".....kHHssssssHHk.....",
  ".....kHHssssssHHk.....",
  "....kHHHssssssHHHk....",
  "....kHHssssssssHHk....",
  "....kHHssssssssHHk....",
  "...kHHHssssssssHHHk...",
  "...kHHssssssssssHHk...",
  "..kHHHkkkkkkkkkkkHHk..",
  "...kkk..........kkk...",
];
const WARDEN_PAL = {
  k: INK, H: "#4a545e", s: "#6e7a86", S: "#3a424a", e: "#7ff0e0",
};

// 精英：黑铁骑士（冲锋）
const KNIGHT_ROWS = [
  "..........................",
  "...........kkkk...........",
  ".........kkGGGGkk.........",
  "........kGkHHHHkGk........",
  "........kkHHHHHHkk........",
  ".......kHHHHHHHHHHk.......",
  "......kHHkkkkkkkkHHk......",
  "......kHkrrrrrrrrkHk......",
  "......kHkrreeeerrkHk......",
  "......kHkrrrrrrrrkHk......",
  ".......kkkrrrrrrkkk.......",
  "......kkHHkkkkkkHHkk......",
  "....kkHHHHHHHHHHHHHHkk....",
  "...kHHHHHkkkkkkkkHHHHHk...",
  "..kHHHHkkGGGGGGGGkkHHHHk..",
  "..kHHHkHHHHHHHHHHHHkHHHk..",
  "..kHHHkHHHkkkkkkHHHkHHHk..",
  "..kHHkHHHHkGGGGkHHHHkHHk..",
  "..kHHkHHHHkGGGGkHHHHkHHk..",
  "...kkkHHHHkkkkkkHHHHkkk...",
  ".....kHHHHHHHHHHHHHHk.....",
  ".....kHHHHkkkkkkHHHHk.....",
  "......kHHHk....kHHHk......",
  "......kHHHk....kHHHk......",
  "......kHHHk....kHHHk......",
  ".....kHHHHk....kHHHHk.....",
  ".....kHHHHk....kHHHHk.....",
  "....kHHHHHk....kHHHHHk....",
  "....kHHHHHk....kHHHHHk....",
  "....kHHHHHk....kHHHHHk....",
  "....kGGGGGk....kGGGGGk....",
  "....kGGGGGk....kGGGGGk....",
  ".....kkkkk......kkkkk.....",
  "..........................",
];
const KNIGHT_PAL = {
  k: INK, H: "#3a2a36", G: "#8a6c3a", r: "#6b1622", e: "#ff8a4a",
};

// 精英：霜巨魔（重击）
const TROLL_ROWS = [
  "............................",
  "..........kkkkkkkk..........",
  "........kkHHHHHHHHkk........",
  ".......kHHHssssssHHHk.......",
  "......kHHssssssssssHHk......",
  "......kHssseesseeessHk......",
  "......kHssseesseeessHk......",
  "......kHHssssssssssHHk......",
  ".......kHHsskkkkssHHk.......",
  "........kkHHHHHHHHkk........",
  ".....kkkkHHHHHHHHHHkkkk.....",
  "...kkHHHHHHHHHHHHHHHHHHkk...",
  "..kHHHHssssssssssssHHHHHHk..",
  ".kHHHssssssssssssssssHHHHHk.",
  ".kHHsssssssssssssssssssHHHk.",
  ".kHsssssssssssssssssssssHHk.",
  ".kHsssssSSSSSSSSSSssssssHHk.",
  ".kHssssssssssssssssssssssHk.",
  "..kHHssssssssssssssssssHHk..",
  "...kkHHHHssssssssHHHHHHkk...",
  ".....kHHHsssssssHHHk........",
  ".....kHHssssssssHHk.........",
  ".....kHHssssssssHHk.........",
  "....kHHHssssssssHHHk........",
  "....kHHssssssssssHHk........",
  "....kHHssssssssssHHk........",
  "...kHHHssssssssssHHHk.......",
  "...kHHssssssssssssHHk.......",
  "..kHHHssssssssssssHHHk......",
  "..kHHHkkkkkkkkkkkkkHHk......",
  "..kkkk.............kkk......",
  "............................",
  "............................",
  "............................",
];
const TROLL_PAL = {
  k: INK, H: "#2f4a63", s: "#6f93ad", S: "#4a6a85", e: "#aef2ff",
};

// 精英：巫妖（召唤/弹幕）
const LICH_ROWS = [
  "......................",
  "........kkkkkk........",
  "......kkHHHHHHkk......",
  ".....kHHhhhhhhHHk.....",
  "....kHhhhhhhhhhhHk....",
  "....kHhhkkkkkkhhHk....",
  "....kHhkgeeegkhhHk....",
  "....kHhkggeeggkhhHk...",
  "....kHhhkkkkkkhhHk....",
  ".....kHhhhhhhhhHk.....",
  "....kkkHHHHHHHHkkk....",
  "...kCcccHHHHHHcccCk...",
  "..kCccccccccccccccCk..",
  "..kCcccggggggggcccCk..",
  ".kCcccgGbbbbbbGgcccCk.",
  ".kCcccbbbbbbbbbbcccCk.",
  ".kCccbbbbbbbbbbbbccCk.",
  ".kCccbbbbbbbbbbbbccCk.",
  ".kCccckbbbbbbbbkccCk..",
  "..kCccckkkkkkkkcccCk..",
  "..kCccccccccccccccCk..",
  "...kCccccccccccccCk...",
  "...kCccccccccccccCk...",
  "....kCccccccccccCk....",
  "....kCccccccccccCk....",
  ".....kCccccccccCk.....",
  ".....kCccccccccCk.....",
  "......kCccccccCk......",
  "......kCccccccCk......",
  ".......kCccccCk.......",
  ".......kCccccCk.......",
  "........kCccCk........",
  ".........kkkk.........",
  "......................",
];
const LICH_PAL = {
  k: INK, H: "#2b2140", h: "#3b2d58", s: "#b8a8cc",
  g: "#9a7ad0", G: "#e0c8ff", e: "#7ff0a0", b: "#241a33", c: "#1d1730", C: "#30264a",
};

// Boss：夜王 —— 程序化拼装，破碎王冠 + 骨面 + 胸口魔核 + 飘散下摆。两帧呼吸。
function drawBossStep(step = 0) {
  const W = 46, H = 60;
  const cv = pixCanvas(W, H);
  const C0 = {
    k: hex(INK), H: hex("#1a1526"), h: hex("#2b2340"), g: hex("#63458f"), G: hex("#a97fe0"),
    e: hex("#ff4a8a"), E: hex("#ffd0e8"), b: hex("#100d18"), s: hex("#d8cfae"), S: hex("#8f866e"),
    y: hex("#c9a24a"), Y: hex("#ffe6a8"),
  };
  const sway = step === 1 ? -1 : 0;
  const dy = step === 1 ? -1 : 0;
  // 飘散的下摆（外袍）
  cv.poly([
    [14, 16 + dy], [32, 16 + dy], [42 + sway, 52], [38, 48], [34, 56], [29, 50], [23, 58],
    [17, 50], [12, 56], [8, 48], [4 + sway, 52],
  ], C0.b);
  // 长袍主体
  cv.poly([[15, 18 + dy], [31, 18 + dy], [37, 50], [9, 50]], C0.H);
  cv.poly([[19, 20 + dy], [27, 20 + dy], [30, 50], [16, 50]], C0.h);
  // 腰带与裂口
  cv.poly([[11, 43], [35, 43], [36, 47], [10, 47]], C0.g);
  for (let i = 0; i < 6; i++) cv.rect(13 + i * 4, 44, 2, 2, C0.k);
  // 胸口魔核
  cv.ellipse(23, 31 + dy, 9.5, 10.5, C0.g);
  cv.ellipse(23, 31 + dy, 7.4, 8.4, C0.h);
  cv.ellipse(23, 30 + dy, 4.4, 5.4, C0.e);
  cv.ellipse(23, 30 + dy, 2.2, 3.0, C0.E);
  // 肋骨 / 护甲纹路
  for (let i = 0; i < 3; i++) cv.line(14, 25 + i * 3 + dy, 19, 24 + i * 3 + dy, C0.G);
  for (let i = 0; i < 3; i++) cv.line(32, 25 + i * 3 + dy, 27, 24 + i * 3 + dy, C0.G);
  // 肩甲
  cv.ellipse(10, 22 + dy, 7, 5.5, C0.g);
  cv.ellipse(36, 22 + dy, 7, 5.5, C0.g);
  cv.ellipse(10, 21 + dy, 5.5, 4, C0.G);
  cv.ellipse(36, 21 + dy, 5.5, 4, C0.G);
  cv.poly([[5, 19 + dy], [3, 12 + dy], [8, 16 + dy]], C0.y);
  cv.poly([[41, 19 + dy], [43, 12 + dy], [38, 16 + dy]], C0.y);
  // 手臂与爪
  cv.poly([[7, 25 + dy], [11, 25 + dy], [12, 41], [8, 41]], C0.H);
  cv.poly([[35, 25 + dy], [39, 25 + dy], [38, 41], [34, 41]], C0.H);
  cv.ellipse(10, 43, 3.4, 3, C0.g);
  cv.ellipse(36, 43, 3.4, 3, C0.g);
  for (let i = 0; i < 3; i++) cv.poly([[8 + i * 2, 45], [7 + i * 2, 49], [9.5 + i * 2, 45]], C0.s);
  for (let i = 0; i < 3; i++) cv.poly([[34 + i * 2, 45], [33 + i * 2, 49], [35.5 + i * 2, 45]], C0.s);
  // 颈与头
  cv.rect(21, 18 + dy, 4, 4, C0.h);
  cv.ellipse(23, 12 + dy, 6.6, 7.2, C0.H);
  cv.ellipse(23, 13 + dy, 4.6, 4.2, C0.s);
  cv.ellipse(23, 15 + dy, 3.6, 2.2, C0.S);
  cv.px(21, 12 + dy, C0.e); cv.px(22, 12 + dy, C0.e);
  cv.px(24, 12 + dy, C0.e); cv.px(25, 12 + dy, C0.e);
  // 口部栅格
  cv.rect(20, 16 + dy, 6, 1, C0.k);
  for (let i = 0; i < 3; i++) cv.px(21 + i * 2, 17 + dy, C0.k);
  // 王冠
  cv.rect(16, 5 + dy, 14, 2, C0.y);
  cv.rect(16, 6 + dy, 14, 1, C0.Y);
  const spikes = [[17, 5], [20, 5], [23, 5], [26, 5], [29, 5]];
  spikes.forEach(([x], i) => {
    const top = i === 2 ? -1 : i % 2 ? 1 : 0;
    cv.poly([[x - 1.6, 5 + dy], [x, top + dy], [x + 1.6, 5 + dy]], C0.y);
    cv.poly([[x - 0.9, 4 + dy], [x, top + 1.4 + dy], [x + 0.9, 4 + dy]], C0.Y);
    cv.px(x, top + 2 + dy, C0.e);
  });
  // 肩甲上的碎晶
  cv.px(6, 18 + dy, C0.e); cv.px(40, 18 + dy, C0.e);
  return cv;
}
const BOSS_FRAMES = [0, 1].map((s) => spriteFromPixels(46, 60, drawBossStep(s).d, `boss-${s}`));

// ------------------------------------------------------------------ 道具 / 场景
const GEM_ROWS = [
  ".kk.",
  "kcCk",
  "kCCk",
  ".kk.",
];
const GEM_PAL = { k: INK, c: "#2a7a9a", C: "#8feaff" };
const GEM_BIG_ROWS = [
  ".kkk.",
  "kccCk",
  "kcCCC",
  "kccCk",
  ".kkk.",
];

const HEART_ROWS = [
  ".kk..kk.",
  "krrkkrrk",
  "krRrrrrk",
  "krrrrrrk",
  ".krrrrk.",
  "..krrk..",
  "...kk...",
  "........",
];
const HEART_PAL = { k: INK, r: "#a82434", R: "#ff8a90" };

const CHEST_ROWS = [
  "..kkkkkkkkkk..",
  ".kGGGGGGGGGGk.",
  "kGgbbbbbbbbGgk",
  "kGgbbbbbbbbGgk",
  "kGGGGGGGGGGGGk",
  "kGgbbbbbbbbGgk",
  "kGgbbyyyybbbGk",
  "kGgbbyGGybbbGk",
  "kGgbbbyybbbbGk",
  "kGgbbbbbbbbbbk",
  "kGGGGGGGGGGGGk",
  ".kkkkkkkkkkkk.",
  "..............",
  "..............",
];
const CHEST_PAL = { k: INK, G: "#8a6420", g: "#d3a447", b: "#5a3a22", y: "#ffd166" };

const GRAVE_ROWS = [
  "..kkkk..",
  ".kHHHHk.",
  "kHHHHHHk",
  "kHHHHHHk",
  "kHkHHkHk",
  "kHHHHHHk",
  "kHHHHHHk",
  "kHHHHHHk",
  "kHHHHHHk",
  "kHHHHHHk",
  "kHHHHHHk",
  "kkkkkkkk",
  "........",
];
const GRAVE_PAL = { k: INK, H: "#4a515c" };

const COLUMN_ROWS = [
  "..kkkkkk..",
  ".kHHHHHHk.",
  "kHHHHHHHHk",
  "kkkkkkkkkk",
  "..kHHHHk..",
  "..kHHHHk..",
  "..kHHHHk..",
  "..kHHHHk..",
  "..kHHHHk..",
  "..kHHHHk..",
  "..kHHHHk..",
  "..kHHHHk..",
  "..kHHHHk..",
  "..kHHHHk..",
  "..kHHHHk..",
  "..kHHHHk..",
  "..kHHHHk..",
  ".kHHHHHHk.",
  ".kHHHHHHk.",
  "kkkkkkkkkk",
  "kHHHHHHHHk",
  "kkkkkkkkkk",
];
const COLUMN_PAL = { k: INK, H: "#454e5c" };

const CANDLE_ROWS = [
  "..k..",
  ".kek.",
  ".kwk.",
  ".kwk.",
  ".kHk.",
  ".kHk.",
  ".kHk.",
  "kHHHk",
  "kkkkk",
];
const CANDLE_PAL = { k: INK, w: "#ffe6a8", e: "#ff9a45", H: "#8a8476" };

const BRAZIER_ROWS = [
  ".....kkkkkk.....",
  "...kkHHHHHHkk...",
  "..kHHHkkkkHHHk..",
  ".kHHHk....kHHHk.",
  ".kHHk......kHHk.",
  ".kHHk......kHHk.",
  "..kHHk....kHHk..",
  "...kHHkkkkHHk...",
  "....kHHHHHHk....",
  ".....kHHHHk.....",
  "......kHHk......",
  "......kHHk......",
  "......kHHk......",
  ".....kHHHHk.....",
  "....kHHHHHHk....",
  "...kkkkkkkkkk...",
  "................",
  "................",
];
const BRAZIER_PAL = { k: INK, H: "#4a515c" };

// 祭坛：石台 + 中央紫焰，触碰后开启一次二选一
const ALTAR_ROWS = [
  "......kkkk......",
  ".....kwwwwk.....",
  ".....kwsswk.....",
  "....kkkkkkkk....",
  "...kwwwwwwwwk...",
  "...kwskFFskwk...",
  "...kwskFFskwk...",
  "....kkkkkkkk....",
  ".....ksssk......",
  ".....ksssk......",
  "...kkkssskkk....",
  "..kwwwwwwwwwk...",
  "..kkkkkkkkkkk...",
];
const ALTAR_PAL = { k: INK, s: "#4a4f5b", w: "#6c7382", f: "#7a4fb8", F: "#d9b6ff" };

// 忏悔室：木格小屋，中间一格透出微光（触碰后给一次"回应"）
const CONFESS_ROWS = [
  "......kFk......",
  "......kFk......",
  ".....kkFkk.....",
  "....kwwwwwk....",
  "...kwwwwwdwk...",
  "..kwddddddwwk..",
  "..kwdqqqqdwwk..",
  "..kwdqFFqdwFk..",
  "..kwdqFFqdwwk..",
  "..kwdqqqqdwwk..",
  "..kwddddddwwk..",
  "..kwddddddwwk..",
  "..kwdqqqqdwwk..",
  "..kwdqFFqdwwk..",
  "..kwdqqqqdwwk..",
  "..kwddddddwwk..",
  "..kwddddddwwk..",
  "..kkkkkkkkkkk..",
  ".kwwwwwwwwwwwk.",
  "kkkkkkkkkkkkkkk",
];
const CONFESS_PAL = { k: INK, w: "#6b543f", d: "#3b2c22", q: "#1b1310", F: "#ffe6a8" };

export const PROPS = {
  grave: makeSprite(GRAVE_ROWS, GRAVE_PAL, "grave"),
  column: makeSprite(COLUMN_ROWS, COLUMN_PAL, "column"),
  candle: makeSprite(CANDLE_ROWS, CANDLE_PAL, "candle"),
  brazier: makeSprite(BRAZIER_ROWS, BRAZIER_PAL, "brazier"),
  altar: makeSprite(ALTAR_ROWS, ALTAR_PAL, "altar"),
  confess: makeSprite(CONFESS_ROWS, CONFESS_PAL, "confess"),
};

const SKULL_ROWS = [
  ".kkkkk.",
  "kHHHHHk",
  "kHkkkHk",
  "kHHHHHk",
  ".kHHHk.",
  "..kkk..",
];

export const ENEMY_SPRITES = {
  wisp: makeSprite(WISP_ROWS, WISP_PAL, "wisp"),
  ghoul: makeSprite(GHOUL_ROWS, GHOUL_PAL, "ghoul"),
  archer: makeSprite(ARCHER_ROWS, ARCHER_PAL, "archer"),
  bat: makeSprite(BAT_ROWS, BAT_PAL, "bat"),
  warden: makeSprite(WARDEN_ROWS, WARDEN_PAL, "warden"),
  knight: makeSprite(KNIGHT_ROWS, KNIGHT_PAL, "knight"),
  troll: makeSprite(TROLL_ROWS, TROLL_PAL, "troll"),
  lich: makeSprite(LICH_ROWS, LICH_PAL, "lich"),
  boss: BOSS_FRAMES[0],
  bossB: BOSS_FRAMES[1],
};

export const ITEMS = {
  gem1: makeSprite(GEM_ROWS, GEM_PAL, "gem1"),
  gem2: makeSprite(GEM_BIG_ROWS, { k: INK, c: "#2a8a5a", C: "#8fffb0" }, "gem2"),
  gem3: makeSprite(GEM_BIG_ROWS, { k: INK, c: "#6a3a9a", C: "#d0a0ff" }, "gem3"),
  gem4: makeSprite(GEM_BIG_ROWS, { k: INK, c: "#9a6a20", C: "#ffe9a8" }, "gem4"),
  heart: makeSprite(HEART_ROWS, HEART_PAL, "heart"),
  chest: makeSprite(CHEST_ROWS, CHEST_PAL, "chest"),
  skull: makeSprite(SKULL_ROWS, { k: INK, H: "#cfc7ae" }, "skull"),
};

// 装饰用的小图形（程序化，无字符画）
export const DECOR = { skull: ITEMS.skull };

// 脚步锚点：从底往上找第一行非空像素，渲染时用 y - spr.foot 对齐地面。
function anchor(spr) {
  let foot = spr.h - 1;
  for (let y = spr.h - 1; y >= 0; y--) {
    let any = false;
    for (let x = 0; x < spr.w; x++) if (spr.data[y * spr.w + x]) { any = true; break; }
    if (any) { foot = y; break; }
  }
  spr.foot = foot;
  return spr;
}
for (const k in HERO_SPRITES) HERO_SPRITES[k].forEach(anchor);
for (const k in ENEMY_SPRITES) anchor(ENEMY_SPRITES[k]);
for (const k in ITEMS) anchor(ITEMS[k]);
for (const k in PROPS) anchor(PROPS[k]);
for (const k in HELD) anchor(HELD[k]);
