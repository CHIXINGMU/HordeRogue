// 渲染：地面 → 贴花 → 阴影 → 实体（按脚 y 排序）→ 特效 → 粒子/数字 → 光照 → HUD。
import {
  W, H, TAU, C, CSS, clearFrame, fillRect, rectLine, pixel, pixelA, line, disc,
  circleLine, drawSprite, drawShadow, text, measureText, addLight, shadeDarkness, mix, clamp, bayer,
} from "./pixel.js";
import { HERO_SPRITES, ENEMY_SPRITES, ITEMS, HELD } from "./sprites.js";
import { drawGround, nearProps, propSprite } from "./world.js";
import { regionAt } from "./regions.js";

// 调试开关（只在 URL 上带参数时生效，不影响正常游玩）
const QS = typeof location !== "undefined" ? location.search : "";
const DBG_NOFX = /nofx=1/.test(QS);
const DBG_NOSHADE = /noshade=1/.test(QS);
import { weaponDef, xpNeed, MAX_LEVEL, DAWN_TIME, FINAL_TIME } from "./content.js";

// 像素栅格对齐：世界坐标先取整，再减去整数相机偏移。
// 这样地面贴图、道具、敌人、玩家、特效都以同一套整数偏移绘制，
// 移动时不会出现"地面走 1px、怪物走 0px"这种层间抖动。
const S = (x, y, cam) => [Math.round(x) - cam.x + W / 2, Math.round(y) - cam.y + H / 2];

// 屏幕空间圆环 / 扇形 / 伤害数字等轻量反馈
function drawRing(f, x, y, r, c, a, w = 1) {
  if (r < 1) return;
  if (a >= 0.94) { circleLine(f, x, y, r, c, 1, w); return; }
  // 低 alpha 用抖动
  const r0 = (r - w) ** 2, r1 = r * r;
  const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(f.w - 1, Math.ceil(x + r));
  const y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(f.h - 1, Math.ceil(y + r));
  for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
    const dx = px + 0.5 - x, dy = py + 0.5 - y, d = dx * dx + dy * dy;
    if (d < r0 || d > r1) continue;
    pixelA(f, px, py, c, a);
  }
}

