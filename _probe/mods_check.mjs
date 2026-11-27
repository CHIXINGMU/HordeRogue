// 夜之变体验收：抽取确定性 / 每个变体的实际效果 / 强制指定。
// 用法：node _probe/mods_check.mjs
import { Game } from "../src/game.js";
import { MODIFIERS, DAWN_TIME, BOSS_TIME } from "../src/content.js";

let pass = 0, fail = 0;
function ok(cond, msg, extra) {
  if (cond) { pass++; console.log("  PASS " + msg); }
  else { fail++; console.log("  FAIL " + msg + (extra !== undefined ? "  -> " + JSON.stringify(extra) : "")); }
}
function fresh(seed, mods, extra) {
  const g = new Game();
  g.reset("watch", { upgrades: {}, seed, mods, ...(extra || {}) });
  g.onSfx = null;
  g.onEnd = null;
  return g;
}
const ids = (g) => g.mods.map((m) => m.id).join(",");

// ---------------------------------------------------------------- 抽取
{
  const a = fresh(12345);
  const b = fresh(12345);
  ok(a.mods.length === 2, "每局抽 2 个变体", a.mods.length);
  ok(ids(a) === ids(b), "同 seed 抽到同一组变体", [ids(a), ids(b)]);
  ok(new Set(a.mods.map((m) => m.id)).size === 2, "两个变体不重复", ids(a));

  // 20 个不同 seed：应该有 3 种以上组合，说明确实在随机
  const combos = new Set();
  for (let i = 1; i <= 20; i++) combos.add(ids(fresh(i * 7919)));
  ok(combos.size >= 3, "不同 seed 会出现不同组合", combos.size);

  const forced = fresh(999, ["bloodmoon", "dark"]);
  ok(ids(forced) === "bloodmoon,dark", "meta.mods 可强制指定", ids(forced));
  const bad = fresh(999, ["nope"]);
  ok(bad.mods.length === 2, "非法变体 id 被忽略并回退到随机", ids(bad));
}

// ---------------------------------------------------------------- 血月
{
  const g = fresh(1, ["bloodmoon"]);
  ok(g.modMul.enemyHp === 1.3, "血月：敌人生命 ×1.3", g.modMul.enemyHp);
  ok(g.modMul.xp === 1.4, "血月：经验 ×1.4", g.modMul.xp);
  const m = g.timeMul();
  ok(Math.abs(m.hp - 1.3) < 1e-9, "血月：timeMul 的 hp 已乘上倍率", m.hp);
}

// ---------------------------------------------------------------- 静夜
{
  const g = fresh(2, ["stillnight"]);
  ok(g.modFlag.noElite === true, "静夜：标记不刷精英");
  g.spawnBoss();
  const boss = g.enemies.find((e) => e.boss);
  ok(Math.abs(boss.maxHp - 6400 * 1.5) < 1, "静夜：夜王生命 ×1.5", boss.maxHp);
  // 强制精英也被压成普通怪（除 trial 的 forceAffix）
  g.time = 300;
  const before = g.enemies.length;
  g.spawnOne(false, true);
  const spawned = g.enemies[g.enemies.length - 1];
  ok(g.enemies.length === before + 1 && spawned.elite === false, "静夜：精英被降级为普通怪", spawned.elite);
}

// ---------------------------------------------------------------- 贪食
{
  const g = fresh(3, ["gluttony"]);
  ok(g.modMul.gold === 2, "贪食：金币 ×2", g.modMul.gold);
  ok(g.modMul.heal === 0.5, "贪食：治疗 ×0.5", g.modMul.heal);
  ok(g.healMul() === 0.5, "贪食：healMul() 生效");
  g.p.hp = 10;
  const before = g.p.hp;
  // 走真实的「热汤」回血路径
  g.altar = { id: "stall", x: 0, y: 0, items: [{ id: "heal", name: "热汤", desc: "", cost: 1, sold: false }] };
  g.gold = 10;
  g.buyStall(0);
  const gain = g.p.hp - before;
  ok(Math.abs(gain - Math.round(g.p.maxHp * 0.35 * 0.5)) <= 1, "贪食：热汤只回一半", gain);
}

// ---------------------------------------------------------------- 无光
{
  const g = fresh(4, ["dark"]);
  ok(g.modMul.vision === 0.75, "无光：视野 ×0.75", g.modMul.vision);
  ok(g.modFlag.gems === 1, "无光：每只怪多掉 1 颗宝石");
  g.enemies.length = 0;
  g.kill({ x: 0, y: 0, xp: 1, gold: 0, def: { name: "游魂", xp: 1 }, hp: 0 });
  const plain = g.gems.length;
  const g2 = fresh(4, []);
  g2.kill({ x: 0, y: 0, xp: 1, gold: 0, def: { name: "游魂", xp: 1 }, hp: 0 });
  ok(plain === g2.gems.length + 1, "无光：同一只怪多一颗宝石", [plain, g2.gems.length]);
}

