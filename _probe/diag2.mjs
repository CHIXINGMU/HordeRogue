import { Game } from "../src/game.js";
const g = new Game();
g.reset("watch", { upgrades: {} });
g.onSfx = null;
const STEP = 1/60;
for (let i = 0; i < 60*90; i++) {
  if (g.state === "levelup") { g.applyUpgrade(g.offers[0]); g.state = "play"; continue; }
  if (g.state !== "play") break;
  g.input.x = 0; g.input.y = 0;
  g.update(STEP);
  if (i % 600 === 0) {
    let minD = 1e9, sumD = 0, nan = 0;
    for (const e of g.enemies) {
      const d = Math.hypot(e.x - g.p.x, e.y - g.p.y);
      if (!isFinite(d)) nan++;
      if (d < minD) minD = d;
      sumD += d;
    }
    const ws = g.p.weapons.map(w => `${w.id}L${w.lvl} t=${w.t.toFixed(2)}`).join(" | ");
    console.log(`t=${g.time.toFixed(0)} en=${g.enemies.length} minD=${minD.toFixed(1)} avgD=${(sumD/g.enemies.length).toFixed(1)} nan=${nan} hp=${g.p.hp.toFixed(0)} kills=${g.kills} | ${ws}`);
  }
}