export function render(g, f, fx, dt) {
  const p = g.p;
  const se = g.settings || {};
  const shake = se.shake === 0 ? 0 : g.shake;
  const sx = shake > 0.2 ? (Math.random() - 0.5) * shake : 0;
  const sy = shake > 0.2 ? (Math.random() - 0.5) * shake * 0.7 : 0;
  const cam = { x: Math.round(g.cam.x + sx), y: Math.round(g.cam.y + sy) };

  clearFrame(f);
  drawGround(f, cam);
  tintRegion(f, cam);
  const { props, decals } = nearProps(cam);

  // 地面贴花
  for (const d of decals) {
    const [dx, dy] = S(d.x, d.y, cam);
    drawSprite(f, ITEMS.skull, dx - 3, dy - 2, { outline: false, alpha: 0.38 });
  }

  const lights = [];
  const list = [];

  // 玩家灯笼
  { const [lpx, lpy] = S(p.x, p.y, cam); lights.push({ x: lpx, y: lpy - 10, r: 152, k: 0.6 }); }
  if (g.frenzy > 0) { const [fpx, fpy] = S(p.x, p.y, cam); lights.push({ x: fpx, y: fpy - 8, r: 96, k: 0.5 }); }
  // 场景光源（被玩家敲碎的就没有了）
  for (const pr of props) {
    const broken = g.broken && g.broken.has(pr.key);
    if (pr.kind === "brazier") {
      const key = `b${pr.x | 0},${pr.y | 0}`;
      if (broken) { fx.removeProp(key); continue; }
      const [px, py] = S(pr.x, pr.y, cam);
      lights.push({ x: px, y: py - 12, r: 104 + Math.sin(g.time * 6 + pr.seed * 9) * 8, k: 0.85 });
      fx.ensureProp(key, "brazier", pr.x, pr.y, cam, 470);
    } else if (pr.kind === "candle") {
      const key = `c${pr.x | 0},${pr.y | 0}`;
      if (broken) { fx.removeProp(key); continue; }
      const [px, py] = S(pr.x, pr.y, cam);
      lights.push({ x: px, y: py - 6, r: 48, k: 0.5 });
      fx.ensureProp(key, "candle", pr.x, pr.y, cam, 440);
    } else if (pr.kind === "altar") {
      const [px, py] = S(pr.x, pr.y, cam);
      lights.push({ x: px, y: py - 8, r: broken ? 0 : 54 + Math.sin(g.time * 2.2 + pr.seed * 7) * 6, k: 0.6 });
    } else if (pr.kind === "confess") {
      const [px, py] = S(pr.x, pr.y, cam);
      lights.push({ x: px, y: py - 14, r: broken ? 0 : 34 + Math.sin(g.time * 1.7 + pr.seed * 5) * 4, k: 0.55 });
    }
  }


  // 进入排序
  for (const pr of props) list.push({ y: pr.y, k: 0, o: pr });
  for (const e of g.enemies) list.push({ y: e.y, k: 1, o: e });
  for (const d of g.drops) list.push({ y: d.y, k: 2, o: d });
  list.push({ y: p.y, k: 3, o: p });
  list.sort((a, b) => a.y - b.y);

  if (!DBG_NOFX) fx.draw(f, "back", cam);

  // 地面危险物：铁蒺藜 / 荆棘王座（画在实体之下，贴地）
  for (const h of g.hazards || []) {
    const [hx, hy] = S(h.x, h.y, cam);
    const r = Math.round(h.r);
    const fade = Math.min(1, (h.life - h.t) / 0.8);
    // 暗色地皮，让蒺藜有一块"自己的地盘"
    for (let yy = -r; yy <= r; yy += 2) {
      for (let xx = -r; xx <= r; xx += 2) {
        const d = Math.hypot(xx, yy * 1.9);
        if (d > r) continue;
        if (bayer(hx + xx, hy + yy) > 0.48 * fade) continue;
        pixelA(f, hx + xx, hy + yy, 0xff14200e, 0.38 * fade);
      }
    }
    const n = Math.max(6, Math.round(r / 2.6));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + h.x * 0.13 + h.y * 0.07;
      const rr = r * (0.3 + ((i * 37) % 70) / 100);
      const sx = hx + Math.round(Math.cos(a) * rr);
      const sy = hy + Math.round(Math.sin(a) * rr * 0.5);
      pixel(f, sx, sy, 0xff2e4a24);
      pixel(f, sx, sy - 1, 0xff4f8a3c);
      pixel(f, sx, sy - 2, 0xffa8e07a);
      if (i % 3 === 0) pixel(f, sx + 1, sy - 3, 0xffd8ffb0);
    }
    drawRing(f, hx, hy, r, 0xff6fa85a, 0.16 * fade, 1);
  }

  // 区域事件地面：毒雾（绿，边沿虚化）/ 焚风（先示警再烧）
  for (const z of g.zones || []) {
    const [zx, zy] = S(z.x, z.y, cam);
    const r = Math.round(z.r);
    const armed = z.t >= z.warn;
    const fade = armed ? Math.min(1, (z.warn + z.life - z.t) / 0.6) : Math.min(1, z.t / 0.5);
    if (z.kind === "miasma") {
      for (let yy = -r; yy <= r; yy += 2) {
        for (let xx = -r; xx <= r; xx += 2) {
          const d = Math.hypot(xx, yy * 1.7);
          if (d > r) continue;
          const k = 1 - d / r;
          if (bayer(zx + xx, zy + yy) > (armed ? 0.62 + k * 0.3 : 0.26 * k)) continue;
          pixelA(f, zx + xx, zy + yy, armed ? 0xff4a8a58 : 0xff2a4a34, (armed ? 0.46 : 0.16) * fade * (0.55 + k * 0.45));
        }
      }
      // 漂动的雾气颗粒
      for (let i = 0; i < 5; i++) {
        const t = (g.time * 0.5 + i * 0.21) % 1;
        const a = i * 2.4 + z.x * 0.01;
        const px = zx + Math.round(Math.cos(a) * r * 0.7);
        const py = zy + Math.round(Math.sin(a) * r * 0.35 - t * 8);
        pixelA(f, px, py, 0xff9ae0b0, 0.25 * fade);
      }
      drawRing(f, zx, zy, r, 0xff6fae7a, armed ? 0.22 * fade : 0.1 * fade, 1);
      if (armed) addLight(f, zx, zy, r + 10, 0xff6fae7a, 0.3);
    } else {
      const hot = armed ? 1 : (0.35 + 0.65 * Math.abs(Math.sin(z.t * 14)));
      for (let yy = -r; yy <= r; yy += 2) {
        for (let xx = -r; xx <= r; xx += 2) {
          const d = Math.hypot(xx, yy * 1.7);
          if (d > r) continue;
          const k = 1 - d / r;
          if (bayer(zx + xx, zy + yy) > 0.42 * hot + k * 0.3) continue;
          pixelA(f, zx + xx, zy + yy, armed ? 0xff3a8aff : 0xff206ad0, (armed ? 0.34 : 0.2) * fade * (0.5 + k * 0.6));
        }
      }
      drawRing(f, zx, zy, r, armed ? 0xff5a9aff : 0xff8a6ae0, (armed ? 0.3 : 0.18) * fade, armed ? 2 : 1);
      if (armed) addLight(f, zx, zy, r + 18, 0xff5a9aff, 0.5);
    }
  }
  for (const it of list) {
    if (it.k === 0) {
      const pr = it.o;
      const [px, py] = S(pr.x, pr.y, cam);
      if (g.broken && g.broken.has(pr.key)) continue;
      // 烛台/火盆由 pixelfx 的环境特效整只画出（自带铁盆/蜡柱），这里不再叠一层小 sprite
      if (pr.kind !== "candle" && pr.kind !== "brazier") {
        const spr = propSprite(pr.kind);
        drawSprite(f, spr, px - spr.w / 2, py - spr.foot, {
          outline: false, alpha: pr.kind === "grave" ? 0.95 : 1,
        });
      }
    } else if (it.k === 1) {
      drawEnemy(f, it.o, cam, g);
    } else if (it.k === 2) {
      drawDrop(f, it.o, cam, g.time);
    } else {
      drawPlayer(f, p, cam, g);
    }
  }

  // 宝石（不参与排序，永远在实体上方的光点）
  for (const gm of g.gems) drawGem(f, gm, cam, g.time);

  // 子弹
  for (const b of g.bullets) {
    const [bx, by] = S(b.x, b.y, cam);
    disc(f, bx, by, b.r + 1, b.color, 0.5);
    disc(f, bx, by, b.r, 0xffffffff, 0.95);
    pixelA(f, bx - 2, by, b.color, 0.7);
    pixelA(f, bx - 3, by + 1, b.color, 0.4);
    addLight(f, bx, by, 18, b.color, 0.5);
  }
  for (const b of g.ebullets) {
    const [bx, by] = S(b.x, b.y, cam);
    disc(f, bx, by, b.r + 1, 0xff120a2a, 0.8);
    disc(f, bx, by, b.r, b.c, 0.9);
  }

  // 玩家的斩击可视化
  for (const w of p.weapons) {
    if (!w.slashT || w.slashT <= 0) continue;
    const def = weaponDef(w.id);
    const lv = def.levels[Math.min(w.lvl - 1, def.levels.length - 1)];
    const [px, py] = S(p.x, p.y - 8, cam);
    drawSlash(f, px, py, w.slashAng || 0, (lv.range || 40) * g.st.area, lv.arc || 1.5, w.slashT, def.evolved ? 0xff6be2ff : 0xffc8e6f2);
  }

  // 光环 / 冲击波
  for (const r of g.rings) {
    const [rx, ry] = S(r.x, r.y - 6, cam);
    const k = clamp(1 - r.r / (r.max || 160), 0, 1);
    drawRing(f, rx, ry, r.r, r.c, 0.18 + k * 0.5, r.w || 2);
  }

  if (!DBG_NOFX) fx.draw(f, "front", cam);

  // 粒子
  for (const q of g.parts) {
    const [qx, qy] = S(q.x, q.y, cam);
    const a = clamp(q.life / q.max * 1.3, 0, 1);
    if (q.s > 1) fillRect(f, qx, qy, q.s, q.s, q.c);
    else pixelA(f, qx, qy, q.c, a);
  }
  // 伤害数字（设置里可以关掉，满屏数字对部分玩家太吵）
  if (se.numbers !== 0) {
    for (const n of g.nums) {
      const [nx, ny] = S(n.x, n.y, cam);
      const a = clamp(n.life / n.max * 1.6, 0, 1);
      text(f, n.v, nx, ny, n.c, { font: n.big ? "big" : "mini", scale: n.big ? 1 : 1, align: "center", outline: C.ink, a });
    }
  }

  // 光照与暗处
  // 变体「无光」：玩家自带的光圈收窄，暗处更厚，靠火盆和月光认路
  const vision = g.modMul && g.modMul.vision ? g.modMul.vision : 1;
  const [ppx, ppy] = S(p.x, p.y, cam);
  addLight(f, ppx, ppy - 14, 132 * vision, C.emberHi, 0.24, 12);
  addLight(f, ppx, ppy - 6, 74 * vision, C.ember, 0.18);
  if (g.frenzy > 0) addLight(f, ppx, ppy - 12, 110, 0xff3c5aff, 0.45);
  for (const e of g.enemies) {
    if (e.boss) { const [ex, ey] = S(e.x, e.y - 24, cam); addLight(f, ex, ey, 150, 0xff8a4aff, 0.55); }
    else if (e.elite) { const [ex, ey] = S(e.x, e.y - 12, cam); addLight(f, ex, ey, 64, 0xff6be2ff, 0.5); }
  }
  for (const d of g.drops) {
    const [dx, dy] = S(d.x, d.y - 6, cam);
    addLight(f, dx, dy, 46, d.kind === "heart" ? 0xff7c5aff : C.goldHi, 0.55);
  }
  for (const gm of g.gems) {
    const [gx, gy] = S(gm.x, gm.y, cam);
    addLight(f, gx, gy, 14, 0xfff0c858, 0.4);
  }
  if (!DBG_NOSHADE) shadeDarkness(f, lights, vision < 1 ? 0.52 : 0.42, C.void, vision < 1 ? 0.34 : 0.26, 0);
  // 接触阴影放在光照之后：叠在灯光上的阴影会被加色光洗掉，
  // 角色就会像站在一团光上（"漂浮"的主因）。
  if (!DBG_NOSHADE) {
    for (const e of g.enemies) {
      const [ex, ey] = S(e.x, e.y, cam);
      drawShadow(f, ex, ey, e.r * 1.35, e.r * 0.5, e.boss ? 0.62 : 0.5);
    }
    {
      const [px2, py2] = S(p.x, p.y, cam);
      drawShadow(f, px2, py2, 12, 4.6, 0.55);
    }
  }

  // HUD
  drawHud(f, g);

  // 受击红边（设置里可以关掉，闪烁敏感者用）
  if (g.flashT > 0 && se.flash !== 0) {
    const a = Math.min(0.6, g.flashT * 3.2);
    const band = 9;
    for (let i = 0; i < band; i++) {
      const k = a * Math.pow(1 - i / band, 1.7);
      const tintRow = (yy, kk) => {
        const row = yy * W;
        for (let x = 0; x < W; x++) {
          const i0 = row + x, c = f.color[i0];
          const rr = (c & 255) * (1 - kk) + 190 * kk;
          const gg = ((c >>> 8) & 255) * (1 - kk) + 28 * kk;
          const bb = ((c >>> 16) & 255) * (1 - kk) + 44 * kk;
          f.color[i0] = 0xff000000 | ((bb | 0) << 16) | ((gg | 0) << 8) | (rr | 0);
        }
      };
      tintRow(i, k);
      tintRow(H - 1 - i, k);
      for (let y = 0; y < H; y++) {
        const kk = k * 0.7;
        for (const x of [i, W - 1 - i]) {
          const c2 = f.color[y * W + x];
          const rr = (c2 & 255) * (1 - kk) + 190 * kk;
          const gg = ((c2 >>> 8) & 255) * (1 - kk) + 28 * kk;
          const bb = ((c2 >>> 16) & 255) * (1 - kk) + 44 * kk;
          f.color[y * W + x] = 0xff000000 | ((bb | 0) << 16) | ((gg | 0) << 8) | (rr | 0);
        }
      }
    }
  }
  // 毒雾：贴边绿雾，提示"你正泡在毒里"
  if (g.miasmaT > 0) {
    const a = Math.min(0.34, g.miasmaT * 1.6);
    const band = 16;
    for (let i = 0; i < band; i++) {
      const k = a * Math.pow(1 - i / band, 1.3);
      for (let x = 0; x < W; x++) {
        for (const yy of [i, H - 1 - i]) {
          const i0 = yy * W + x, c = f.color[i0];
          const rr = (c & 255) * (1 - k) + 40 * k;
          const gg = ((c >>> 8) & 255) * (1 - k) + 120 * k;
          const bb = ((c >>> 16) & 255) * (1 - k) + 62 * k;
          f.color[i0] = 0xff000000 | ((bb | 0) << 16) | ((gg | 0) << 8) | (rr | 0);
        }
      }
    }
  }
  // 天将亮：从屏幕顶部往下铺一层暖光，越接近 540s 越亮。
  // 用垂直渐变而不是整屏平涂，避免把画面混成一块脏棕色。
  if (g.dawn) {
    const k = clamp((g.time - DAWN_TIME) / Math.max(1, FINAL_TIME - DAWN_TIME), 0, 1);
    const cc = f.color;
    for (let by = 0; by < H; by += 8) {
      const vert = Math.max(0, 1 - (by / H) * 1.15);
      const kk0 = (0.06 + k * 0.12) * vert + (0.14 + k * 0.24) * vert * vert;
      if (kk0 <= 0.004) continue;
      const yEnd = Math.min(by + 8, H);
      for (let y = by; y < yEnd; y++) {
        const row = y * W;
        for (let x = 0; x < W; x++) {
          const i = row + x, c = cc[i];
          const kk = kk0 * (0.94 + bayer(x, y) * 0.12);
          const r = c & 255, g2 = (c >>> 8) & 255, b = (c >>> 16) & 255;
          const nr = (r + (255 - r) * kk) | 0;
          const ng = (g2 + (210 - g2) * kk) | 0;
          const nb = (b + (156 - b) * kk) | 0;
          cc[i] = 0xff000000 | (nb << 16) | (ng << 8) | nr;
        }
      }
    }
  }
  return cam;
}

