// 种子复现验收：同一 seed 跑两次必须逐帧一致；不同 seed 必须分叉；
// worldSeed 必须由 seed 决定（同一 seed 长出同样的世界）。
import { Game } from "../src/game.js";

function runOnce(seed, charId = "watch", frames = 900) {
  const g = new Game();
  g.reset(charId, { upgrades: {}, seed });
  g.onSfx = null;
  for (let i = 0; i < frames; i++) {
    if (g.state === "levelup") { g.applyUpgrade(g.offers[0]); continue; }
    if (g.state === "altar") { g.resolveAltar(false); g.state = "play"; continue; }
    if (g.state !== "play") break;
    g.input.x = Math.sin(i * 0.013);
    g.input.y = Math.cos(i * 0.017);
    g.update(1 / 60);
  }
  return {
    seed: g.seed,
    worldSeed: g.worldSeed,
    t: +g.time.toFixed(3),
    kills: g.kills,
    hp: +g.p.hp.toFixed(2),
    level: g.level,
    xp: g.xp,
    gems: g.gems.length,
    enemies: g.enemies.map((e) => `${e.id}:${e.x.toFixed(1)},${e.y.toFixed(1)}`).join("|"),
    weapons: g.p.weapons.map((w) => w.id + w.lvl).join(","),
  };
}

let pass = 0, fail = 0;
function check(name, ok, extra = "") {
  if (ok) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name} ${extra}`); }
}

const A = 123456789;
const B = 987654321;

const a1 = runOnce(A);
const a2 = runOnce(A);
const b1 = runOnce(B);

console.log(`seed ${A} -> t=${a1.t} kills=${a1.kills} lv=${a1.level} enemies=${a1.enemies.split("|").length}`);
console.log(`seed ${B} -> t=${b1.t} kills=${b1.kills} lv=${b1.level} enemies=${b1.enemies.split("|").length}`);

check("同一 seed 的 seed 字段一致", a1.seed === a2.seed && a1.seed === A);
check("同一 seed 的 worldSeed 一致", a1.worldSeed === a2.worldSeed);
check("同一 seed 的时间线一致", a1.t === a2.t);
check("同一 seed 的击杀/等级一致", a1.kills === a2.kills && a1.level === a2.level && a1.xp === a2.xp);
check("同一 seed 的血量一致", a1.hp === a2.hp);
check("同一 seed 的敌人位置逐个一致", a1.enemies === a2.enemies);
check("同一 seed 的武器一致", a1.weapons === a2.weapons);
check("不同 seed 的 worldSeed 不同", a1.worldSeed !== b1.worldSeed);
check("不同 seed 的敌人布局不同", a1.enemies !== b1.enemies);

// seed 0 也要能用（不要被 falsy 判空吃掉）
const z = runOnce(0, "frost", 240);
check("seed 0 被当作有效种子", z.seed === 0 && z.worldSeed === (0 ^ 0x9e3779b9) >>> 0);
const z2 = runOnce(0, "frost", 240);
check("seed 0 可复现", z.enemies === z2.enemies && z.kills === z2.kills);

// 不同角色同 seed：世界相同、战斗分叉（角色不同）
const w = runOnce(A, "watch", 300);
const f = runOnce(A, "frost", 300);
check("同 seed 不同角色的世界种子相同", w.worldSeed === f.worldSeed);
check("同 seed 不同角色的战况不同", w.weapons !== f.weapons || w.kills !== f.kills);

// 不传 seed 时仍然是随机局（两次应当不同）
const r1 = runOnce(undefined, "oath", 60);
const r2 = runOnce(undefined, "oath", 60);
check("不传 seed 时 seed 有值", Number.isFinite(r1.seed) && r1.seed > 0);
check("不传 seed 时两次开局不同", r1.worldSeed !== r2.worldSeed);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
