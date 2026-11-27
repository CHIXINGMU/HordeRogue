// 地图区域：按世界坐标划分生物群系。区域用格点噪声生成，保证成片而不是棋盘格。
import { hash2, hex } from "./pixel.js";

export const REGION_CELL = 1600; // 一个区域大约 1600 世界单位的尺度（直着走约 18 秒穿过）
const CACHE = new Map();

export const REGIONS = {
  graveyard: {
    id: "graveyard",
    name: "墓园",
    tag: "GRAVEYARD",
    sub: "灰烬与旧名",
    tint: hex("#182433"),
    tintK: 0.17,
    density: 1.0,
    spawnMul: 1.0,
    xpMul: 1.0,
    props: { altar: 0.026, grave: 0.33, column: 0.14, candle: 0.11, brazier: 0.05, skull: 0.344 },
    enemies: { ghoul: 1.3, archer: 1.15 },
    accent: "#cfd8e8",
  },
  swamp: {
    id: "swamp",
    name: "沼地",
    tag: "SWAMP",
    sub: "腐草与萤火",
    tint: hex("#1a2a1c"),
    tintK: 0.22,
    density: 0.82,
    spawnMul: 1.16,
    xpMul: 1.12,
    props: { altar: 0.06, confess: 0.02, grave: 0.09, column: 0.05, candle: 0.03, brazier: 0.03, skull: 0.72 },
    enemies: { wisp: 1.55, bat: 1.5, troll: 1.25 },
    accent: "#a8d08a",
  },
  chapel: {
    id: "chapel",
    name: "教堂废墟",
    tag: "CHAPEL RUIN",
    sub: "熄灭的圣所",
    tint: hex("#241d2e"),
    tintK: 0.24,
    density: 1.12,
    spawnMul: 0.9,
    xpMul: 1.22,
    props: { altar: 0.05, confess: 0.035, grave: 0.16, column: 0.42, candle: 0.23, brazier: 0.105, skull: 0.0 },
    enemies: { knight: 1.45, lich: 1.7, warden: 1.2 },
    accent: "#c9a6ef",
  },
  ashen: {
    id: "ashen",
    name: "灰烬荒原",
    tag: "ASHEN WASTE",
    sub: "这里没有影子",
    tint: hex("#2a1a14"),
    tintK: 0.26,
    density: 0.7,
    spawnMul: 1.1,
    xpMul: 1.45,
    props: { altar: 0.05, grave: 0.06, column: 0.14, candle: 0.05, brazier: 0.36, skull: 0.34 },
    enemies: { troll: 1.6, knight: 1.3, warden: 1.2 },
    accent: "#f0a070",
  },
};

const ORDER = ["altar", "confess", "grave", "column", "candle", "brazier", "skull"];

function smooth(t) { return t * t * (3 - 2 * t); }

// 双线性插值的格点噪声：值在 [0,1)，等值线自然成片
export function regionNoise(x, y) {
  const cx = x / REGION_CELL, cy = y / REGION_CELL;
  const x0 = Math.floor(cx), y0 = Math.floor(cy);
  const fx = smooth(cx - x0), fy = smooth(cy - y0);
  const h = (ix, iy) => hash2(ix, iy, 777);
  const a = h(x0, y0), b = h(x0 + 1, y0);
  const c = h(x0, y0 + 1), d = h(x0 + 1, y0 + 1);
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

export function regionIdAt(x, y) {
  // 出生点周围固定是墓园，避免开局就掉进灰烬荒原
  if (x * x + y * y < 560 * 560) return "graveyard";
  const n = regionNoise(x, y);
  if (n < 0.40) return "graveyard";
  if (n < 0.585) return "swamp";
  if (n < 0.80) return "chapel";
  return "ashen";
}

// 按 96 世界单位缓存，渲染每帧要查几千次
export function regionAt(x, y) {
  const kx = Math.floor(x / 96), ky = Math.floor(y / 96);
  const key = kx + "," + ky;
  let r = CACHE.get(key);
  if (r === undefined) {
    r = REGIONS[regionIdAt(kx * 96 + 48, ky * 96 + 48)];
    if (CACHE.size > 6000) CACHE.clear();
    CACHE.set(key, r);
  }
  return r;
}

export function clearRegionCache() { CACHE.clear(); }

// 给定 0..1 的随机数，按该区域的权重抽出道具种类（返回 null 表示这一格是空的）
export function pickPropKind(region, roll) {
  const w = region.props;
  let acc = 0;
  for (const key of ORDER) {
    acc += w[key] || 0;
    if (roll < acc) return key;
  }
  return null;
}
