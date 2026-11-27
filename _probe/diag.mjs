import { Game } from "../src/game.js";
const g = new Game();
g.reset("watch", { upgrades: {} });
g.onSfx = null;
const STEP = 1/60;
let lastPick = "";
for (let i = 0; i < 60*80; i++) {
  if (g.state === "levelup") {
    const o = g.offers[0];
    lastPick = `${o.kind}:${o.id}:${o.lvl}`;
    g.applyUpgrade(o); g.state = "play";
    console.log(`PICK t=${g.time.toFixed(1)} ${lastPick} -> base.maxHp=${g.base.maxHp} p.maxHp=${g.p.maxHp} passives=${JSON.stringify(g.p.passives)} nums=${JSON.stringify(Object.fromEntries(Object.entries(g.base).filter(([k,v])=>typeof v==="number"&&Number.isNaN(v))))}`);
    continue;
  }
  if (g.state !== "play") break;
  let best=null,bd=1e9;
  for (const e of g.enemies) { const d=(e.x-g.p.x)**2+(e.y-g.p.y)**2; if(d<bd){bd=d;best=e;} }
  if (best) { const dx=g.p.x-best.x, dy=g.p.y-best.y, m=Math.hypot(dx,dy)||1; g.input.x=dx/m*0.6; g.input.y=dy/m*0.6; }
  g.update(STEP);
}
console.log("end", g.state, g.time.toFixed(1), g.p.hp, g.p.maxHp, g.base.maxHp);