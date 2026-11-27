import { Game } from "../src/game.js";
import { nearProps } from "../src/world.js";

function findKind(g, kind, maxR = 9000, step = 300) {
  for (let r = 0; r < maxR; r += step) {
    for (let a = 0; a < 6.28; a += 0.3) {
      const x = g.p.x + Math.cos(a) * r, y = g.p.y + Math.sin(a) * r;
      const { props } = nearProps({ x, y }, 140);
      const hit = props.find((p) => p.kind === kind);
      if (hit) return hit;
      if (r === 0) break;
    }
  }
  return null;
}

// A: 普通武器 → 升级 + 回血
const g = new Game();
g.reset("watch", {});
const c = findKind(g, "confess");
console.log("A found:", c && [Math.round(c.x), Math.round(c.y)].join(","));
if (c) {
  g.p.hp = 60; g.p.x = c.x; g.p.y = c.y;
  g.updateProps(0.2);
  console.log("A:", g.banner && g.banner.text, "|", g.banner && g.banner.sub, "| hp", Math.round(g.p.hp), "|", g.p.weapons.map((w) => w.id + w.lvl).join(","), "| broken:", g.broken.has(c.key));
}

// B: 满级短刃 + 锋利 → 进化
const g2 = new Game();
g2.reset("watch", {});
const c2 = findKind(g2, "confess");
if (!c2) console.log("B: none");
else {
  g2.p.weapons = [{ id: "knife", lvl: 5, t: 0 }];
  g2.p.passives = { sharp: 1 };
  g2.recompute();
  g2.p.x = c2.x; g2.p.y = c2.y;
  g2.updateProps(0.2);
  console.log("B:", g2.banner && g2.banner.text, "|", g2.banner && g2.banner.sub, "|", g2.p.weapons.map((w) => w.id + ":" + w.lvl).join(","));
}