// ---------------------------------------------------------------- 饥荒
{
  const g = fresh(5, ["famine"]);
  ok(g.modFlag.noTide === true, "饥荒：标记不刷血潮");
  g.time = 46;
  const tideBefore = g.tideActive();
  ok(tideBefore === true, "对照组：46s 本来在血潮里（周期末 15 秒）", tideBefore);
  g.update(1 / 60);
  ok(g.modFlag.noTide === true, "饥荒：update 之后仍标记关闭");
  // update 里走的是 modFlag.noTide ? false : tideActive()，所以血潮期间不该出现血潮横幅
  let tideBanner = false;
  g.banner = null;
  g.time = 60.5;
  g.update(1 / 60);
  if (g.banner && g.banner.kind === "tide") tideBanner = true;
  ok(!tideBanner, "饥荒：不弹血潮横幅", g.banner && g.banner.text);
}

// ---------------------------------------------------------------- 孤星
{
  const g = fresh(6, ["lonestar"]);
  ok(g.modFlag.maxWeapons === 2, "孤星：武器上限 2", g.modFlag.maxWeapons);
  ok(Math.abs(g.st.dmgMul - 1.4) < 1e-9, "孤星：伤害 ×1.4", g.st.dmgMul);
  // 上限真的挡住第 3 把武器
  g.p.weapons.push({ id: "axe", lvl: 1, t: 0 });
  const pool = g.rollOffers().map((o) => o.kind + ":" + o.id);
  const newWeapon = pool.find((s) => s.startsWith("weapon:") && !["knife", "axe"].includes(s.split(":")[1]));
  ok(!newWeapon, "孤星：三选一里不会出现第 3 把新武器", pool);
}

// ---------------------------------------------------------------- 群鸦
{
  const g = fresh(7, ["crows"]);
  ok(g.modMul.spawnN === 1.5, "群鸦：刷怪数量 ×1.5", g.modMul.spawnN);
  ok(g.modMul.enemyHp === 0.8, "群鸦：敌人生命 ×0.8", g.modMul.enemyHp);
  const m = g.timeMul();
  ok(Math.abs(m.hp - 0.8) < 1e-9, "群鸦：timeMul 的 hp 已乘上倍率", m.hp);
}

// ---------------------------------------------------------------- 铁锈
{
  const g = fresh(8, ["rust"]);
  ok(g.modMul.enemySpd === 1.15, "铁锈：敌人速度 ×1.15", g.modMul.enemySpd);
  ok(g.modFlag.dashCd === 0.75, "铁锈：冲刺冷却 ×0.75", g.modFlag.dashCd);
  g.input = { x: 1, y: 0, dash: true };
  g.p.dashCd = 0;
  g.update(1 / 60);
  ok(Math.abs(g.p.dashCd - 0.675) < 0.03, "铁锈：冲刺后冷却被缩短", g.p.dashCd);
}

// ---------------------------------------------------------------- 叠加
{
  const g = fresh(9, ["bloodmoon", "crows"]);
  ok(Math.abs(g.modMul.enemyHp - 1.3 * 0.8) < 1e-9, "两个变体的 enemyHp 相乘", g.modMul.enemyHp);
  ok(Math.abs(g.modMul.xp - 1.4) < 1e-9, "未叠加的倍率保持 1", g.modMul.xp);
}

// ---------------------------------------------------------------- 结算
{
  const g = fresh(10, ["bloodmoon", "famine"]);
  g.time = 100;
  g.kills = 10;
  g.difficulty = 0;
  g.diff = { name: "夜行", sub: "", crystal: 1 };
  const sum = g.summary();
  ok(sum.mods.length === 2 && sum.mods[0].name === "血月", "summary 带上本局变体", sum.mods.map((m) => m.name));
  const cp = g.crystalParts();
  ok(typeof cp.xp === "number", "结算仍能算出结晶", cp);
}

// ---------------------------------------------------------------- 每日挑战的确定性
{
  const a = fresh(20261124, undefined, { daily: true });
  const b = fresh(20261124, undefined, { daily: true });
  ok(ids(a) === ids(b), "每日挑战：同一天的变体固定", ids(a));
  ok(a.mods.length === 2, "每日挑战也有 2 个变体");
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