// ---------------------------------------------------------------- 实体
function drawPlayer(f, p, cam, g) {
  const [px, py] = S(p.x, p.y, cam);
  const frames = HERO_SPRITES[g.char.id];
  const spr = frames[p.step % frames.length] || frames[0];
  // 不再给走路加 1px 上下抖动：相位对齐后，任何位移抖动都会被放大成"人物在抖"
  const bob = 0;
  const hurt = p.hurtT > 0 ? 0.5 + Math.sin(g.time * 50) * 0.3 : 0;
  drawSprite(f, spr, px - spr.w / 2, py - spr.foot + bob, {
    flip: p.flip, flash: p.iframe > 0 ? 0.25 : hurt,
  });
  // 武器：攻击瞬间在手上画一道刃光
  const w = p.weapons[0];
  if (w && w.slashT > 0) {
    const def = weaponDef(w.id);
    const icon = HELD[def.icon];
    if (icon) {
      const hand = p.flip ? -10 : 10;
      drawSprite(f, icon, px + hand - icon.w / 2, py - 16 + bob, { flip: p.flip, outline: C.ink });
    }
  }
  // 冲刺冷却小条
  if (p.dashCd > 0) {
    const k = 1 - p.dashCd / (g.char.perk === "dash" ? 0.9 : 1.15);
    fillRect(f, px - 9, py + 5, 18, 2, C.ink);
    fillRect(f, px - 9, py + 5, Math.round(18 * k), 2, C.moon);
  }
  // 低血量描红
  if (p.hp / p.maxHp < 0.3 && Math.sin(g.time * 8) > 0) {
    drawRing(f, px, py - 8, 14, C.red, 0.35, 1);
  }
}

