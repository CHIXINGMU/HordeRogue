// 更真实的机器人：捡宝石优先，否则贴近最近敌人保持武器射程内，低血撤退
import { Game } from "../src/game.js";

const charId = process.argv[2] || "watch";
const until = Number(process.argv[3] || 560);
const god = process.argv.includes("god");

const g = new Game();
g.reset(charId, { upgrades: {} });
g.onSfx = null;
let onEnd = null, endKind = null;
g.onEnd = (won, kind) => { onEnd = won; endKind = kind; };
const dmgLog = [];
const _hp = g.hurtPlayer.bind(g);
g.hurtPlayer = (dmg) => { const before = g.p.hp; const r = _hp(dmg); if (r) dmgLog.push({ t: +g.time.toFixed(1), d: +(before - g.p.hp).toFixed(1) }); return r; };

const STEP = 1 / 60;
const levelTimes = [];
const picks = {};
let altars = 0;
let maxEn = 0, maxGems = 0, maxD = 0;

function pickWeight(o) {
  if (o.kind === "evo") return 900;
  if (o.kind === "weapon") return o.lvl === 1 ? 300 : 520 + o.lvl * 10;
  return 260;
}

while (g.time < until && g.state !== "dead" && g.state !== "won") {
  if (g.state === "levelup") {
    const o = g.offers.slice().sort((a, b) => pickWeight(b) - pickWeight(a))[0];
    if (o) {
      const k = o.kind + ":" + o.id;
      picks[k] = (picks[k] || 0) + 1;
      g.applyUpgrade(o);
    }
    levelTimes.push(Math.round(g.time));
    continue;
  }
  if (g.state === "altar") {
    // 祭坛：血够就接血誓/淬火，试炼一律不接（bot 打不过）
    const a = g.altar;
    const ok = a && a.id !== "trial" && (a.id !== "blood" || g.p.hp > g.p.maxHp * 0.55);
    g.resolveAltar(!!ok);
    altars++;
    continue;
  }
  const p = g.p;
  // 目标：最近的宝石（220 内），否则最近的敌人
  let gx = 0, gy = 0, gbest = 1e9;
  for (const gm of g.gems) {
    const d = Math.hypot(gm.x - p.x, gm.y - p.y);
    if (d < gbest && d < 220) { gbest = d; gx = gm.x; gy = gm.y; }
  }
  let tx, ty, des;
  if (gbest < 1e9) { tx = gx; ty = gy; des = 0; }
  else {
    let eb = 1e9, e = null;
    for (const en of g.enemies) {
      const d = Math.hypot(en.x - p.x, en.y - p.y);
      if (d < eb) { eb = d; e = en; }
    }
    if (!e) { tx = p.x + Math.cos(g.time) * 60; ty = p.y + Math.sin(g.time) * 60; des = 0; }
    else { tx = e.x; ty = e.y; des = 58; }
  }
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy) || 1;
  let mx = 0, my = 0;
  if (d > des + 4) { mx = dx / d; my = dy / d; }
  else if (d < des - 10) { mx = -dx / d; my = -dy / d; }
  else { mx = -dy / d * 0.9; my = dx / d * 0.9; }
  // 贴脸则后退（避免持续掉血）
  let nd = 1e9, nx = 0, ny = 0;
  for (const en of g.enemies) {
    const dd = Math.hypot(en.x - p.x, en.y - p.y);
    if (dd < nd) { nd = dd; nx = en.x; ny = en.y; }
  }
  if (nd < 34) { const l = Math.hypot(p.x - nx, p.y - ny) || 1; mx = (p.x - nx) / l; my = (p.y - ny) / l; }
  // 低血撤退
  if (p.hp / p.maxHp < 0.35) {
    let cx = 0, cy = 0, n = 0;
    for (const en of g.enemies) {
      const dd = Math.hypot(en.x - p.x, en.y - p.y);
      if (dd < 130) { cx += en.x; cy += en.y; n++; }
    }
    if (n) { mx = (p.x - cx / n); my = (p.y - cy / n); const l = Math.hypot(mx, my) || 1; mx /= l; my /= l; }
  }
  g.input.x = mx; g.input.y = my;
  if (god) g.p.hp = g.p.maxHp;
  g.update(STEP);
  const n = g.enemies.length;
  if (n > maxEn) maxEn = n;
  if (g.gems.length > maxGems) maxGems = g.gems.length;
}

const wl = g.p.weapons.map((w) => `${w.id}${w.lvl}`).join(" ");
console.log(`${charId}${god ? "(god)" : ""} state=${g.state} t=${g.time.toFixed(0)} lv=${g.level} kills=${g.kills} picks=${levelTimes.length} hp=${g.p.hp.toFixed(0)}/${g.p.maxHp.toFixed(0)}`);
console.log(`weapons: ${wl}`);
console.log(`passives: ${Object.entries(g.p.passives).map(([k, v]) => k + v).join(" ")}`);
console.log(`levelTimes=${levelTimes.join(",")}`);
const total = dmgLog.reduce((a, b) => a + b.d, 0);
console.log(`dmgTaken=${total.toFixed(0)} hits=${dmgLog.length} avg=${(total / Math.max(1, dmgLog.length)).toFixed(1)} last=${dmgLog.slice(-8).map(x => x.t + ":" + x.d).join(" ")}`);
console.log(`maxEn=${maxEn} maxGems=${maxGems} crystals=${g.crystals()} won=${onEnd === true} endKind=${endKind}`);
