import { Game } from "../src/game.js";
import { nearProps } from "../src/world.js";

// 找一块祭坛，走过去，确认弹出面板
let found = 0;
for (let seed = 1; seed < 400 && found < 3; seed++) {
  const g = new Game();
  g.reset("watch", {});
  // 换种子重新生成世界，直到附近有祭坛
  for (let k = 0; k < 1; k++) {
    const { props } = nearProps({ x: 0, y: 0 }, 900);
    const altar = props.find((p) => p.kind === "altar");
    if (!altar) break;
    g.p.x = altar.x; g.p.y = altar.y;
    g.updateProps(0.2);
    console.log("altar at", Math.round(altar.x), Math.round(altar.y), "-> state:", g.state, "id:", g.altar && g.altar.id, "broken:", g.broken.has(altar.key));
    found++;
  }
}
console.log("altars tested:", found);
