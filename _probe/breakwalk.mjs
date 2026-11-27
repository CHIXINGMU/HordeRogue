import { Game } from "../src/game.js";
import { nearProps } from "../src/world.js";

// 走向最近的墓碑，确认在正常 update 流程里会碎
const g = new Game();
g.reset("watch", {});
const { props } = nearProps({ x: 0, y: 0 }, 700);
const target = props.filter((p) => p.kind === "grave" || p.kind === "brazier")
  .sort((a, b) => Math.hypot(a.x - g.p.x, a.y - g.p.y) - Math.hypot(b.x - g.p.x, b.y - g.p.y))[0];
if (!target) { console.log("no breakable near"); }
else {
  console.log("target", target.kind, Math.round(target.x), Math.round(target.y), "from", Math.round(g.p.x), Math.round(g.p.y));
  let t = 0, gems0 = g.gems.length;
  while (t < 12 && !g.broken.has(target.key)) {
    const dx = target.x - g.p.x, dy = target.y - g.p.y;
    const d = Math.hypot(dx, dy) || 1;
    g.input.x = dx / d; g.input.y = dy / d;
    g.update(1 / 60);
    t += 1 / 60;
    if (g.state === "altar") { g.resolveAltar(false); }
    if (g.state === "dead") break;
  }
  console.log("broken:", g.broken.has(target.key), "after", t.toFixed(2) + "s", "gems +", g.gems.length - gems0, "state:", g.state);
}
