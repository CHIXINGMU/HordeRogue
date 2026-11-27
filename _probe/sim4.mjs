// 棘誓者 + 新武器 的整局回归（不跑浏览器）
import { Game } from "../src/game.js";
import { CHARACTERS } from "../src/content.js";

for (const ch of CHARACTERS) {
  const g = new Game();
  g.reset(ch.id, {});
  let picks = 0, guard = 0;
  const START = performance.now();
  while (g.time < 470 && g.state !== "dead" && guard++ < 200000) {
    if (g.state === "levelup") {
      // 简单策略：进化 > 武器升级 > 新武器 > 被动
      const o = g.offers.slice().sort((a, b) => {
        const rank = (x) => (x.kind === "evo" ? 0 : x.kind === "weapon" ? 1 : 2);
        return rank(a) - rank(b);
      })[0];
      g.applyUpgrade(o); picks++;
      continue;
    }
    // 走位：往血少的反方向挪一点，保持在地图中心附近
    const p = g.p;
    if (g.enemies.length) {
      let cx = 0, cy = 0;
      for (const e of g.enemies) { cx += e.x; cy += e.y; }
      cx /= g.enemies.length; cy /= g.enemies.length;
      const dx = p.x - cx, dy = p.y - cy;
      const d = Math.hypot(dx, dy) || 1;
      g.input.x = dx / d; g.input.y = dy / d;
    }
    g.update(1 / 40);
  }
  const s = (performance.now() - START) / 1000;
  console.log(`${ch.id.padEnd(7)} t=${g.time.toFixed(0)}s lv=${g.level} kills=${g.kills} picks=${picks} hp=${Math.round(g.p.hp)}/${g.p.maxHp} boon=${g.boon} state=${g.state} (${s.toFixed(1)}s)`);
}
