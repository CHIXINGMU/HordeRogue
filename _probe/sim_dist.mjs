// 分布诊断：同一套机器人跑多局，统计难度曲线与「到达夜王的比例」。
// 用法：node _probe/sim_dist.mjs [局数/角色] [角色列表逗号分隔]
import { Game } from "../src/game.js";

const N = Number(process.argv[2] || 6);
const chars = (process.argv[3] || "watch,frost,breaker,oath").split(",");
const STEP = 1 / 60;
const UNTIL = 560;

function pickWeight(o) {
  if (o.kind === "evo") return 900;
  if (o.kind === "weapon") return o.lvl === 1 ? 300 : 520 + o.lvl * 10;
  return 260;
}

function runOnce(charId) {
  const g = new Game();
  g.reset(charId, { upgrades: {} });
  g.onSfx = null;
  let won = false;
  g.onEnd = (w) => { won = w; };
  let altars = 0, picks = 0, deadAt = null, bossAt = null;
  const weakPicks = [];      // 每次升级时可选池的质量快照
  while (g.time < UNTIL && g.state !== "dead" && g.state !== "won") {
    if (g.state === "levelup") {
      picks++;
      // 池子枯竭指标：现有武器/被动还有多少「可升」
      const p = g.p;
      let open = 0;
      for (const w of p.weapons) {
        const def = g.constructor; // 占位，避免误用
        void def;
      }
      const o = g.offers.slice().sort((a, b) => pickWeight(b) - pickWeight(a))[0];
      if (o) g.applyUpgrade(o);
      g.state = "play";
      continue;
    }
    if (g.state === "altar") {
      const a = g.altar;
      const ok = a && a.id !== "trial" && (a.id !== "blood" || g.p.hp > g.p.maxHp * 0.55);
      g.resolveAltar(!!ok);
      g.state = "play";
      altars++;
      continue;
    }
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
    let mx = 0, my = 0;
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
      if (n) { mx = (p.x - cx / n); my = (p.y - cy / n); const l = Math.hypot(mx, my) || 1; mx /= l; my /= l; }
    }
    g.input.x = mx; g.input.y = my;
    g.update(STEP);
    if (g.bossSpawned && bossAt === null) bossAt = g.time;
    if (g.state === "dead" && deadAt === null) deadAt = g.time;
  }
  return {
    char: charId, state: g.state, t: +g.time.toFixed(0), lv: g.level, kills: g.kills,
    picks, altars, won, bossAt: bossAt && +bossAt.toFixed(0),
    weapons: g.p.weapons.map((w) => `${w.id}${w.lvl}`).join(" "),
    passives: Object.entries(g.p.passives).map(([k, v]) => k + v).join(" "),
    crystals: g.crystals(),
  };
}

const rows = [];
for (const c of chars) for (let i = 0; i < N; i++) rows.push(runOnce(c));

const fmt = (v) => (v === null || v === undefined ? "-" : v);
console.log("char      state   t     lv   picks altars boss  kills crystals  build");
for (const r of rows) {
  console.log(String(r.char).padEnd(9), String(r.state).padEnd(6), String(r.t).padEnd(5), String(r.lv).padEnd(4), String(r.picks).padEnd(5), String(r.altars).padEnd(6), String(fmt(r.bossAt)).padEnd(5), String(r.kills).padEnd(5), String(r.crystals).padEnd(9), r.weapons);
}
const byChar = {};
for (const r of rows) (byChar[r.char] ||= []).push(r);
console.log("\n=== 汇总 ===");
for (const [c, rs] of Object.entries(byChar)) {
  const ts = rs.map((r) => r.t).sort((a, b) => a - b);
  const boss = rs.filter((r) => r.bossAt !== null).length;
  const win = rs.filter((r) => r.won).length;
  const med = ts[Math.floor(ts.length / 2)];
  console.log(`${c.padEnd(9)} n=${rs.length} 死亡时间中位=${med}s 区间=${ts[0]}~${ts[ts.length - 1]} 到Boss=${boss}/${rs.length} 胜=${win} 平均等级=${(rs.reduce((a, r) => a + r.lv, 0) / rs.length).toFixed(1)} 平均选择=${(rs.reduce((a, r) => a + r.picks, 0) / rs.length).toFixed(1)}`);
}
const allT = rows.map((r) => r.t).sort((a, b) => a - b);
console.log(`\n全体: 到Boss ${rows.filter((r) => r.bossAt !== null).length}/${rows.length}，胜利 ${rows.filter((r) => r.won).length}/${rows.length}，死亡时间中位 ${allT[Math.floor(allT.length / 2)]}s（Boss 在 425s）`);
