// pixelfx 特效层：世界坐标 → 屏幕坐标，事件名 → 特效模块。
import { createFx } from "../vendor/pixelfx/src/core/index.js";
import { W, H } from "./pixel.js";

import * as critHit from "../vendor/pixelfx/src/fx/impacts/crit-hit.js";
import * as hitSpark from "../vendor/pixelfx/src/fx/impacts/hit-spark.js";
import * as poof from "../vendor/pixelfx/src/fx/spawn/poof.js";
import * as fireRing from "../vendor/pixelfx/src/fx/fire/fire-ring.js";
import * as lightningStrike from "../vendor/pixelfx/src/fx/lightning/lightning-strike.js";
import * as chainLightning from "../vendor/pixelfx/src/fx/lightning/chain-lightning.js";
import * as thorns from "../vendor/pixelfx/src/fx/nature/thorns.js";
import * as quake from "../vendor/pixelfx/src/fx/nature/quake.js";
import * as collectBurst from "../vendor/pixelfx/src/fx/pickups/collect-burst.js";
import * as chestOpen from "../vendor/pixelfx/src/fx/pickups/chest-open.js";
import * as smite from "../vendor/pixelfx/src/fx/holy/smite.js";
import * as plasmaExplosion from "../vendor/pixelfx/src/fx/explosions/plasma-explosion.js";
import * as smallExplosion from "../vendor/pixelfx/src/fx/explosions/small-explosion.js";
import * as darkExplosion from "../vendor/pixelfx/src/fx/shadow/dark-explosion.js";
import * as spawnPortal from "../vendor/pixelfx/src/fx/spawn/spawn-portal.js";
import * as fireflies from "../vendor/pixelfx/src/fx/weather/fireflies.js";
import * as ghost from "../vendor/pixelfx/src/fx/critters/ghost.js";
import * as brazier from "../vendor/pixelfx/src/fx/fire/brazier.js";
import * as candle from "../vendor/pixelfx/src/fx/fire/candle.js";
import * as magicCircle from "../vendor/pixelfx/src/fx/arcane/magic-circle-cast.js";
import * as countdown from "../vendor/pixelfx/src/fx/ui/countdown.js";

const MODS = {
  "crit-hit": critHit,
  "hit-spark": hitSpark,
  poof,
  "fire-ring": fireRing,
  "lightning-strike": lightningStrike,
  "chain-lightning": chainLightning,
  thorns,
  quake,
  collect: collectBurst,
  "chest-open": chestOpen,
  smite,
  "plasma-explosion": plasmaExplosion,
  "small-explosion": smallExplosion,
  "dark-explosion": darkExplosion,
  "boss-spawn": spawnPortal,
  fireflies,
  ghost,
  brazier,
  candle,
  "magic-circle": magicCircle,
  countdown,
};

const SPEED = {
  poof: 2.2, collect: 2.8, "crit-hit": 1.7, "hit-spark": 1.8, "fire-ring": 1.9,
  "lightning-strike": 2.4, "chain-lightning": 1.7, thorns: 1.7, quake: 2.0,
  "chest-open": 1.7, smite: 1.2, "plasma-explosion": 1.5, "small-explosion": 1.5,
  "dark-explosion": 1.3, "boss-spawn": 1.0, fireflies: 1, ghost: 1, brazier: 1,
  candle: 1, "magic-circle": 1.2, countdown: 1,
};

export class Fx {
  constructor() {
    this.list = [];
    this.ambient = new Map();
    this.firefliesT = 0;
  }

  spawn(name, wx, wy, o = {}) {
    const mod = MODS[name];
    if (!mod) return null;
    while (this.list.length >= 26) {
      const old = this.list.shift();
      try { old.stop(); } catch { /* 已结束 */ }
    }
    const inst = createFx(mod, { x: wx, y: wy, ...(o.opts || {}) });
    inst.name = name;
    // pixelfx 模块分两种：带 drawBack 的会自己拆前后景（两趟都画）；
    // 不带的只有一个 impl.draw，而它只在 layer="front" 时被调用——所以「画在人物后面」
    // 只能靠「在实体之前就把它画进帧缓冲」实现，不能靠传 "back"。
    inst._hasBack = !!(inst.hasBack || mod.drawBack);
    // 带 drawBack 的模块必须两趟都画：远半在实体之前、近半在实体之后。
    // 只画一趟会丢一半几何（法阵会只剩下半圈）。
    inst._phase = inst._hasBack ? "both" : "front";
    inst._wx = wx; inst._wy = wy;
    inst._speed = o.speed ?? SPEED[name] ?? 1;
    inst._cam = o.cam !== false;
    inst._screen = o.screen || false;
    this.list.push(inst);
    return inst;
  }

