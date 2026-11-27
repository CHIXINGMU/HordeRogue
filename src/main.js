// 引导：画布缩放、输入、固定步长循环、状态机、URL 调试参数。
import { W, H, newFrame, blitFrame, clamp } from "./pixel.js";
import { Game } from "./game.js";
import { Fx } from "./fx.js";
import { render } from "./renderer.js";
import { UI } from "./ui.js";
import { loadSave, saveSave, volOf } from "./save.js";
import { weaponDef, DAWN_TIME, CHARACTERS } from "./content.js";
import { regionAt } from "./regions.js";
import { nearProps } from "./world.js";
import { initAudio, sfx, setMuted, startAmbient, setMusic, setVolumes } from "./audio.js";

const canvas = document.getElementById("cv");
const ctx = canvas.getContext("2d", { alpha: false });
ctx.imageSmoothingEnabled = false;
const frame = newFrame(W, H);
const img = ctx.createImageData(W, H);
const fx = new Fx();
const game = new Game();
const save = loadSave();
game.state = "title";
game.joy = { active: false, ox: 0, oy: 0, dx: 0, dy: 0, touched: false };

const params = new URLSearchParams(location.search);
const GOD = params.get("god") === "1";
const stage = document.getElementById("stage");
let mode = "title";
let pausedFromTouch = false;
let advancing = false;

// ---------------------------------------------------------------- 种子 / 每日挑战
// 每日挑战：同一天所有人拿到同一个种子与角色。日期用本地日历，
// 角色按 UTC 天数轮换，所以"今天用什么角色"是全局一致的。
function pad2(n) { return String(n).padStart(2, "0"); }
function todayKey() {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}
function todayLabel() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function dailyCharId() {
  const d = new Date();
  const days = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  return CHARACTERS[Math.abs(days) % CHARACTERS.length].id;
}
function dailyCharName() {
  const c = CHARACTERS.find((x) => x.id === dailyCharId());
  return c ? c.name : "";
}
let dailyRun = false;   // 本局是不是每日挑战（决定重开时是否沿用当日种子）
let forcedMods = [];    // ?mods= 指定的变体 id 列表

