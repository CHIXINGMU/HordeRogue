import { Game } from "../src/game.js";
import { setWorldSeed, nearProps } from "../src/world.js";
import { regionAt } from "../src/regions.js";

// 1) 毒雾：站在沼地里 20 秒，看是否生成毒雾并掉血
const g = new Game();
g.reset("watch", {});
// 找一块沼地
let sx = 0, sy = 0;
for (let r = 500; r < 9000; r += 260) {
  let hit = false;
  for (let a = 0; a < 6.28; a += 0.4) {
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (regionAt(x, y).id === "swamp") { sx = x; sy = y; hit = true; break; }
  }
  if (hit) break;
}
console.log("swamp at", Math.round(sx), Math.round(sy), "->", regionAt(sx, sy).id);
g.p.x = sx; g.p.y = sy; g.cam.x = sx; g.cam.y = sy;
let miasmaSeen = 0, hp0 = g.p.hp;
for (let i = 0; i < 60 * 30; i++) {
  g.p.hp = Math.min(g.p.maxHp, g.p.hp);
  g.update(1 / 60);
  if (g.state === "levelup") { g.applyUpgrade(g.offers[0]); g.state = "play"; }
  if (g.state === "altar") { g.resolveAltar(false); g.state = "play"; }
  for (const z of g.zones) if (z.kind === "miasma") miasmaSeen = Math.max(miasmaSeen, 1);
  // 站到毒雾里
  const mz = g.zones.find((z) => z.kind === "miasma" && z.t >= z.warn);
  if (mz) { g.p.x = mz.x; g.p.y = mz.y; }
}
console.log("miasma zones ever:", miasmaSeen, "| zones now:", g.zones.length, "| hp", Math.round(g.p.hp), "/", g.p.maxHp);

// 2) 焚风：站灰烬里 60 秒
const g2 = new Game();
g2.reset("watch", {});
let ax = 0, ay = 0;
for (let r = 500; r < 9000; r += 260) {
  let hit = false;
  for (let a = 0; a < 6.28; a += 0.4) {
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (regionAt(x, y).id === "ashen") { ax = x; ay = y; hit = true; break; }
  }
  if (hit) break;
}
console.log("ashen at", Math.round(ax), Math.round(ay), "->", regionAt(ax, ay).id);
g2.p.x = ax; g2.p.y = ay; g2.cam.x = ax; g2.cam.y = ay;
let emberEver = 0, banners = 0;
for (let i = 0; i < 60 * 70; i++) {
  g2.update(1 / 60);
  if (g2.state === "levelup") { g2.applyUpgrade(g2.offers[0]); g2.state = "play"; }
  if (g2.state === "altar") { g2.resolveAltar(false); g2.state = "play"; }
  if (g2.state === "dead") break;
  for (const z of g2.zones) if (z.kind === "ember") emberEver++;
  if (g2.banner && g2.banner.text === "焚风") banners++;
}
console.log("ember zone frames:", emberEver, "| 焚风 banners:", banners, "| state", g2.state, "hp", Math.round(g2.p.hp));
