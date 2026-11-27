// 难度档：存档 clamp、敌人倍率、Boss/图腾血量、结晶倍率。
// 跑法：node _probe\diff_check.mjs
const mem = Object.create(null);
globalThis.localStorage = {
  getItem: (k) => (k in mem ? mem[k] : null),
  setItem: (k, v) => { mem[k] = String(v); },
  removeItem: (k) => { delete mem[k]; },
};

const { loadSave, saveSave } = await import("../src/save.js");
const { Game } = await import("../src/game.js");
const { DIFFICULTIES } = await import("../src/content.js");

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${extra !== undefined ? " → " + JSON.stringify(extra) : ""}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

console.log("== 存档 clamp ==");
const s0 = loadSave();
ok("空存档 unlocked=1", s0.unlocked === 1, s0.unlocked);
ok("空存档 difficulty=0", s0.difficulty === 0, s0.difficulty);
ok("空存档 bestByDiff={}", typeof s0.bestByDiff === "object" && Object.keys(s0.bestByDiff).length === 0);

saveSave({ unlocked: 2, difficulty: 1, bestByDiff: { 1: { time: 300 } } });
const s1 = loadSave();
ok("已解锁两档可用第二档", s1.unlocked === 2 && s1.difficulty === 1, s1);
ok("分档最佳保留", s1.bestByDiff[1] && s1.bestByDiff[1].time === 300, s1.bestByDiff);

saveSave({ unlocked: 99, difficulty: 9 });
const s2 = loadSave();
ok("unlocked 上限收敛到 3", s2.unlocked === 3, s2.unlocked);
ok("difficulty 收敛到已解锁末档", s2.difficulty === 2, s2.difficulty);

saveSave({ unlocked: 0, difficulty: 0 });
const s3 = loadSave();
ok("unlocked 0 兜底为 1", s3.unlocked === 1, s3.unlocked);

saveSave({ difficulty: 2 });
const s4 = loadSave();
ok("没有 unlocked 字段时难度被拉回 0", s4.difficulty === 0, s4.difficulty);

console.log("== 三档数值 ==");
ok("三档名称", DIFFICULTIES.map((d) => d.name).join("/") === "夜行/长夜/无星", DIFFICULTIES.map((d) => d.name));
ok("倍率递增", DIFFICULTIES[0].hp < DIFFICULTIES[1].hp && DIFFICULTIES[1].hp < DIFFICULTIES[2].hp);
ok("结晶倍率递增", DIFFICULTIES[0].crystal < DIFFICULTIES[1].crystal && DIFFICULTIES[1].crystal < DIFFICULTIES[2].crystal);

console.log("== 局内倍率 ==");
const g = new Game();
g.reset("watch", { difficulty: 1, mods: [] });
ok("diff 读到长夜", g.diff.name === "长夜", g.diff);
const m0 = g.timeMul();
ok("t=0 时血量为 ×1.25", near(m0.hp, 1.25), m0.hp);
ok("t=0 时伤害 ×1.15", near(m0.dmg, 1.15), m0.dmg);
ok("t=0 时速度 ×1.05", near(m0.spd, 1.05), m0.spd);
g.time = 260;
ok("t=260 血量继续叠时间曲线", near(g.timeMul().hp, 2 * 1.25), g.timeMul().hp);

g.time = 0;
g.spawnBoss();
const boss = g.enemies.find((e) => e.boss);
ok("Boss 血量吃难度倍率", near(boss.maxHp, 6400 * 1.25), boss.maxHp);
ok("Boss 伤害吃难度倍率", near(boss.dmg, 24 * 1.15), boss.dmg);

const g2 = new Game();
g2.reset("watch", { difficulty: 0, mods: [] });
g2.spawnBoss();
const b0 = g2.enemies.find((e) => e.boss);
ok("标准档 Boss 保持 6400", b0.maxHp === 6400, b0.maxHp);

console.log("== 结算倍率 ==");
g.xp = 400; g.gold = 120; g.kills = 120;
const cp = g.crystalParts();
ok("长夜经验结晶 ×1.35", cp.xp === Math.floor((400 / 20) * 1.35), cp);
ok("长夜击杀结晶 ×1.35", cp.kill === Math.floor((120 / 60) * 1.35), cp);
ok("crystalParts 带 mult", cp.mult === 1.35, cp.mult);
ok("crystals 与明细和一致", g.crystals() === cp.xp + cp.gold + cp.kill, g.crystals());

g2.xp = 400; g2.gold = 120; g2.kills = 120;
const cp0 = g2.crystalParts();
ok("标准档结晶不放大", cp0.mult === 1 && cp0.xp === 20 && cp0.kill === 2, cp0);

const g3 = new Game();
g3.reset("watch", { difficulty: 2, mods: [] });
g3.xp = 400; g3.gold = 120; g3.kills = 120;
ok("无星经验 ×1.8", g3.crystalParts().xp === Math.floor((400 / 20) * 1.8), g3.crystalParts());
ok("summary 带难度名", g3.summary().difficulty === "无星", g3.summary().difficulty);

console.log("== 边界 ==");
const g4 = new Game();
g4.reset("watch", { difficulty: 7, mods: [] });
ok("越界难度被 clamp 到末档", g4.difficulty === 2, g4.difficulty);
const g5 = new Game();
g5.reset("watch", { difficulty: -2, mods: [] });
ok("负数难度回到标准档", g5.difficulty === 0, g5.difficulty);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