// ---------------------------------------------------------------- 缩放
// 安全区：刘海/底部手势条会盖住 HUD 与冲刺键。CSS 把 env() 写进自定义属性，
// 这里读出来，把整个 360×720 舞台缩进安全矩形里。
function safeInset(name) {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name);
  const v = parseFloat(raw);
  return Number.isFinite(v) ? v : 0;
}
function fit() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const sal = safeInset("--sal"), sar = safeInset("--sar");
  const sat = safeInset("--sat"), sab = safeInset("--sab");
  const aw = Math.max(160, vw - sal - sar);
  const ah = Math.max(240, vh - sat - sab);
  let s = Math.min(aw / W, ah / H);
  s = s >= 1 ? Math.floor(s * 2) / 2 : s;
  const x = sal + (aw - W * s) / 2;
  const y = sat + (ah - H * s) / 2;
  stage.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) scale(${s})`;
}
window.addEventListener("resize", fit);
fit();
// 调试/自动化用的句柄（?debug=1 的覆盖层与端到端脚本都靠它读状态）
window.__game = game;
if (params.get("debug") === "1") {
  const d = document.createElement("div");
  d.style.cssText = "position:fixed;left:0;top:0;z-index:99;background:#000;color:#0f0;font:11px monospace;padding:2px;white-space:pre";
  const r = stage.getBoundingClientRect();
  d.textContent = `vw=${innerWidth} vh=${innerHeight} dpr=${devicePixelRatio}\nrect=${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}\ntf=${stage.style.transform}`;
  document.body.appendChild(d);
}
if (params.get("debug") === "3") {
  const d = document.createElement("div");
  d.style.cssText = "position:fixed;left:0;top:0;z-index:99;background:rgba(0,0,0,.72);color:#8f8;font:10px monospace;padding:3px;white-space:pre;line-height:1.35";
  document.body.appendChild(d);
  setInterval(() => {
    const g = game;
    d.textContent = [
      `t=${g.time.toFixed(1)} state=${g.state} fps=${lastFps.toFixed(0)}`,
      `hp=${g.p.hp.toFixed(0)}/${g.p.maxHp.toFixed(0)} lv=${g.level} xp=${g.xp.toFixed(0)}`,
      `kills=${g.kills} enemies=${g.enemies.length} gems=${g.drops.length}`,
      `weapons=${g.p.weapons.map((w) => w.id + ":" + w.lvl).join(",")}`,
      `passives=${Object.entries(g.p.passives).map(([k, v]) => k + v).join(",")}`,
      `tide=${g.tideActive()} k=${g.tideKills} frenzy=${g.frenzy.toFixed(1)}`,
      `region=${g.region ? g.region.id : "-"} pos=${Math.round(g.p.x)},${Math.round(g.p.y)} zones=${(g.zones || []).length}`,
      `fx=${fx.list.length}/${fx.ambient.size} names=${fx.list.map((i) => i.name).join("|")}`,
    ].join("\n");
  }, 120);
}
if (params.get("debug") === "2") {
  const d = document.createElement("div");
  d.style.cssText = "position:fixed;left:0;bottom:0;z-index:99;background:#000;color:#0f0;font:10px monospace;padding:2px;white-space:pre";
  const rows = [];
  document.querySelectorAll(".screen").forEach((s) => {
    const cs = getComputedStyle(s);
    rows.push(`${s.id}: disp=${cs.display} op=${cs.opacity} bg=${cs.backgroundImage.slice(0, 46)}`);
  });
  const b = document.querySelector("#banner");
  rows.push(`banner: op=${getComputedStyle(b).opacity} cls=${b.className} txt=${b.textContent.slice(0, 12)}`);
  d.textContent = rows.join("\n");
  document.body.appendChild(d);
}

// ---------------------------------------------------------------- 输入
const keys = new Set();
let dashQueued = false;
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) e.preventDefault();
  keys.add(k);
  if (k === " " || k === "shift") dashQueued = true;
  if (k === "p" && game.state === "play") doPause();
});
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener("blur", () => { keys.clear(); if (game.state === "play") doPause(); });

let pointerId = null;
function stagePoint(e) {
  const r = stage.getBoundingClientRect();
  const s = r.width / W;
  return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s };
}
canvas.addEventListener("pointerdown", (e) => {
  if (game.state !== "play") return;
  pointerId = e.pointerId;
  const pt = stagePoint(e);
  game.joy.active = true;
  game.joy.touched = true;
  game.joy.ox = pt.x; game.joy.oy = pt.y;
  game.joy.dx = 0; game.joy.dy = 0;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  if (pointerId !== e.pointerId || !game.joy.active) return;
  const pt = stagePoint(e);
  const dx = pt.x - game.joy.ox, dy = pt.y - game.joy.oy;
  const d = Math.hypot(dx, dy) || 1;
  const m = Math.min(1, d / 34);
  game.joy.dx = (dx / d) * m;
  game.joy.dy = (dy / d) * m;
});
function endPointer(e) {
  if (pointerId !== e.pointerId) return;
  pointerId = null;
  game.joy.active = false;
  game.joy.dx = game.joy.dy = 0;
}
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);

const dashBtn = document.getElementById("dash-btn");
if (dashBtn) {
  dashBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); dashQueued = true; });
}

// ---------------------------------------------------------------- 状态
// 供 ?find= 用：从近到远扫一圈，找第一个指定种类的场景道具
function findProp(kind) {
  for (let r = 0; r < 9000; r += 320) {
    for (let a = 0; a < Math.PI * 2; a += 0.28) {
      const x = game.p.x + Math.cos(a) * r, y = game.p.y + Math.sin(a) * r;
      const { props } = nearProps({ x, y }, 150);
      const hit = props.find((p) => p.kind === kind);
      if (hit) return hit;
      if (r === 0) break;
    }
  }
  return null;
}

function startRun(charId, seedOverride) {
  initAudio();
  applySettings();   // 音频上下文刚建好，把音量档位补上
  startAmbient();
  fx.clear();   // 上一局残留的特效（鬼影、火环、法阵）不许带进新局
  const meta = { upgrades: save.upgrades, settings: save.settings, difficulty: save.difficulty || 0, daily: dailyRun };
  if (seedOverride !== undefined && seedOverride !== null) meta.seed = seedOverride;
  if (forcedMods && forcedMods.length) meta.mods = forcedMods;
  game.reset(charId || UI.selected || "watch", meta);
  game.onSfx = sfx;
  game.onEnd = (won, kind) => {
    setTimeout(() => UI.showEnd(won, kind), won || kind === "dawn" ? 900 : 700);
  };
  mode = "play";
  UI._lastBanner = game.banner;
  UI.showPlay();
  UI.setBanner(game.banner.text, game.banner.sub, game.banner.kind, game.banner.accent);
  saveSave(save);
}

// 每日挑战：固定当日种子 + 当日角色
function startDaily() {
  dailyRun = true;
  startRun(dailyCharId(), todayKey());
}

function doPause() {
  if (game.state !== "play") return;
  game.state = "paused";
  UI.showPause();
}
function doResume() {
  if (game.state !== "paused") return;
  game.state = "play";
  UI.showPlay();
}
function toTitle() {
  game.state = "title";
  game.enemies.length = 0;
  game.bullets.length = 0;
  game.zones.length = 0;
  fx.clear();
  mode = "title";
  UI.showTitle();
}
function toggleMute() {
  save.muted = !save.muted;
  setMuted(save.muted);
  saveSave(save);
  UI.syncMute();
}

// 把存档里的设置应用到音频总线与当前这局（渲染层读 game.settings）
function applySettings() {
  const st = save.settings || {};
  setVolumes(volOf(st.sfx ?? 3), volOf(st.music ?? 3));
  game.settings = st;
}

// 每日挑战的展示信息（日期 / 角色 / 种子），标题页与结算页共用
function dailyInfo() {
  return { date: todayLabel(), charId: dailyCharId(), charName: dailyCharName(), seed: todayKey() };
}

UI.init(game, save, {
  start: () => { dailyRun = false; startRun(UI.selected); },
  startDaily,
  dailyInfo,
  applySettings,
  pause: doPause,
  resume: doResume,
  // 重开：每日挑战沿用当日种子，普通局开新的一局
  restart: () => startRun(game.charId || UI.selected, dailyRun ? todayKey() : null),
  toTitle,
  toggleMute,
});
setMuted(!!save.muted);
UI.syncMute();
UI.showTitle();

// ---------------------------------------------------------------- 事件 → 特效
function drainFx() {
  if (advancing) { game.fxEvents.length = 0; return; }
  for (const ev of game.fxEvents) fx.spawn(ev.name, ev.x, ev.y, ev.o);
  game.fxEvents.length = 0;
}

// ---------------------------------------------------------------- 快进（截图/调试用）
function fastForward(seconds, autoPick = true) {
  advancing = true;
  const oldSfx = game.onSfx;
  game.onSfx = null;      // 快进时不发声：既没意义，也会拖慢（控制台/音频调度）
  const step = 1 / 40;
  const t0 = performance.now();
  for (let t = 0; t < seconds; t += step) {
    if (game.state === "dead" || game.state === "won") break;
    if (game.state === "levelup") {
      const o = game.offers[Math.floor(game.r() * game.offers.length) % game.offers.length];
      if (autoPick) { game.applyUpgrade(o); UI.showPlay(); }
      else break;
      continue;
    }
    if (game.state === "altar") { game.resolveAltar(false); game.state = "play"; continue; }
    if (game.state !== "play") break;
    const a = t * 0.5;
    const flee = Math.cos(a) * 0.7;
    game.input.x = Math.sin(t * 0.55) * 0.9 + flee * 0.3;
    game.input.y = Math.cos(t * 0.73) * 0.9;
    if (game.r() < 0.004) game.input.dash = true;
    if (GOD) game.p.hp = game.p.maxHp;
    game.update(step);
    drainFx();
  }
  advancing = false;
  game.onSfx = oldSfx;
  // 快进期间 UI 计时器不走，收尾时清掉残留的横幅/提示
  UI.bannerT = 0; UI.toastT = 0;
  const bn = document.querySelector("#banner"); if (bn) bn.classList.remove("show");
  const ts = document.querySelector("#toast"); if (ts) ts.classList.remove("show");
  UI.showPlay();
  return performance.now() - t0;
}

// ---------------------------------------------------------------- 主循环
let last = performance.now();
let acc = 0;
let lastFps = 60;
const STEP = 1 / 60;
let frameNo = 0;

let lastMusic = "";
function collectInput() {
  let ix = 0, iy = 0;
  if (keys.has("a") || keys.has("arrowleft")) ix -= 1;
  if (keys.has("d") || keys.has("arrowright")) ix += 1;
  if (keys.has("w") || keys.has("arrowup")) iy -= 1;
  if (keys.has("s") || keys.has("arrowdown")) iy += 1;
  if (!ix && !iy && game.joy.active) { ix = game.joy.dx; iy = game.joy.dy; }
  const m = Math.hypot(ix, iy);
  if (m > 1) { ix /= m; iy /= m; }
  game.input.x = ix;
  game.input.y = iy;
  if (dashQueued) { game.input.dash = true; dashQueued = false; }
}

function loop(now) {
  const dt = Math.min(0.08, (now - last) / 1000);
  last = now;
  if (dt > 0) lastFps += ((1 / dt) - lastFps) * 0.08;
  frameNo++;

  if (game.state === "play" || game.state === "levelup" || game.state === "altar") {
    acc += dt;
    let guard = 0;
    while (acc >= STEP && guard++ < 5) {
      acc -= STEP;
      collectInput();
      if (GOD) game.p.hp = game.p.maxHp;
      game.update(STEP);
      if (game.state === "levelup" && !UI.lockShown) {
        UI.showLevelUp();
        UI.lockShown = true;
      }
      if (game.state === "altar" && !UI.altarShown) {
        UI.showAltar(game);
        UI.altarShown = true;
      }
      drainFx();
      if (game.banner && game.banner !== UI._lastBanner) {
        UI._lastBanner = game.banner;
        UI.setBanner(game.banner.text, game.banner.sub, game.banner.kind, game.banner.accent);
      }
      if (game.state !== "play" && game.state !== "levelup" && game.state !== "altar") break;
    }
    if (game.state === "levelup" && !UI.lockShown) { UI.showLevelUp(); UI.lockShown = true; }
    if (game.state === "altar" && !UI.altarShown) { UI.showAltar(game); UI.altarShown = true; }
    if (game.state !== "levelup") UI.lockShown = false;
    if (game.state !== "altar") UI.altarShown = false;
  } else {
    acc = 0;
  }

  // 音乐层跟随局势：夜战 → 血潮 → 狂怒 → 夜王
  {
    let mm = "night";
    if (game.state !== "title") {
      if (game.bossSpawned && !game.bossDead) mm = "boss";
      else if (game.frenzy > 0) mm = "frenzy";
      else if (game.tideActive()) mm = "tide";
    }
    if (mm !== lastMusic) { lastMusic = mm; setMusic(mm); }
  }

  fx.update(game.state === "play" || game.state === "levelup" ? dt : dt * 0.4);
  const cam = render(game, frame, fx, dt);
  blitFrame(frame, img.data);
  ctx.putImageData(img, 0, 0);
  UI.tick(dt);
  UI.syncHud();
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- 调试参数
(function boot() {
  const adv = Number(params.get("advance") || 0);
  const scr = params.get("screen");
  const seedP = params.get("seed");
  const dailyP = params.get("daily") === "1";
  // ?diff=0|1|2 直接指定难度档（调试用，会顺带解锁该档）
  const diffP = params.get("diff");
  if (diffP != null && Number.isFinite(Number(diffP))) {
    const d = Math.max(0, Math.min(2, Number(diffP) | 0));
    save.difficulty = d;
    if ((save.unlocked || 1) < d + 1) save.unlocked = d + 1;
  }
  if (scr === "title") { UI.showTitle(); }
  // ?mods=bloodmoon,dark 强制本局变体（调试与自动化用；不传则随机抽 2 个）
  forcedMods = (params.get("mods") || "").split(",").map((s) => s.trim()).filter(Boolean);
  const needRun = adv > 0 || dailyP || seedP != null || forcedMods.length > 0 || scr === "play" || scr === "levelup" || scr === "pause" || scr === "end";
  if (needRun) {
    if (dailyP) startDaily();
    else startRun(params.get("char") || undefined, seedP != null && Number.isFinite(Number(seedP)) ? (Number(seedP) >>> 0) : undefined);
    const arms0 = params.get("arms");
    const find0 = params.get("find");
    if (find0) {
      // ?find=confess|altar|brazier 把玩家放到最近的该道具旁边（验收用）
      const hit = findProp(find0);
      if (hit) {
        const touch = params.get("touch") === "1";
        game.p.x = hit.x + (touch ? 2 : 64); game.p.y = hit.y + (touch ? 0 : 36);
        game.cam.x = game.p.x; game.cam.y = game.p.y;
        game.region = regionAt(game.p.x, game.p.y);
        game.update(1 / 60);
        if (game.state === "altar") { game.resolveAltar(false); game.state = "play"; }
        game.fxEvents.length = 0;
      }
    }
    const at0 = params.get("at");
    if (at0) {
      // ?at=x,y 直接把玩家放到世界坐标（验收区域/祭坛用）
      const [ax, ay] = at0.split(",").map(Number);
      if (Number.isFinite(ax) && Number.isFinite(ay)) {
        game.p.x = ax; game.p.y = ay;
        game.cam.x = ax; game.cam.y = ay;
        game.region = regionAt(ax, ay);   // 传送后立刻切区，别等 1.2 秒滞后
        game.update(1 / 60);
        if (game.state === "altar") { game.resolveAltar(false); game.state = "play"; }
        game.fxEvents.length = 0;
      }
    }
    if (arms0) {
      // ?arms=caltrop:5,vial:3 直接指定武器（调试用，必须在快进之前生效）
      game.p.weapons = arms0.split(",").map((s) => {
        const [id, lv] = s.split(":");
        return { id: id.trim(), lvl: Math.max(1, Number(lv || 1)), t: 0.2 };
      });
      game.recompute();
    }
    const tSet = Number(params.get("time") || 0);
    if (tSet > 0) game.time = tSet;   // ?time=530 直接跳到某一秒（验收天亮收束用）
    if (adv > 0) {
      const ms = fastForward(adv, params.get("pick") !== "0");
      document.title = `adv=${adv} ${(ms / 1000).toFixed(1)}s state=${game.state} t=${game.time.toFixed(1)}`;
    }
    const lvN = Number(params.get("lv") || 0);
    for (let i = 0; i < lvN; i++) {
      const offers = game.rollOffers();
      if (!offers.length) break;
      game.applyUpgradeDirect(offers[0]);
      game.level = (game.level || 1) + 1;
    }
    if (params.get("boss") === "1") {
      game.time = Math.max(game.time, 424);
      game.bossSpawned = true;
      game.spawnBoss();
      for (let i = 0; i < 24; i++) game.spawnOne(false);
      for (let i = 0; i < 150; i++) {
        if (GOD) game.p.hp = game.p.maxHp;
        game.update(1 / 60);
        if (game.state === "altar") { game.resolveAltar(false); game.state = "play"; }
        game.fxEvents.length = 0;
      }
    }

    if (params.get("dawn") === "1") {
      // ?dawn=1 直接站到天亮前 1 秒：夜王在场，下一帧就会触发 startDawn
      game.time = Math.max(game.time, DAWN_TIME - 1);
      game.bossSpawned = true;
      game.spawnBoss();
      for (let i = 0; i < 40; i++) {
        if (GOD) game.p.hp = game.p.maxHp;
        if (game.state !== "play") break;
        game.update(1 / 60);
        if (game.state === "altar") { game.resolveAltar(false); game.state = "play"; }
        game.fxEvents.length = 0;
      }
    }

    const altarId = params.get("altar");
    if (altarId) {
      // ?altar=blood|temper|trial 直接弹祭坛面板（调试用）
      game.openAltar({ x: game.p.x + 34, y: game.p.y + 6, key: "dbg-altar" }, altarId);
      UI.showAltar(game);
      UI.altarShown = true;
    }
    const demo = params.get("fxdemo");
    if (demo) {
      // ?fxdemo=magic-circle[,秒] 在玩家脚下放一个特效，秒数用于推进到某一帧（验收/截图用）
      const [nm, sec] = demo.split(",");
      const inst = fx.spawn(nm, game.p.x, game.p.y);
      const adv2 = Number(sec || 0);
      if (inst && adv2 > 0) {
        for (let t = 0; t < adv2; t += 1 / 60) { fx.update(1 / 60); }
      }
    }
    if (params.get("zone")) game.debugZone(params.get("zone"));
    const bosshp = Number(params.get("bosshp") || 0);
    if (bosshp > 0) {
      // ?bosshp=45 把夜王直接压到 45% 血，用来验收二阶段
      const b = game.enemies.find((e) => e.boss);
      if (b) { b.hp = b.maxHp * Math.min(0.95, bosshp / 100); }
      for (let i = 0; i < 20; i++) { if (GOD) game.p.hp = game.p.maxHp; game.update(1 / 60); game.fxEvents.length = 0; }
    }
    if (params.get("elite")) {
      // ?elite=swift|ward|burst 立刻在身前放一只对应词缀的精英，便于逐个验收
      const affix = params.get("elite");
      game.spawnOne(false, true, ["swift", "ward", "burst"].includes(affix) ? affix : undefined);
      const e = game.enemies[game.enemies.length - 1];
      if (e) { e.x = game.p.x + 52; e.y = game.p.y - 26; }
      for (let i = 0; i < 30; i++) { if (GOD) game.p.hp = game.p.maxHp; game.update(1 / 60); game.fxEvents.length = 0; }
    }
    if (params.get("evo") === "1") {
      const knife = game.p.weapons.find((w) => w.id === "knife") || game.p.weapons[0];
      knife.lvl = 5;
      game.p.passives[weaponDef(knife.id).evo.passive] = 3;
      game.recompute();
      game.offers = game.rollOffers();
      game.state = "levelup";
      game.pending = 1;
      UI.showLevelUp();
    }
    if (scr === "play" || scr === "levelup" || scr === "pause" || scr === "end" || params.get("boss") === "1") {
      if (scr === "levelup") {
        game.pending = Math.max(1, game.pending);
        game.offers = game.rollOffers();
        game.state = "levelup";
        UI.showLevelUp();
      }
      if (scr === "pause") { game.state = "paused"; UI.showPause(); }
      if (scr === "end") UI.showEnd(params.get("won") === "1" || game.state === "won");
    }
  }
  if (params.get("mute") === "1") { save.muted = true; setMuted(true); UI.syncMute(); }
  if (params.get("settings") === "1") UI.openSettings("title");   // ?settings=1 直接开设置屏（截图/验收用）
  applySettings();   // 进游戏之前就把音量档位应用到总线上
  requestAnimationFrame(loop);
})();
