// 无浏览器数值模拟：跑完整一局，检查升级节奏、怪物压力、Boss 与胜负。
// 用法: node _probe/sim.mjs [char] [maxSeconds] [skill0..1] [god]
import { Game } from "../src/game.js";

const charId = process.argv[2] || "watch";
const maxT = Number(process.argv[3] || 500);
const skill = Number(process.argv[4] || 0.7); // 0=站桩, 1=走位很好
const god = process.argv[5] === "god";

const g = new Game();
g.reset(charId, { upgrades: {} });
g.onSfx = null;
g.onEnd = null;

const STEP = 1 / 60;
let picks = 0, lastLog = -1, maxEnemies = 0, maxDrops = 0;
const pickCount = {};
const t0 = Date.now();
const levelTimes = [];

for (let i = 0; g.state !== "dead" && g.state !== "won" && g.time < maxT; i++) {
  if (g.state === "levelup") {
    // 近似“正常玩家”：先升已有武器，再拿新武器，最后被动
    const offers = g.offers;
    const o = offers.find((x) => x.kind === "evolve") ||
      offers.find((x) => x.kind === "weapon" && x.lvl > 1) ||
      offers.find((x) => x.kind === "weapon") || offers[0];
    g.applyUpgrade(o);
    pickCount[`${o.kind}:${o.id}`] = (pickCount[`${o.kind}:${o.id}`] || 0) + 1;
    picks++;
    g.state = "play";
    continue;
  }
  if (g.state !== "play") break;

  // 走位 AI：在敌群外围绕圈（保持 60~80px 距离），危险时反向脱离
  let cx = 0, cy = 0, n = 0, threat = 0;
  for (const e of g.enemies) {
    const dx = e.x - g.p.x, dy = e.y - g.p.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > 220 * 220) continue;
    cx += e.x; cy += e.y; n++;
    if (d2 < 46 * 46) threat += (1 - Math.sqrt(d2) / 46);
  }
  let mx = 0, my = 0;
  if (n) {
    cx /= n; cy /= n;
    const ax = g.p.x - cx, ay = g.p.y - cy;
    const ad = Math.hypot(ax, ay) || 1;
    // 切向绕行 + 径向保持距离
    const orbit = Math.sin(g.time * 0.55) > 0 ? 1 : -1;
    const tangentialX = (-ay / ad) * orbit, tangentialY = (ax / ad) * orbit;
    const keep = (ad - 72) / 72;              // <0 太近 → 向外
    mx = tangentialX * 0.85 + (ax / ad) * keep * 1.4;
    my = tangentialY * 0.85 + (ay / ad) * keep * 1.4;
    if (threat > 0.5) { mx += (ax / ad) * 2; my += (ay / ad) * 2; }
  } else {
    mx = Math.cos(g.time * 0.7) * skill; my = Math.sin(g.time * 0.7) * skill;
  }
  const m = Math.hypot(mx, my);
  if (m > 1) { mx /= m; my /= m; }
  g.input.x = mx; g.input.y = my;
  if (g.p.dashCd <= 0 && threat > 0.6) g.input.dash = true;

  g.update(STEP);
  if (god) { g.p.hp = g.p.maxHp; g.p.iframe = 1; }
  if (g.enemies.length > maxEnemies) maxEnemies = g.enemies.length;
  if (g.drops.length > maxDrops) maxDrops = g.drops.length;
  if (g.p.level !== levelTimes.length + 1) levelTimes.push(g.time);

  if (g.time - lastLog >= 30) {
    lastLog = g.time;
    const w = g.p.weapons.map((x) => `${x.id}${x.lvl}`).join(" ");
    const ps = Object.entries(g.p.passives).map(([k, v]) => k + v).join("");
    const tide = g.tideActive() ? "TIDE" : "";
    console.log(
      `t=${g.time.toFixed(0).padStart(3)} hp=${g.p.hp.toFixed(0).padStart(3)}/${g.p.maxHp.toFixed(0)} ` +
      `lv=${String(g.p.level).padStart(2)} kill=${String(g.kills).padStart(4)} en=${String(g.enemies.length).padStart(3)} ` +
      `gems=${String(g.drops.length).padStart(3)} ${tide.padEnd(4)}| ${w} | ${ps}`
    );
  }
}

const ms = Date.now() - t0;
console.log("---");
console.log(`state=${g.state} time=${g.time.toFixed(1)} level=${g.p.level} kills=${g.kills} picks=${picks} maxEn=${maxEnemies} maxGems=${maxDrops} simMs=${ms}`);
console.log(`levelTimes=${levelTimes.slice(0, 20).map((t) => t.toFixed(0)).join(",")}`);
console.log(`picks=${JSON.stringify(pickCount)}`);
console.log(`dps~${(g.dmgDealt / Math.max(1, g.time)).toFixed(1)} crystals=${g.crystals()}`);
