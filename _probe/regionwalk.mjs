import { Game } from "../src/game.js";
import { regionIdAt } from "../src/regions.js";
const g = new Game();
g.reset("watch", {});
g.update(1 / 60);
const seen = [];
const banners = [];
let last = g.region.id;
let dir = 0;
for (let i = 0; i < 60 * 240; i++) {
  if (i % 600 === 0) dir += 0.9;
  g.input.x = Math.cos(dir); g.input.y = Math.sin(dir);
  if (g.state === "levelup") { g.applyUpgrade(g.offers[0]); g.state = "play"; continue; }
  if (g.state === "altar") { g.resolveAltar(false); g.state = "play"; continue; }
  if (g.state === "dead") break;
  g.update(1 / 60);
  if (g.region.id !== last) { last = g.region.id; seen.push(last); banners.push(g.banner && g.banner.text); }
}
console.log("transitions:", seen.length, "| unique:", [...new Set([g.region.id, ...seen])].join(","));
console.log("first 8:", banners.slice(0, 8).join(" → "));
console.log("region==regionIdAt:", g.region.id === regionIdAt(g.p.x, g.p.y), "| t", g.time.toFixed(0), "state", g.state);
