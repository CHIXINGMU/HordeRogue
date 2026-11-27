import { Game } from "../src/game.js";
const g = new Game();
g.reset("watch", {});
g.p.x = 760; g.p.y = 0; g.cam.x = 760; g.cam.y = 0;
const x0 = g.p.x, y0 = g.p.y;
for (let i = 0; i < 60 * 10; i++) {
  g.update(1 / 60);
  if (g.state === "levelup") { g.applyUpgrade(g.offers[0]); g.state = "play"; }
  if (g.state === "altar") { g.resolveAltar(false); g.state = "play"; }
  if (g.state === "dead") break;
}
console.log("drift after 10s:", Math.round(g.p.x - x0), Math.round(g.p.y - y0), "| enemies", g.enemies.length, "| hp", Math.round(g.p.hp));
