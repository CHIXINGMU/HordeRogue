// 渲染冒烟：在 node 里直接跑 render()，覆盖普通局 / 夜王三段+图腾 / 天亮 overlay。
// 用法：node _probe/render_smoke.mjs
import { newFrame, W, H } from "../src/pixel.js";
import { render } from "../src/renderer.js";
import { Fx } from "../src/fx.js";
import { Game } from "../src/game.js";
import { BOSS_TIME, DAWN_TIME } from "../src/content.js";

const STEP = 1 / 60;
const f = newFrame(W, H);

function checkFrame(label) {
  let zero = 0, nan = 0;
  for (let i = 0; i < f.color.length; i++) {
    const c = f.color[i];
    if (c === 0) zero++;
    if (!Number.isFinite(c)) nan++;
  }
  console.log(`  ${label}: 非空像素 ${f.color.length - zero}/${f.color.length}，NaN ${nan}`);
  return nan === 0 && zero < f.color.length * 0.5;
}

function scene(name, setup, frames) {
  const g = new Game();
  g.reset("watch", { upgrades: {}, mods: [] });
  g.state = "play";
  g.onSfx = null;
  g.onEnd = null;
  const fx = new Fx();
  setup(g);
  let err = null, totemFrames = 0, bossFrames = 0;
  for (let i = 0; i < frames; i++) {
    try {
      g.p.hp = g.p.maxHp;
      if (g.state === "levelup") { const o = g.offers[0]; if (o) g.applyUpgrade(o); g.state = "play"; }
      if (g.state === "altar") { g.resolveAltar(false); g.state = "play"; }
      if (g.state === "play") {
        // 朝最近的敌人/夜王靠过去，否则站桩打不到任何东西，图腾分支永远跑不到
        const b = g.enemies.find((e) => e.boss) || g.enemies[0];
        if (b) {
          const dx = b.x - g.p.x, dy = b.y - g.p.y, d = Math.hypot(dx, dy) || 1;
          g.input.x = d > 90 ? dx / d : -dy / d * 0.7;
          g.input.y = d > 90 ? dy / d : dx / d * 0.7;
        }
        g.update(STEP);
      }
      fx.update(STEP);
      for (const ev of g.fxEvents) fx.spawn(ev.name, ev.x, ev.y, ev.o);
      g.fxEvents.length = 0;
      render(g, f, fx, STEP);
      if (g.enemies.some((e) => e.totem)) totemFrames++;
      if (g.enemies.some((e) => e.boss)) bossFrames++;
    } catch (e) {
      err = e;
      break;
    }
  }
  if (err) { console.log(`  FAIL ${name}: ${err.message}\n${err.stack.split("\n").slice(1, 4).join("\n")}`); return false; }
  console.log(`  ${name}: ${frames} 帧通过，bossFrames=${bossFrames} totemFrames=${totemFrames} state=${g.state} t=${g.time.toFixed(1)}`);
  return checkFrame(name);
}

let ok = true;

console.log("[1] 普通局 120 帧（含 HUD / 宝石 / 敌人 / 特效）");
ok = scene("普通局", (g) => {
  for (let i = 0; i < 8; i++) g.spawnOne(false);
  for (let i = 0; i < 12; i++) g.dropGems(g.p.x + (i - 6) * 6, g.p.y + 20, 1, 1);
}, 120) && ok;

console.log("[2] 夜王三段 + 图腾（推进到三阶段）");
ok = scene("夜王", (g) => {
  g.p.weapons = [
    { id: "knife", lvl: 5, t: 0.2 }, { id: "lightning", lvl: 5, t: 0.2 },
    { id: "thorn", lvl: 5, t: 0.2 }, { id: "fireRing", lvl: 5, t: 0.2 },
  ];
  g.p.passives = { power: 3, haste: 3, crit: 3, sharp: 3, area: 3 };
  g.recompute();
  g.time = BOSS_TIME - 1;
  g.bossSpawned = true;
  g.spawnBoss();
}, 900) && ok;

console.log("[3] 天亮 overlay + 倒计时");
ok = scene("天亮", (g) => {
  g.p.weapons = [{ id: "knife", lvl: 5, t: 0.2 }, { id: "lightning", lvl: 5, t: 0.2 }];
  g.recompute();
  g.time = DAWN_TIME - 2;
  g.bossSpawned = true;
  g.spawnBoss();
}, 300) && ok;

console.log("[4] 结束态不崩（state=dead / won）");
ok = scene("结束态", (g) => { g.state = "dead"; }, 10) && ok;

console.log(ok ? "\n渲染冒烟全部通过" : "\n渲染冒烟有失败项");
process.exit(ok ? 0 : 1);
