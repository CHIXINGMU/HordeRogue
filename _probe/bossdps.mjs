import { Game } from "../src/game.js";
import { WEAPONS, EVOLVED } from "../src/content.js";
const g = new Game();
g.reset("watch", { upgrades: {} });
g.onSfx = null; g.onEnd = null;
// 满配：六武器 5 级 + 典型被动
g.p.weapons = Object.keys(WEAPONS).map(id => ({ id, lvl: 5, t: 0.2 }));
g.p.passives = { power: 5, haste: 5, area: 5, crit: 5, armor: 3 };
g.recompute();
g.time = 470;
g.spawnBoss();
const boss = g.enemies.find(e => e.boss);
g.p.x = boss.x; g.p.y = boss.y + 30;
const STEP = 1/60;
const hp0 = boss.hp;
let t = 0;
for (let i = 0; i < 60*60; i++) {
  if (g.state === "levelup") { const o = g.offers.find(x=>x.kind==="evolve")||g.offers[0]; g.applyUpgrade(o); g.state = "play"; continue; }
  g.input.x = 0; g.input.y = 0;
  g.p.x = boss.x; g.p.y = boss.y + 30;   // 贴脸站桩
  g.update(STEP);
  t += STEP;
  const alive = g.enemies.find(e => e.boss);
  if (!alive) { console.log(`boss killed in ${t.toFixed(1)}s, player hp ${g.p.hp.toFixed(0)}`); break; }
  if (i % 300 === 0) console.log(`t=${t.toFixed(0)} bossHp=${alive.hp.toFixed(0)}/${hp0} (${(100*alive.hp/hp0).toFixed(0)}%) en=${g.enemies.length} php=${g.p.hp.toFixed(0)}`);
}
console.log(`state=${g.state} time=${g.time.toFixed(1)} dmgDealt=${g.dmgDealt.toFixed(0)}`);