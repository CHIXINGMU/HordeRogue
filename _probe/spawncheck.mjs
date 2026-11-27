// 检查：上下移动时，敌人是否会在可视区域内"凭空出现"
import { Game } from "../src/game.js";

const g = new Game();
g.reset("watch", null);
g.state = "play";
g.banner = null;

let total = 0, inside = 0, minEdge = 1e9;
for (let f = 0; f < 60 * 30; f++) {
  // 来回上下移动
  g.input.x = 0;
  g.input.y = Math.sin(f / 90) > 0 ? 1 : -1;
  const before = new Set(g.enemies);
  g.update(1 / 60);
  for (const e of g.enemies) {
    if (before.has(e)) continue;
    total++;
    const sx = e.x - g.cam.x + 180;
    const sy = e.y - g.cam.y + 360;
    const edge = Math.min(sx, 360 - sx, sy, 720 - sy);
    if (edge > 0) inside++;
    minEdge = Math.min(minEdge, edge);
  }
}
console.log(JSON.stringify({ total, inside, insideRatio: +(inside / total).toFixed(3), minEdge: Math.round(minEdge) }));