function drawTotem(f, e, ex, ey, g) {
  const k = clamp(e.hp / e.maxHp, 0, 1);
  const pulse = 0.5 + Math.sin(g.time * 3 + e.x * 0.13) * 0.3;
  // 地面光圈：墓碑群是灰白的，只有图腾带紫光，远看也能分辨
  disc(f, ex, ey + 2, 17, 0xff8a5ce8, 0.07 + pulse * 0.09);
  drawRing(f, ex, ey + 1, 9, 0xffb07ce8, 0.32 + pulse * 0.22, 2);
  fillRect(f, ex - 7, ey - 2, 14, 4, 0xff1a1226);
  const top = ey - 40;
  // 柱身：外深内亮，两侧各一道高光，比墓碑更高更窄更"人工"
  fillRect(f, ex - 6, top, 12, 40, 0xff0a0610);
  fillRect(f, ex - 5, top + 1, 10, 38, 0xff3a2a52);
  fillRect(f, ex - 3, top + 2, 6, 36, 0xff241a38);
  fillRect(f, ex - 5, top + 2, 1, 36, 0xff6b4a9a);
  fillRect(f, ex + 4, top + 2, 1, 36, 0xff6b4a9a);
  // 五个符文槽：血量越低亮得越少，玩家能一眼看出还要打几下
  const notches = 5;
  for (let i = 0; i < notches; i++) {
    const on = i + 0.5 < k * notches;
    const yy = top + 8 + i * 7;
    fillRect(f, ex - 3, yy, 6, 4, on ? 0xffb07ce8 : 0xff2a2038);
    if (on) {
      pixelA(f, ex, yy + 1, 0xffffffff, 0.8);
      pixelA(f, ex - 1, yy + 1, 0xffe8d6ff, 0.55);
      pixelA(f, ex + 1, yy + 1, 0xffe8d6ff, 0.55);
    }
  }
  // 顶部符文：菱形 + 向上的光柱，在夜里像一根点燃的旗杆
  const ry = top - 3;
  for (let i = 0; i <= 4; i++) {
    const c = i === 0 ? 0xffffffff : 0xffd8b8ff;
    pixelA(f, ex, ry - i, c, 0.95);
    pixelA(f, ex, ry + i, c, 0.95);
    pixelA(f, ex - i, ry, c, 0.95);
    pixelA(f, ex + i, ry, c, 0.95);
  }
  for (let i = 1; i <= 10; i++) pixelA(f, ex, ry - 4 - i, 0xffb07ce8, Math.max(0, 0.5 - i * 0.045));
  disc(f, ex, ry, 9, 0xffb07ce8, 0.12 + pulse * 0.16);
  // 与夜王之间的维系光线（只有本体还活着时才画）
  if (e.root && e.root.hp > 0) {
    const gx = ex + Math.round(e.root.x - e.x), gy = ey + Math.round(e.root.y - e.y) - 10;
    for (let i = 1; i < 12; i++) {
      const t = i / 12;
      const a = 0.06 + Math.max(0, Math.sin(g.time * 5 - t * 4)) * 0.1;
      pixelA(f, ex + (gx - ex) * t, ry + (gy - ry) * t, 0xff8a5ce8, a);
    }
  }
  // 血条：宽一点，并随血量变色
  const bw = 22;
  fillRect(f, ex - bw / 2 - 1, top - 16, bw + 2, 4, C.ink);
  fillRect(f, ex - bw / 2, top - 15, Math.round(bw * k), 2, k > 0.5 ? 0xffb07ce8 : 0xffff6b8a);
}

