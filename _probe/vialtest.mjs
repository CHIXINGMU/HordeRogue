import { Game } from "../src/game.js";
const g = new Game();
g.reset("watch", {});
g.p.weapons = [];
for (let i = 0; i < 5; i++) g.spawnOne(false, false);
const es = g.enemies.slice(0, 5);
for (const e of es) { e.x = g.p.x + 30; e.y = g.p.y + (Math.random() - 0.5) * 40; }
const hp0 = es.map((e) => e.hp);
g.burstVial({ x: g.p.x + 30, y: g.p.y, dmg: 43, burst: { radius: 52, bleed: 8, leech: 0.12 } });
console.log("hp before:", hp0.map((h) => Math.round(h)));
console.log("hp after :", es.map((e) => Math.round(e.hp)), "bleed:", es.map((e) => e.bleed || 0));
console.log("player hp:", Math.round(g.p.hp), "/", g.p.maxHp);