  // 场景里的火盆/蜡烛：只在镜头附近存在，离开就停掉。
  ensureProp(key, name, wx, wy, cam, dist = 420) {
    const near = Math.hypot(wx - cam.x, wy - cam.y) < dist;
    let a = this.ambient.get(key);
    if (!near) {
      if (a) { try { a.stop(); } catch { /* 已结束 */ } this.ambient.delete(key); }
      return null;
    }
    if (!a) {
      const mod = MODS[name];
      const inst = createFx(mod, { x: wx, y: wy, seed: (wx * 31 + wy) | 0 });
      inst._hasBack = !!(inst.hasBack || mod.drawBack);
      inst._phase = "back"; // 环境道具：实体之前画，人物/怪物会挡在它前面
      inst._wx = wx; inst._wy = wy;
      inst._speed = 1;
      inst._cam = true;
      inst._screen = false;
      a = inst;
      this.ambient.set(key, a);
    }
    return a;
  }

  removeProp(key) {
    const a = this.ambient.get(key);
    if (!a) return;
    try { a.stop(); } catch { /* 已结束 */ }
    this.ambient.delete(key);
  }

  // 清空所有特效（换局/回标题时调用，避免上一局的鬼影、火环留在画面上）
  clear() {
    for (const inst of this.list) { try { inst.stop(); } catch { /* 已结束 */ } }
    for (const inst of this.ambient.values()) { try { inst.stop(); } catch { /* 已结束 */ } }
    this.list.length = 0;
    this.ambient.clear();
  }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const inst = this.list[i];
      inst.update(dt * inst._speed);
      if (inst.done()) this.list.splice(i, 1);
    }
    for (const inst of this.ambient.values()) inst.update(dt);
    // 环境氛围交给火盆/蜡烛与自绘萤光点。
    // 不再生成 critters/ghost：它是 loop 特效、永远不会 done()，会一路累积到几十只；
    // 而且外观和"游魂"敌人太像，会让玩家误判威胁。
  }

  draw(frame, layer, cam) {
    const BOX = typeof location !== "undefined" && /fxbox=1/.test(location.search);
    const place = (inst) => {
      if (inst._screen) {
        inst.options.x = inst._wx;
        inst.options.y = inst._wy;
      } else {
        inst.options.x = Math.round(inst._wx - cam.x + W / 2);
        inst.options.y = Math.round(inst._wy - cam.y + H / 2);
      }
    };
    // 一趟只画属于这趟的实例；带 drawBack 的在两趟各画一半
    const layerFor = (inst) => (inst._hasBack && layer === "back" ? "back" : "front");
    const want = (inst) => (inst._phase === "both" ? true : inst._phase === layer);
    for (const inst of this.list) {
      if (!want(inst)) continue;
      place(inst);
      if (inst.options.x < -300 || inst.options.x > W + 300 || inst.options.y < -340 || inst.options.y > H + 340) continue;
      inst.draw(frame, layerFor(inst));
      if (BOX) {
        const m = inst.meta || {}, w = m.w || m.width || 0, h = m.h || m.height || 0;
        const x0 = inst.options.x - w / 2, y0 = inst.options.y - h;
        for (let x = Math.max(0, x0); x < Math.min(frame.w, x0 + w); x++) { frame.color[Math.max(0, y0) * frame.w + x] = 0xffff00ff; frame.color[Math.min(frame.h - 1, y0 + h) * frame.w + x] = 0xffff00ff; }
        for (let y = Math.max(0, y0); y < Math.min(frame.h, y0 + h); y++) { frame.color[y * frame.w + Math.max(0, x0)] = 0xffff00ff; frame.color[y * frame.w + Math.min(frame.w - 1, x0 + w)] = 0xffff00ff; }
      }
    }
    for (const inst of this.ambient.values()) {
      if (!want(inst)) continue;
      place(inst);
      if (inst.options.x < -240 || inst.options.x > W + 240 || inst.options.y < -260 || inst.options.y > H + 420) continue;
      inst.draw(frame, layerFor(inst));
    }
  }
}