function drawEnemy(f, e, cam, g) {
  const [ex, ey] = S(e.x, e.y, cam);
  if (e.totem) { drawTotem(f, e, ex, ey, g); return; }
  let spr = ENEMY_SPRITES[e.sprite];
  if (e.boss) spr = ENEMY_SPRITES[Math.floor(g.time * (e.phase2 ? 4.4 : 2.4)) % 2 ? "bossB" : "boss"];
  if (!spr) return;
  const scale = e.scale || 1;
  const w = Math.round(spr.w * scale), h = Math.round(spr.h * scale);
  // 单帧精灵在移动时靠 1px 的"迈步"交替制造步行错觉：
  // 向下压 1px 是踩地，向上抬 1px 会变成跳，所以只用向下。
  const step = e.moving && !e.boss ? Math.floor(e.anim * 9) % 2 : 0;
  const x = ex - w / 2, y = ey - Math.round(spr.foot * scale) + step;
  const flash = e.flash > 0 ? Math.min(0.9, e.flash) : 0;
  if (scale !== 1) {
    // 精英放大：逐像素采样绘制（数量少，可接受）
    for (let sy = 0; sy < h; sy++) {
      for (let sx = 0; sx < w; sx++) {
        const c = spr.data[((sy / scale) | 0) * spr.w + ((sx / scale) | 0)];
        if (!c) continue;
        const cc = flash > 0.34 ? 0xffffffff : flash > 0 ? mix(c, 0xffffffff, flash) : c;
        pixelA(f, x + sx, y + sy, cc, 1);
      }
    }
  } else {
    drawSprite(f, spr, x, y, { flash });
  }
  if (e.boss && e.phase2) {
    // 二阶段：脚下多一圈血色冲击环，和血条上的 50% 刻线呼应
    const pr = Math.round(spr.w * 0.62) + Math.round(Math.sin(g.time * 4) * 2);
    drawRing(f, ex, ey - 10, pr, 0xff4a86ff, 0.34, 1);
    drawRing(f, ex, ey - 10, pr + 4, 0xff8a4aff, 0.18, 1);
  }
  if (e.elite && !e.boss) {
    const pulse = 0.3 + Math.sin(g.time * (e.affix === "swift" ? 9 : 5)) * 0.12;
    const ringC = e.affix === "swift" ? 0xff9be8ff : e.affix === "burst" ? 0xff4a86ff : 0xff6be2ff;
    drawRing(f, ex, ey - 8, Math.round(spr.w * 0.7), ringC, pulse, 1);
    // 护盾词缀：画一圈随剩余护盾缩短的弧，让"先破盾"看得见
    if (e.affix === "ward" && e.shield > 0 && e.maxShield) {
      const k = clamp(e.shield / e.maxShield, 0, 1);
      const rr = Math.round(spr.w * 0.8) + 1;
      const seg = Math.max(2, Math.round(16 * k));
      for (let i = 0; i < seg; i++) {
        const a = -Math.PI * 0.5 + (i / 16) * TAU;
        pixelA(f, ex + Math.cos(a) * rr, ey - 8 + Math.sin(a) * rr, 0xff9be8ff, 0.6);
      }
    }
  }
  if (e.hp < e.maxHp && (e.elite || e.boss)) {
    const bw = e.boss ? 64 : 26;
    const k = clamp(e.hp / e.maxHp, 0, 1);
    fillRect(f, ex - bw / 2 - 1, ey - Math.round(spr.foot * scale) - 6, bw + 2, 4, C.ink);
    fillRect(f, ex - bw / 2, ey - Math.round(spr.foot * scale) - 5, Math.round(bw * k), 2, e.boss ? 0xff8a4aff : C.gold);
  }
}

