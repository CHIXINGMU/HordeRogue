// 局外存档：结晶与永久强化，localStorage。
import { META_UPGRADES, DIFFICULTIES } from "./content.js";

const KEY = "horderogue.save.v1";
const MAX_HISTORY = 20;
const MAX_DAILY_DAYS = 7;

// 每日成绩：只留最近几天，键必须是 YYYY-MM-DD
function sanitizeDaily(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  const keys = Object.keys(raw).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && raw[k] && typeof raw[k] === "object");
  keys.sort();
  for (const k of keys.slice(-MAX_DAILY_DAYS)) {
    const v = raw[k];
    out[k] = {
      runs: Math.max(0, v.runs | 0),
      best: v.best && typeof v.best === "object"
        ? { time: Math.max(0, v.best.time | 0), kills: Math.max(0, v.best.kills | 0), level: Math.max(0, v.best.level | 0) }
        : null,
    };
  }
  return out;
}

// 设置项：音量用 0~3 四档（关/低/中/满），开关用 0/1。
const DEFAULT_SETTINGS = {
  music: 3,
  sfx: 3,
  shake: 1,
  flash: 1,
  numbers: 1,
};

const DEFAULT = {
  crystals: 0,
  upgrades: {},
  best: { time: 0, kills: 0, level: 0 },
  runs: 0,
  muted: false,
  settings: { ...DEFAULT_SETTINGS },
  // 难度档：difficulty 是当前选中的档位，unlocked 是已解锁的档数（1~3）。
  // 通关一档才解锁下一档；老存档没有这两个字段时按 0 / 1 兜底。
  difficulty: 0,
  unlocked: 1,
  // 每档最好成绩，键是档位 id
  bestByDiff: {},
  // 最近 20 局的流水（跨难度、含每日挑战）
  history: [],
  // 每日挑战成绩：键是 "2026-11-24"，只留最近 7 天
  daily: {},
};

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULT);
    const s = JSON.parse(raw);
    const unlocked = Math.max(1, Math.min(DIFFICULTIES.length, (s.unlocked | 0) || 1));
    const diff = Math.max(0, Math.min(unlocked - 1, (s.difficulty | 0) || 0));
    return {
      ...structuredClone(DEFAULT), ...s,
      upgrades: { ...s.upgrades },
      best: { ...DEFAULT.best, ...s.best },
      settings: { ...DEFAULT_SETTINGS, ...(s.settings || {}) },
      bestByDiff: { ...(s.bestByDiff || {}) },
      history: Array.isArray(s.history) ? s.history.filter((r) => r && typeof r === "object").slice(0, MAX_HISTORY) : [],
      daily: sanitizeDaily(s.daily),
      unlocked,
      difficulty: diff,
    };
  } catch {
    return structuredClone(DEFAULT);
  }
}

export function defaultSettings() {
  return { ...DEFAULT_SETTINGS };
}

/** 音量档位（0~3）换算成 0~1 的增益 */
export function volOf(step) {
  return Math.max(0, Math.min(3, step | 0)) / 3;
}

export function saveSave(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 隐私模式 */ }
}

/** 记一局到流水与每日成绩（就地改 save，调用方负责 saveSave） */
export function recordRun(save, run) {
  const rec = {
    diff: Math.max(0, run.diff | 0),
    time: Math.max(0, Math.floor(run.time || 0)),
    kills: Math.max(0, run.kills | 0),
    level: Math.max(0, run.level | 0),
    kind: run.kind || "dead",
    at: Date.now(),
  };
  const h = Array.isArray(save.history) ? save.history : (save.history = []);
  h.unshift(rec);
  if (h.length > MAX_HISTORY) h.length = MAX_HISTORY;

  if (run.daily && run.date) {
    const d = save.daily && typeof save.daily === "object" ? save.daily : (save.daily = {});
    const day = d[run.date] || (d[run.date] = { runs: 0, best: null });
    day.runs += 1;
    if (!day.best || rec.time > day.best.time) {
      day.best = { time: rec.time, kills: rec.kills, level: rec.level };
    }
    // 只留最近几天
    const keys = Object.keys(d).sort();
    while (keys.length > MAX_DAILY_DAYS) delete d[keys.shift()];
  }
  return rec;
}

export { MAX_HISTORY, MAX_DAILY_DAYS };

export function metaBonus(save) {
  const out = { hp: 0, dmgMul: 0, speedMul: 1, pickupMul: 1, xpMul: 0 };
  for (const up of META_UPGRADES) {
    const n = save.upgrades[up.id] || 0;
    if (!n) continue;
    if (up.id === "vit") out.hp += 8 * n;
    if (up.id === "might") out.dmgMul += 0.06 * n;
    if (up.id === "feet") out.speedMul *= Math.pow(1.04, n);
    if (up.id === "pull") out.pickupMul *= Math.pow(1.15, n);
    if (up.id === "fortune") out.xpMul += 0.06 * n;
  }
  return out;
}

export function costOf(up, cur) {
  return up.cost(cur);
}

export function buy(save, upId) {
  const up = META_UPGRADES.find((u) => u.id === upId);
  if (!up) return false;
  const cur = save.upgrades[upId] || 0;
  if (cur >= up.max) return false;
  const c = up.cost(cur);
  if (save.crystals < c) return false;
  save.crystals -= c;
  save.upgrades[upId] = cur + 1;
  saveSave(save);
  return true;
}
