// A/B：v1.1 的「最后喘息」是否改变了存活分布。
// A = 现状；B = 把 tryDeath 退回 v1.0 的"直接死"。
// 用法：node _probe/ab_trydeath.mjs [每组局数]
import { Game } from "../src/game.js";

const N = Number(process.argv[2] || 20);
const STEP = 1 / 60;
const UNTIL = 560;
const chars = ["watch", "frost", "breaker", "oath"];
const orig = Game.prototype.tryDeath;

function pickWeight(o) {
  if (o.kind === "evo") return 900;
  if (o.kind === "weapon") return o.lvl === 1 ? 300 : 520 + o.lvl * 10;
  return 260;
}

function runOnce(charId) {
  const g = new Game();
  g.reset(charId, { upgrades: {} });
  g.onSfx = null;
  g.onEnd = null;
  let picks = 0;
  while (g.time < UNTIL && g.state !== "dead" && g.state !== "won") {
    if (g.state === "levelup") {
      picks++;
      const o = g.offers.slice().sort((a, b) => pickWeight(b) - pickWeight(a))[0];
      if (o) g.applyUpgrade(o);
      g.state = "play";
      continue;
    }
    if (g.state === "altar") { g.resolveAltar(false); g.state = "play"; continue; }
    const p = g.p;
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
    let mx, my;
    if (d > des + 4) { mx = dx / d; my = dy / d; }
    else if (d < des - 10) { mx = -dx / d; my = -dy / d; }
    else { mx = -dy / d * 0.9; my = dx / d * 0.9; }
    let nd = 1e9, nx = 0, ny = 0;
    for (const en of g.enemies) {
      const dd = Math.hypot(en.x - p.x, en.y - p.y);
      if (dd < nd) { nd = dd; nx = en.x; ny = en.y; }
    }
    if (nd < 34) { const l = Math.hypot(p.x - nx, p.y - ny) || 1; mx = (p.x - nx) / l; my = (p.y - ny) / l; }
    if (p.hp / p.maxHp < 0.35) {
      let cx = 0, cy = 0, n = 0;
      for (const en of g.enemies) {
        const dd = Math.hypot(en.x - p.x, en.y - p.y);
        if (dd < 130) { cx += en.x; cy += en.y; n++; }
      }
      if (n) { mx = p.x - cx / n; my = p.y - cy / n; const l = Math.hypot(mx, my) || 1; mx /= l; my /= l; }
    }
    g.input.x = mx; g.input.y = my;
    g.update(STEP);
  }
  return { char: charId, t: +g.time.toFixed(0), lv: g.level, picks, boss: g.bossSpawned, state: g.state };
}

function group(label, patch) {
  Game.prototype.tryDeath = patch || orig;
  const rows = [];
  for (const c of chars) for (let i = 0; i < N; i++) rows.push(runOnce(c));
  const ts = rows.map((r) => r.t).sort((a, b) => a - b);
  const med = ts[Math.floor(ts.length / 2)];
  const bossN = rows.filter((r) => r.boss).length;
  const avgLv = (rows.reduce((a, r) => a + r.lv, 0) / rows.length).toFixed(1);
  console.log(`${label.padEnd(8)} n=${rows.length} 中位=${med}s 到Boss=${bossN}/${rows.length} 平均等级=${avgLv} 区间=${ts[0]}~${ts[ts.length - 1]}`);
  return { med, bossN, avgs: rows.reduce((a, r) => a + r.lv, 0) / rows.length };
}

const a = group("A v1.1", null);
const b = group("B v1.0", function () { this.p.hp = 0; this.die(); return true; });
Game.prototype.tryDeath = orig;
console.log(`\nA-B: 中位差 ${a.med - b.med}s，到Boss差 ${a.bossN - b.bossN}，平均等级差 ${(a.avgs - b.avgs).toFixed(1)}`);