function drawDrop(f, d, cam, t) {
  const [dx, dy] = S(d.x, d.y, cam);
  if (d.kind === "heart") {
    const bob = Math.sin(t * 4 + d.x) * 1.5;
    drawSprite(f, ITEMS.heart, dx - 4, dy - 10 + bob, { outline: C.ink });
  } else if (d.kind === "chest") {
    const bob = Math.sin(t * 3) * 1.2;
    drawSprite(f, ITEMS.chest, dx - 7, dy - 14 + bob, { outline: C.ink, flash: Math.sin(t * 6) > 0.9 ? 0.3 : 0 });
    drawRing(f, dx, dy - 6, 11 + Math.sin(t * 3) * 2, C.goldHi, 0.3, 1);
  }
}

function drawGem(f, gm, cam, t) {
  const [gx, gy] = S(gm.x, gm.y, cam);
  const bob = Math.sin(t * 5 + gm.x * 0.3 + gm.y * 0.2) * 1.4;
  const spr = gm.kind >= 3 ? ITEMS.gem4 : gm.kind === 2 ? ITEMS.gem3 : ITEMS.gem2;
  const s2 = gm.kind === 1 ? ITEMS.gem1 : spr;
  drawSprite(f, s2, gx - s2.w / 2, gy - 6 + bob, { outline: C.ink });
  if (Math.sin(t * 9 + gm.x) > 0.86) pixelA(f, gx + 2, gy - 8 + bob, 0xffffffff, 0.8);
}

function drawSlash(f, cx, cy, ang, range, arc, tLeft, color) {
  const k = clamp(1 - tLeft / 0.22, 0, 1);
  const a = 1 - k * 0.85;
  const r0 = range * (0.45 + k * 0.5);
  for (let r = r0; r <= range; r += 2.2) {
    const fade = 1 - (r - r0) / (range - r0 + 0.001);
    const step = 0.045 + (1 - fade) * 0.05;
    for (let q = -arc / 2; q <= arc / 2; q += step) {
      const edge = 1 - Math.abs(q) / (arc / 2);
      const x = cx + Math.cos(ang + q) * r;
      const y = cy + Math.sin(ang + q) * r * 0.72;
      pixelA(f, x, y, edge > 0.75 ? 0xffffffff : color, a * (0.35 + edge * 0.65) * fade);
    }
  }
}

