// v1.1 单元验收：重掷 / 跳过 / 最后喘息 / 结算归因。
// 用法：node _probe/v11_unit.mjs
import { Game } from "../src/game.js";
import { REROLL_BASE } from "../src/content.js";

let pass = 0, fail = 0;
function ok(cond, msg, extra) {
  if (cond) { pass++; console.log("  PASS " + msg); }
  else { fail++; console.log("  FAIL " + msg + (extra !== undefined ? "  -> " + JSON.stringify(extra) : "")); }
}

function fresh() {
  const g = new Game();
  g.reset("watch", { upgrades: {}, mods: [] });
  g.onSfx = null;
  g.onEnd = null;
  return g;
}

// ---------------------------------------------------------------- 重掷
{
  const g = fresh();
  g.pending = 1;
  g.state = "levelup";
  g.offers = g.rollOffers();
  ok(g.rerolls === REROLL_BASE, `初始重掷次数 = ${REROLL_BASE}`, g.rerolls);
  ok(g.rerollOffers() === true, "第一次重掷可用");
  ok(g.rerolls === REROLL_BASE - 1, "重掷消耗一次", g.rerolls);
  ok(g.offers.length === 3, "重掷后仍是三选一", g.offers.length);
  const snap = g.offers.map((o) => o.id + ":" + (o.lvl || 1)).join(",");
  g.rerolls = 0;
  ok(g.rerollOffers() === false, "用尽后重掷被拒绝");
  ok(g.offers.map((o) => o.id + ":" + (o.lvl || 1)).join(",") === snap, "被拒绝时卡池不变");
}

// ---------------------------------------------------------------- 跳过
{
  const g = fresh();
  g.pending = 1;
  g.state = "levelup";
  g.offers = g.rollOffers();
  g.p.hp = g.p.maxHp * 0.4;
  const hp0 = g.p.hp, xp0 = g.xp;
  g.skipOffer();
  ok(g.p.hp > hp0, "跳过回血", [hp0, g.p.hp]);
  ok(g.xp > xp0, "跳过换经验", [xp0, g.xp]);
  ok(g.state === "play" || g.state === "levelup", "跳过回到局内", g.state);
  ok(g.pending === 0, "跳过消耗一次选择", g.pending);
}

// ---------------------------------------------------------------- 最后喘息
{
  const g = fresh();
  g.p.hp = 1;
  const dealt = g.hurtPlayer(9999, "测试刀");
  ok(g.state === "play", "致死伤害没有直接结算", g.state);
  ok(g.lastBreath === false, "最后喘息已用掉");
  ok(Math.abs(g.p.hp - g.p.maxHp * 0.28) < 1, "回满到 28% 血", [g.p.hp, g.p.maxHp * 0.28]);
  ok(g.p.iframe > 1, "给了无敌帧", g.p.iframe);
  ok(dealt === true, "hurtPlayer 返回命中");
  g.p.iframe = 0;
  g.hurtPlayer(9999, "测试刀");
  ok(g.state === "dead", "第二次致死正常结算", g.state);
  ok(g.endKind === "dead", "endKind=dead", g.endKind);
}

// ---------------------------------------------------------------- 结算归因
{
  const g = fresh();
  const b = { x: g.p.x + 40, y: g.p.y, hp: 500, maxHp: 500, r: 12, def: { tough: 0 }, flash: 0 };
  g.enemies.push(b);
  g._src = "knife";
  g.hitEnemy(b, 100);
  g._src = "lightning";
  g.hitEnemy(b, 50);
  g._src = null;
  g.hitEnemy(b, 50, { src: "fireRing" });
  const s = g.summary();
  const total = s.rows.reduce((a, r) => a + r.dmg, 0);
  ok(s.total === 200, "总伤害 = 200", s.total);
  ok(total === 200, "分项伤害合计等于总量", { total, rows: s.rows });
  ok(s.rows[0].name && s.rows[0].pct > 0, "主要输出有名字与占比", s.rows[0]);
  ok(s.hits.length === 0, "未被击中时命中记录为空");
  g.hurtPlayer(5, "暗影");
  g.p.iframe = 0;              // 命中后会进入无敌帧，测来源要手动清掉
  g.hurtPlayer(5, "夜之图腾");
  ok(g.lastHitBy === "夜之图腾", "lastHitBy 跟随来源", g.lastHitBy);
  ok(g.summary().lastHit === "夜之图腾", "summary 暴露 lastHit", g.summary().lastHit);
}

// ---------------------------------------------------------------- 图腾减伤
{
  const g = fresh();
  g.time = 425;
  g.bossSpawned = true;
  g.spawnBoss();
  const boss = g.enemies.find((e) => e.boss);
  boss.invuln = 0;
  const hp0 = boss.hp;
  g.hitEnemy(boss, 1000, { src: "knife" });
  const full = hp0 - boss.hp;
  ok(Math.abs(full - 850) < 1, "无图腾时 85%（Boss tough .15）", full);
  g.bossStage(boss, 2);
  const hp1 = boss.hp;
  boss.invuln = 0;
  g.hitEnemy(boss, 1000, { src: "knife" });
  const withTotem = hp1 - boss.hp;
  ok(Math.abs(withTotem - full * 0.25) < 1, "有图腾时 25% 伤害", withTotem);
  ok(g.bossTotems.length === 2, "二阶段召唤 2 根图腾", g.bossTotems.length);
  // 拆光后进入失衡窗口
  for (const t of g.bossTotems.slice()) g.kill(t);
  ok(g.bossTotems.length === 0, "图腾全部破碎");
  boss.invuln = 0;
  const hp2 = boss.hp;
  g.hitEnemy(boss, 1000, { src: "knife" });
  ok(Math.abs((hp2 - boss.hp) - full * 1.5) < 1, "失衡窗口 150% 伤害", hp2 - boss.hp);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
