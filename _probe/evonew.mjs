import { Game } from "../src/game.js";
const g = new Game();
const cases = [
  { w: "caltrop", p: "swift", evo: "thornthrone" },
  { w: "vial", p: "regen", evo: "bloodmoon" },
];
for (const c of cases) {
  g.reset("watch", {});
  g.p.weapons = [{ id: c.w, lvl: 5, t: 0 }];
  g.p.passives[c.p] = 3;
  g.recompute();
  const offers = g.rollOffers();
  const evo = offers.find((o) => o.kind === "evo");
  console.log(`${c.w}+${c.p}:`, offers.map((o) => `${o.kind}:${o.id}${o.lvl ? o.lvl : ""}`).join(" | "), "=>", evo ? `进化 ${evo.id} OK` : "缺进化 ✗");
}
