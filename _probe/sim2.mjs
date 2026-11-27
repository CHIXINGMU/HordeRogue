import { Game } from "../src/game.js";
const charId = process.argv[2] || "watch";
const maxT = Number(process.argv[3] || 520);
const god = process.argv.includes("god");
const g = new Game();
g.reset(charId, { upgrades: {} });
g.onSfx = null; g.onEnd = null;
const STEP = 1/60;
let lastLog = -1, maxEn = 0, maxGems = 0, picks = 0;
const levelTimes = [];
for (let i = 0; g.state !== "dead" && g.state !== "won" && g.time < maxT; i++) {
  if (g.state === "levelup") {
    const o = g.offers.find(x => x.kind === "evolve") || g.offers.find(x => x.kind === "weapon" && x.lvl > 1) || g.offers.find(x => x.kind === "weapon") || g.offers[0];
    g.applyUpgrade(o); picks++; g.state = "play"; continue;
  }
  if (g.state !== "play") break;
  // 站桩 + 偶尔朝远离敌群方向挪两步（模拟“原地打转”玩家）
  let cx = 0, cy = 0, n = 0;
  for (const e of g.enemies) { if ((e.x-g.p.x)**2 + (e.y-g.p.y)**2 < 90*90) { cx += e.x; cy += e.y; n++; } }
  if (n && g.p.hp < g.p.maxHp * 0.5) {
    const dx = g.p.x - cx/n, dy = g.p.y - cy/n, m = Math.hypot(dx,dy)||1;
    g.input.x = dx/m; g.input.y = dy/m;
  } else { g.input.x = 0; g.input.y = 0; }
  if (g.p.dashCd <= 0 && n > 6) g.input.dash = true;
  g.update(STEP);
  if (god) { g.p.hp = g.p.maxHp; }
  if (g.enemies.length > maxEn) maxEn = g.enemies.length;
  if (g.drops.length > maxGems) maxGems = g.drops.length;
  if (g.p.level !== levelTimes.length + 1) levelTimes.push(g.time);
  if (g.time - lastLog >= 40) {
    lastLog = g.time;
    console.log(`t=${g.time.toFixed(0).padStart(3)} hp=${g.p.hp.toFixed(0).padStart(3)}/${g.p.maxHp.toFixed(0)} lv=${String(g.p.level).padStart(2)} kill=${String(g.kills).padStart(4)} en=${String(g.enemies.length).padStart(3)} gems=${String(g.drops.length).padStart(3)} boss=${g.bossSpawned?1:0} | ${g.p.weapons.map(x=>x.id+x.lvl+"("+x.id.length+")").join(" ")} | ${Object.entries(g.p.passives).map(([k,v])=>k+v).join("")}`);
  }
}
console.log(`--- state=${g.state} t=${g.time.toFixed(1)} lv=${g.p.level} kills=${g.kills} maxEn=${maxEn} maxGems=${maxGems} picks=${picks}`);
console.log(`levelTimes=${levelTimes.map(t=>t.toFixed(0)).join(",")}`);