// ---------------------------------------------------------------- HUD
function fmtTime(t) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function drawHud(f, g) {
  if (g.state === "title") return;
  const p = g.p;
  // XP 条
  fillRect(f, 0, 0, W, 3, 0xff120a10);
  const maxed = g.level >= MAX_LEVEL;
  const need = xpNeed(g.level);
  const xk = maxed ? 1 : clamp(g.xp / need, 0, 1);
  fillRect(f, 0, 0, Math.round(W * xk), 3, maxed ? 0xff3f7c8f : 0xff8f6330);
  fillRect(f, 0, 2, Math.round(W * xk), 1, maxed ? 0xff7fd6ea : 0xffcfa46a);
  // 血潮 / 狂怒条
  if (g.frenzy > 0) {
    fillRect(f, 0, 4, W, 3, 0xff0a0f2a);
    fillRect(f, 0, 4, Math.round(W * (g.frenzy / 8)), 3, C.frenzy);
  } else if (g.tideActive()) {
    fillRect(f, 0, 4, W, 3, 0xff120a24);
    fillRect(f, 0, 4, Math.round(W * clamp(g.tideKills / 40, 0, 1)), 3, 0xff4b3ac2);
  }

  // 顶栏文字
  text(f, `LV ${g.level}${maxed ? " MAX" : ""}`, 6, 9, C.text, { font: "mini", outline: C.ink });
  if (maxed && g.boon > 0) {
    const bx2 = 6 + measureText(`LV ${g.level} MAX`, "mini", 1) + 6;
    text(f, `BOON x${g.boon}`, bx2, 9, 0xff9fd07a, { font: "mini", outline: C.ink });
  }
  // 天亮倒计时：Boss 出现后先把"还要撑多久"亮出来，天亮后改为倒数收束
  if (g.dawn) {
    const left = Math.max(0, Math.ceil(FINAL_TIME - g.time));
    text(f, `DAWN ${left}s`, W / 2, 9, 0xffffd79a, { font: "mini", align: "center", outline: C.ink });
  } else if (g.time >= DAWN_TIME - 55) {
    const left = Math.max(0, Math.ceil(DAWN_TIME - g.time));
    text(f, `DAWN in ${left}s`, W / 2, 9, 0xffc98a, { font: "mini", align: "center", outline: C.ink });
  } else {
    text(f, fmtTime(g.time), W / 2, 9, g.tideActive() ? 0xff8a8aff : C.text, { font: "mini", align: "center", outline: C.ink });
  }
  text(f, `${g.kills}`, W - 6, 9, C.text, { font: "mini", align: "right", outline: C.ink });
  // 当前区域（中英混排走 canvas 只有 ASCII，所以这里用拼音式缩写 + 中文走 DOM 不现实，直接用区域名的 ASCII 标记）
  if (g.region) text(f, g.region.tag || g.region.id.toUpperCase(), W / 2, 36, 0xff7e8aa0, { font: "mini", align: "center", outline: C.ink });

  // Boss 血条：三段式，阶段推进时左标签与刻线会变
  const boss = g.enemies.find((e) => e.boss);
  if (boss) {
    const bw = 286, bx = (W - bw) / 2, by = 62;
    const bk = clamp(boss.hp / boss.maxHp, 0, 1);
    const st = boss.stage || 1;
    const tot = (g.bossTotems || []).length;
    fillRect(f, bx - 2, by - 2, bw + 4, 11, C.ink);
    fillRect(f, bx - 1, by - 1, bw + 2, 9, 0xff2a0f38);
    fillRect(f, bx, by, bw, 7, 0xff140a1e);
    const flashing = boss.invuln > 0 && Math.floor(g.time * 12) % 2 === 0;
    fillRect(f, bx, by, Math.round(bw * bk), 7, flashing ? 0xffe8dcff : 0xff9b3fd0);
    fillRect(f, bx, by, Math.round(bw * bk), 2, flashing ? 0xffffffff : 0xfff0c9ff);
    for (let i = 1; i < 10; i++) fillRect(f, bx + Math.round((bw / 10) * i), by, 1, 7, 0xff140a1e);
    // 1/3 与 2/3 刻线：越过之后变成暗紫，告诉玩家这一段已经打穿了
    for (const q of [1 / 3, 2 / 3]) {
      fillRect(f, bx + Math.round(bw * q), by - 3, 1, 13, bk <= q ? 0xff5a3a78 : 0xffe6b6ff);
    }
    const roman = ["I", "II", "III"][st - 1] || "III";
    const label = `NIGHT KING ${roman}`;
    text(f, label, bx, by - 9, 0xffe6b6ff, { font: "mini", outline: C.ink });
    if (tot) {
      const lx = bx + measureText(label, "mini", 1) + 6;
      text(f, `T${tot}`, lx, by - 9, 0xffb07ce8, { font: "mini", outline: C.ink });
    }
    if (boss.rage) text(f, "DAWN", bx + bw / 2, by - 9, 0xffffd79a, { font: "mini", align: "center", outline: C.ink });
    else if (boss.phase2) text(f, "BERSERK", bx + bw / 2, by - 9, 0xff4a86ff, { font: "mini", align: "center", outline: C.ink });
    text(f, `${Math.ceil(bk * 100)}%`, bx + bw, by - 9, 0xffe6b6ff, { font: "mini", align: "right", outline: C.ink });
  }

  // 底部：生命
  const hpY = H - 27;
  const hpW = 118;
  fillRect(f, 6, hpY - 1, hpW + 2, 11, C.ink);
  fillRect(f, 7, hpY, hpW, 9, 0xff120d1a);
  const hk = clamp(p.hp / p.maxHp, 0, 1);
  fillRect(f, 7, hpY, Math.round(hpW * hk), 9, C.hp);
  fillRect(f, 7, hpY, Math.round(hpW * hk), 2, 0xff867ae0);
  for (let i = 1; i < 6; i++) fillRect(f, 7 + i * 20, hpY, 1, 9, 0xff120d1a);
  text(f, `${Math.max(0, Math.ceil(p.hp))}/${Math.round(p.maxHp)}`, 7 + hpW + 6, hpY + 2, 0xffe9e7f6, { font: "mini", outline: C.ink });

  // 右侧：冲刺
  const dx = W - 34, dy = H - 30;
  fillRect(f, dx, dy, 26, 18, C.ink);
  fillRect(f, dx + 1, dy + 1, 24, 16, 0xff191014);
  const dk = p.dashCd <= 0 ? 1 : 1 - p.dashCd / (g.char.perk === "dash" ? 0.9 : 1.15);
  fillRect(f, dx + 1, dy + 15 - Math.round(14 * dk), 24, Math.round(14 * dk), p.dashCd <= 0 ? C.moon : C.moonLo);
  text(f, "DASH", dx + 13, dy + 5, p.dashCd <= 0 ? 0xff20160a : 0xfff2e39f, { font: "mini", align: "center" });

  // 触屏摇杆
  const joy = g.joy;
  if (joy && joy.active) {
    drawRing(f, joy.ox, joy.oy, 30, 0xfff2e39f, 0.45, 2);
    drawRing(f, joy.ox, joy.oy, 12, 0xffffffff, 0.6, 1);
    disc(f, joy.ox + joy.dx * 22, joy.oy + joy.dy * 22, 9, 0xfff2e39f, 0.5);
    disc(f, joy.ox + joy.dx * 22, joy.oy + joy.dy * 22, 7, 0xfffffbe8, 0.7);
  } else if ((!joy || !joy.touched) && g.time < 14) {
    text(f, "WASD / DRAG TO MOVE", W / 2, H - 64, 0xff9c8f8a, { font: "mini", align: "center", a: 0.7 });
  }

  // 低血量红边
  if (p.hp / p.maxHp < 0.3) {
    const a = 0.25 + Math.sin(g.time * 6) * 0.12;
    for (let i = 0; i < 5; i++) {
      for (let x = 0; x < W; x++) pixelA(f, x, i, C.red, a * (1 - i / 5));
      for (let x = 0; x < W; x++) pixelA(f, x, H - 1 - i, C.red, a * (1 - i / 5));
    }
  }
}

