import { Game } from "../src/game.js";
const g = new Game();
g.reset("watch", {});
g.update(1 / 60);
let banners = 0, lastBanner = null, regions = 0, lastReg = g.region.id, dir = 0;
for (let i = 0; i < 60 * 240; i++) {
  if (i % 600 === 0) dir += 0.9;
  g.input.x = Math.cos(dir); g.input.y = Math.sin(dir);
  g.p.hp = g.p.maxHp;
  if (g.state === "levelup") { g.applyUpgrade(g.offers[0]); g.state = "play"; continue; }
  if (g.state === "altar") { g.resolveAltar(false); g.state = "play"; continue; }
  if (g.state === "dead") break;
  g.update(1 / 60);
  if (g.region.id !== lastReg) { lastReg = g.region.id; regions++; }
  if (g.banner && g.banner.kind === "region" && g.banner !== lastBanner) { banners++; lastBanner = g.banner; }
}
console.log("region changes:", regions, "| region banners shown:", banners, "| per min:", (banners / 4).toFixed(1));
