// v1.1 夜王验收：三段推进 / 图腾召唤 / 图腾存在时的减伤 / 拆除后的失衡窗口 / 天亮收束。
// 用法：node _probe/boss_v11.mjs [武器等级] [被动等级]
import { Game } from "../src/game.js";
import { BOSS_TIME, DAWN_TIME, FINAL_TIME } from "../src/content.js";

const WL = Number(process.argv[2] || 5);
const PL = Number(process.argv[3] || 3);
const STEP = 1 / 60;

function runOnce() {
  const g = new Game();
  g.reset("watch", { upgrades: {}, mods: [] });
  g.onSfx = null;
  g.onEnd = null;
  g.p.weapons = [
    { id: "knife", lvl: WL, t: 0.2 },
    { id: "lightning", lvl: WL, t: 0.2 },
    { id: "thorn", lvl: WL, t: 0.2 },
    { id: "fireRing", lvl: WL, t: 0.2 },
  ];
  g.p.passives = { power: PL, haste: PL, crit: PL, sharp: PL, area: PL };
  g.recompute();
  g.time = BOSS_TIME - 1;
  g.bossSpawned = true;
  g.spawnBoss();

  const events = [];
  let stage = 1, totPrev = 0, spamAt = 1e9, t = 0;
  while (g.state === "play" && t < 240) {
    g.p.hp = g.p.maxHp;   // 无敌站桩：只看 Boss 机制，不看玩家能否活
    const b = g.enemies.find((e) => e.boss);
    if (b) {
      const dx = b.x - g.p.x, dy = b.y - g.p.y, d = Math.hypot(dx, dy) || 1;
      g.input.x = d > 110 ? dx / d : -dy / d * 0.8;
      g.input.y = d > 110 ? dy / d : dx / d * 0.8;
    }
    g.input.dash = false;
    g.update(STEP);
    t += STEP;
    if (g.state === "levelup") {
      const o = g.offers.slice().sort((a, b2) => (b2.kind === "evo" ? 900 : 0) - (a.kind === "evo" ? 900 : 0))[0];
      if (o) g.applyUpgrade(o);
      g.state = "play";
    }
    if (g.state === "altar") { g.resolveAltar(false); g.state = "play"; }

    const boss = g.enemies.find((e) => e.boss);
    if (!boss) { events.push(`t=${g.time.toFixed(1)} BOSS 死亡 state=${g.state} endKind=${g.endKind}`); break; }
    if ((boss.stage || 1) !== stage) {
      stage = boss.stage;
      events.push(`t=${g.time.toFixed(1)} 进入阶段 ${stage}  hp=${(100 * boss.hp / boss.maxHp).toFixed(1)}%  图腾=${g.bossTotems.length}`);
    }
    const tot = g.bossTotems.length;
    if (tot !== totPrev) {
      if (tot < totPrev) events.push(`t=${g.time.toFixed(1)} 图腾破碎 ${totPrev}->${tot}  boss.vuln=${boss.vuln.toFixed(1)}s`);
      totPrev = tot;
    }
    if (g.time >= DAWN_TIME && spamAt > 1e8) { spamAt = g.time; events.push(`t=${g.time.toFixed(1)} startDawn dawn=${g.dawn} rage=${!!boss.rage}`); }
  }
  const boss = g.enemies.find((e) => e.boss);
  return {
    state: g.state, endKind: g.endKind, time: +g.time.toFixed(1),
    bossPct: boss ? +(100 * boss.hp / boss.maxHp).toFixed(1) : 0,
    stage, events,
  };
}

const r = runOnce();
console.log(`state=${r.state} endKind=${r.endKind} t=${r.time} bossHp=${r.bossPct}% stage=${r.stage}`);
for (const e of r.events) console.log("  " + e);