// 区域色调：按 8×8 块取当前生物群系的颜色，向地面混过去（带 Bayer 抖动，避免色带）
function tintRegion(f, cam) {
  const cc = f.color;
  const ox = cam.x - W / 2, oy = cam.y - H / 2;
  for (let by = 0; by < H; by += 8) {
    for (let bx = 0; bx < W; bx += 8) {
      const reg = regionAt(ox + bx + 4, oy + by + 4);
      const tint = reg.tint;
      const k0 = reg.tintK * 256;
      const tr = tint & 255, tg = (tint >>> 8) & 255, tb = (tint >>> 16) & 255;
      const yEnd = Math.min(by + 8, H), xEnd = Math.min(bx + 8, W);
      for (let y = by; y < yEnd; y++) {
        const row = y * W;
        for (let x = bx; x < xEnd; x++) {
          const i = row + x;
          const c = cc[i];
          if (!c) continue;
          const k = (k0 * (0.86 + bayer(x, y) * 0.28)) >> 8;
          const r = c & 255, g2 = (c >>> 8) & 255, b = (c >>> 16) & 255;
          const nr = r + (((tr - r) * k) >> 8);
          const ng = g2 + (((tg - g2) * k) >> 8);
          const nb = b + (((tb - b) * k) >> 8);
          cc[i] = 0xff000000 | (nb << 16) | (ng << 8) | nr;
        }
      }
    }
  }
}