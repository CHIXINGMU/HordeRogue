// 把 render() 的一帧导出成 PNG，用来肉眼验收 v1.1 的视觉层（图腾 / 三段血条 / 天亮）。
// 用法：node _probe/shot_v11.mjs
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { newFrame, W, H } from "../src/pixel.js";
import { render } from "../src/renderer.js";
import { Fx } from "../src/fx.js";
import { Game } from "../src/game.js";
import { BOSS_TIME, DAWN_TIME } from "../src/content.js";

const STEP = 1 / 60;

// ---------------------------------------------------------------- 最小 PNG 编码（零依赖）
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function writePNG(path, frame) {
  const w = frame.w, h = frame.h;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  let o = 0;
  for (let y = 0; y < h; y++) {
    raw[o++] = 0;   // filter: none
    for (let x = 0; x < w; x++) {
      const c = frame.color[y * w + x];
      raw[o++] = c & 255;          // R
      raw[o++] = (c >>> 8) & 255;  // G
      raw[o++] = (c >>> 16) & 255; // B
      raw[o++] = 255;              // A
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;   // bit depth
  ihdr[9] = 6;   // RGBA
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 6 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  writeFileSync(path, png);
  return png.length;
}

// ---------------------------------------------------------------- 场景
function makeGame(setup) {
  const g = new Game();
  g.reset("watch", { upgrades: {}, mods: [] });
  g.state = "play";
  g.onSfx = null;
  g.onEnd = null;
  setup(g);
  return g;
}

function step(g, fx, n, faceBoss = true) {
  for (let i = 0; i < n; i++) {
    g.p.hp = g.p.maxHp;
    if (g.state === "levelup") { const o = g.offers[0]; if (o) g.applyUpgrade(o); g.state = "play"; }
    if (g.state === "altar") { g.resolveAltar(false); g.state = "play"; }
    if (g.state !== "play") return;
    const b = g.enemies.find((e) => e.boss) || g.enemies[0];
    if (faceBoss && b) {
      const dx = b.x - g.p.x, dy = b.y - g.p.y, d = Math.hypot(dx, dy) || 1;
      g.input.x = d > 90 ? dx / d : -dy / d * 0.7;
      g.input.y = d > 90 ? dy / d : dx / d * 0.7;
    }
    g.update(STEP);
    for (const ev of g.fxEvents) fx.spawn(ev.name, ev.x, ev.y, ev.o);
    g.fxEvents.length = 0;
    fx.update(STEP);
  }
}

function shoot(path, g, fx, note) {
  const f = newFrame(W, H);
  render(g, f, fx, STEP);
  const bytes = writePNG(path, f);
  console.log(`  ${path}  (${bytes} bytes)  ${note}`);
}

// 1) 夜王二阶段 + 两根图腾
{
  const fx = new Fx();
  const g = makeGame((g) => {
    g.p.weapons = [
      { id: "knife", lvl: 5, t: 0.2 }, { id: "lightning", lvl: 5, t: 0.2 },
      { id: "thorn", lvl: 5, t: 0.2 }, { id: "fireRing", lvl: 5, t: 0.2 },
    ];
    g.p.passives = { power: 3, haste: 3, crit: 3, sharp: 3, area: 3 };
    g.recompute();
    g.time = BOSS_TIME - 1;
    g.bossSpawned = true;
    g.spawnBoss();
  });
  let guard = 0;
  while (g.bossTotems.length === 0 && guard++ < 4000) step(g, fx, 1);
  step(g, fx, 110);
  const boss = g.enemies.find((e) => e.boss);
  shoot("_probe/out_v11_boss.png", g, fx, `stage=${boss && boss.stage} totems=${g.bossTotems.length} hp=${boss ? (100 * boss.hp / boss.maxHp).toFixed(0) : "-"}%`);
}

// 2) 天亮 overlay（时间越接近 540 越暖）
{
  const fx = new Fx();
  const g = makeGame((g) => {
    g.p.weapons = [{ id: "knife", lvl: 5, t: 0.2 }, { id: "lightning", lvl: 5, t: 0.2 }];
    g.recompute();
    g.time = DAWN_TIME - 2;
    g.bossSpawned = true;
    g.spawnBoss();
  });
  step(g, fx, 60 * 20);
  shoot("_probe/out_v11_dawn.png", g, fx, `dawn=${g.dawn} t=${g.time.toFixed(0)}`);
}

// 3) 夜王三阶段（图腾拆光后的失衡窗口）
{
  const fx = new Fx();
  const g = makeGame((g) => {
    g.p.weapons = [
      { id: "knife", lvl: 5, t: 0.2 }, { id: "lightning", lvl: 5, t: 0.2 },
      { id: "thorn", lvl: 5, t: 0.2 }, { id: "fireRing", lvl: 5, t: 0.2 },
    ];
    g.p.passives = { power: 3, haste: 3, crit: 3, sharp: 3, area: 3 };
    g.recompute();
    g.time = BOSS_TIME - 1;
    g.bossSpawned = true;
    g.spawnBoss();
  });
  let guard = 0;
  while (guard++ < 8000) {
    const b = g.enemies.find((e) => e.boss);
    if (!b || b.stage < 3) step(g, fx, 1);
    else break;
  }
  step(g, fx, 100);
  const boss = g.enemies.find((e) => e.boss);
  shoot("_probe/out_v11_stage3.png", g, fx, `php=stage=${boss && boss.stage} totems=${g.bossTotems.length} hp=${boss ? (100 * boss.hp / boss.maxHp).toFixed(0) : "-"}%`);
}
