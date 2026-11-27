// 夜摊（金币的局内去处）单元断言。
const { Game } = await import("../src/game.js");
const { STALL_ITEMS, stallCost } = await import("../src/content.js");

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${extra ? "  " + extra : ""}`); }
};

const fresh = () => { const g = new Game(); g.reset("watch", { mods: [] }); g.state = "play"; return g; };

// 1. 金币不够时祭坛不会变摊子
{
  const g = fresh();
  g.gold = 0;
  g.openAltar({ x: 10, y: 10, key: "t0" }, "blood");
  ok("没钱时是普通祭坛", g.altar.id === "blood");
  g.resolveAltar(false);
}

// 2. 强制开摊
{
  const g = fresh();
  g.gold = 60;
  g.openAltar({ x: 10, y: 10, key: "t1" }, "stall");
  ok("进入夜摊状态", g.state === "altar" && g.altar.id === "stall");
  ok("三件货", g.altar.items.length === 3);
  ok("没有重复商品", new Set(g.altar.items.map((i) => i.id)).size === 3);
  const it = g.altar.items[0];
  const base = STALL_ITEMS.find((x) => x.id === it.id).base;
  ok("价格不低于基础价", it.cost >= base, `${it.cost} vs ${base}`);
  ok("价格随时间上涨", stallCost({ base: 10 }, 900) === 20);
}

// 3. 买下第一件：扣钱、标记售出、不能重复买
{
  const g = fresh();
  g.openAltar({ x: 0, y: 0, key: "t2" }, "stall");
  const it = g.altar.items[0];
  // 刚好够第一件、不够第二件
  g.gold = it.cost + Math.max(0, g.altar.items[1].cost - 1);
  const before = g.gold;
  ok("购买成功", g.buyStall(0) === true);
  ok("扣了金币", g.gold === before - it.cost, `${g.gold} vs ${before - it.cost}`);
  ok("标记售出", g.altar.items[0].sold === true);
  ok("重复购买被拒", g.buyStall(0) === false);
  ok("钱不够买第二件", g.buyStall(1) === false && g.gold < g.altar.items[1].cost, `gold=${g.gold} cost=${g.altar.items[1].cost}`);
  g.closeStall();
  ok("离开后回到局内", g.state === "play" && g.altar === null);
}

// 4. 热汤回血
{
  const g = fresh();
  g.gold = 100;
  g.openAltar({ x: 0, y: 0, key: "t3" }, "stall");
  // 换成确定的商品，避免随机到别的
  g.altar.items = [{ id: "heal", name: "热汤", desc: "", cost: 5, sold: false }];
  g.p.hp = 10;
  g.buyStall(0);
  ok("热汤回 35% 血", g.p.hp === Math.min(g.p.maxHp, 10 + Math.round(g.p.maxHp * 0.35)), `hp=${g.p.hp}`);
  g.closeStall();
}

// 5. 骰子加一次重掷
{
  const g = fresh();
  g.gold = 100;
  g.openAltar({ x: 0, y: 0, key: "t4" }, "stall");
  const before = g.rerolls;
  g.altar.items = [{ id: "reroll", name: "骰子", desc: "", cost: 5, sold: false }];
  g.buyStall(0);
  ok("骰子 +1 重掷", g.rerolls === before + 1);
  g.closeStall();
}

// 6. 磨刀石升武器、护符升被动
{
  const g = fresh();
  g.gold = 100;
  g.openAltar({ x: 0, y: 0, key: "t5" }, "stall");
  g.altar.items = [
    { id: "weapon", name: "磨刀石", desc: "", cost: 5, sold: false },
    { id: "passive", name: "护符", desc: "", cost: 5, sold: false },
  ];
  const wl = g.p.weapons[0].lvl;
  g.buyStall(0);
  ok("磨刀石升了一把武器", g.p.weapons[0].lvl === wl + 1, `${wl} -> ${g.p.weapons[0].lvl}`);
  const pc = Object.values(g.p.passives).reduce((a, b) => a + b, 0);
  g.buyStall(1);
  const pc2 = Object.values(g.p.passives).reduce((a, b) => a + b, 0);
  ok("护符升了一级被动", pc2 === pc + 1, `${pc} -> ${pc2}`);
  g.closeStall();
}

// 7. 守夜符：先挡一次致命伤，再挡才轮到最后喘息
{
  const g = fresh();
  g.gold = 100;
  g.openAltar({ x: 0, y: 0, key: "t6" }, "stall");
  g.altar.items = [{ id: "guard", name: "守夜符", desc: "", cost: 5, sold: false }];
  g.buyStall(0);
  g.closeStall();
  ok("守夜符计数 +1", g.guards === 1);
  g.p.hp = 0;
  g.settings = {};
  const r1 = g.tryDeath();
  ok("第一次致命伤被守夜符挡下", r1 === true && g.state === "play", `state=${g.state}`);
  ok("守夜符用掉", g.guards === 0);
  ok("回了 45% 血", g.p.hp === Math.round(g.p.maxHp * 0.45), `hp=${g.p.hp}`);
  ok("最后喘息还在", g.lastBreath === true);
  g.p.hp = 0;
  g.tryDeath();
  ok("第二次轮到最后喘息", g.lastBreath === false && g.state === "play");
  g.p.hp = 0;
  g.tryDeath();
  ok("第三次才真的死", g.state === "dead");
}

// 8. 强制 stall 不影响旧的祭坛 id
{
  const g = fresh();
  g.gold = 0;
  g.openAltar({ x: 5, y: 5, key: "t7" }, "trial");
  ok("forceId 仍是试炼", g.altar.id === "trial");
  g.resolveAltar(false);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
