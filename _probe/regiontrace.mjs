import { Game } from "../src/game.js";
import { regionAt } from "../src/regions.js";
const g = new Game();
g.reset("watch", {});
g.p.x = 760; g.p.y = 0; g.cam.x = 760; g.cam.y = 0;
g.region = regionAt(760, 0);
console.log("after set:", g.region.id, "| regionAt:", regionAt(760, 0).id);
for (let i = 0; i < 60 * 6; i++) {
  g.update(1 / 60);
  if (g.state === "levelup") { g.applyUpgrade(g.offers[0]); g.state = "play"; }
  if (g.state === "altar") { g.resolveAltar(false); g.state = "play"; }
}
console.log("after 6s:", g.region.id, "| pos", Math.round(g.p.x), Math.round(g.p.y), "| cand", g._regCand && g._regCand.id, "| zones", g.zones.length);
