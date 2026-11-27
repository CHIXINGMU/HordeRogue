import { Game } from "../src/game.js";
import { nearProps } from "../src/world.js";

function fresh() {
  const g = new Game();
  g.reset("watch", {});
  return g;
}

// 1) 墓碑：走过去碎掉并掉宝石
{
  const g = fresh();
  const { props } = nearProps({ x: 0, y: 0 }, 600);
  const grave = props.find((p) => p.kind === "grave");
  if (!grave) { console.log("no grave found"); }
  else {
    g.p.x = grave.x; g.p.y = grave.y;
    const before = g.gems.length;
    g.updateProps(0.2);
    console.log("grave broken:", g.broken.has(grave.key), "gems +", g.gems.length - before);
  }
}

// 2) 火盆：碎掉并烧一圈
{
  const g = fresh();
  const { props } = nearProps({ x: 0, y: 0 }, 600);
  const br = props.find((p) => p.kind === "brazier");
  if (!br) console.log("no brazier found");
  else {
    g.p.x = br.x; g.p.y = br.y;
    g.updateProps(0.2);
    console.log("brazier broken:", g.broken.has(br.key), "rings:", g.rings.length);
  }
}

// 3) 祭坛：三种事件都能结算
for (const id of ["blood", "temper", "trial"]) {
  const g = fresh();
  g.altar = { id, x: 100, y: 100 };
  g.state = "altar";
  g.p.hp = g.p.maxHp;
  const hp0 = g.p.hp, dmg0 = g.st.dmgMul, w0 = g.p.weapons[0].lvl, en0 = g.enemies.length;
  g.resolveAltar(true);
  console.log(id, "-> state", g.state,
    "| hp", hp0, "->", Math.round(g.p.hp),
    "| dmgMul", dmg0.toFixed(2), "->", g.st.dmgMul.toFixed(2),
    "| wpn", w0, "->", g.p.weapons[0].lvl,
    "| enemies", en0, "->", g.enemies.length);
}

// 4) 拒绝：拿宝石
{
  const g = fresh();
  g.altar = { id: "blood", x: 0, y: 0 };
  g.state = "altar";
  const n0 = g.gems.length;
  g.resolveAltar(false);
  console.log("decline -> state", g.state, "gems +", g.gems.length - n0);
}
