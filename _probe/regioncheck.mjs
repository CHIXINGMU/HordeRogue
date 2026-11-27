import { Game } from "../src/game.js";
import { regionAt, regionIdAt } from "../src/regions.js";

const spots = { graveyard: [5757, -3813], swamp: [1919, 2729], chapel: [-6000, -6000], ashen: [1433, -4897] };
for (const [name, [x, y]] of Object.entries(spots)) {
  const g = new Game();
  g.reset("watch", {});
  g.p.x = x; g.p.y = y; g.cam.x = x; g.cam.y = y;
  for (let i = 0; i < 200; i++) { g.update(1 / 60); if (g.state === "altar") { g.resolveAltar(false); g.state = "play"; } }
  console.log(name.padEnd(10), "expect:", regionIdAt(x, y).padEnd(10), "game.region:", g.region && g.region.id);
}
