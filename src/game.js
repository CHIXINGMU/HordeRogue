// 游戏模拟：玩家、怪物、武器、掉落、血潮、Boss。全部纯数据 + update(dt)。
import {
  CHARACTERS, WEAPONS, EVOLVED, PASSIVES, OFFERABLE, ENEMIES, weaponDef, xpNeed,
  TIDE_PERIOD, TIDE_LEN, TIDE_START, FRENZY_KILLS, FRENZY_TIME, BOSS_TIME, MAX_LEVEL, META_UPGRADES,
  DAWN_TIME, FINAL_TIME, REROLL_BASE, STALL_ITEMS, stallCost, DIFFICULTIES, MODIFIERS,
} from "./content.js";
import { rng, clamp, TAU, W, H, hex } from "./pixel.js";
import { nearProps, setWorldSeed } from "./world.js";
import { regionAt } from "./regions.js";

const PICK = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];

// 洗牌抽取 n 个不重复的变体：用同一 rng 流，同 seed 得到同一组。
function rollMods(r, n) {
  const pool = MODIFIERS.slice();
  const out = [];
  while (out.length < n && pool.length) {
    out.push(pool.splice(Math.floor(r() * pool.length) % pool.length, 1)[0]);
  }
  return out;
}

export class Game {
  constructor() {
    this.r = rng(1);
    this.time = 0;
    this.state = "title"; // title | play | levelup | dead | won | paused
    this.enemies = [];
    this.bullets = [];
    this.ebullets = [];
    this.gems = [];
    this.drops = [];
    this.parts = [];
    this.nums = [];
    this.rings = [];
    this.hazards = [];
    this.fxEvents = [];
    this.pending = 0;     // 待选升级次数
    this.offers = [];
    this.log = [];
    this.reset("watch", {});
  }

  // ------------------------------------------------------------ 开局
  reset(charId, meta) {
    const ch = CHARACTERS.find((c) => c.id === charId) || CHARACTERS[0];
    this.char = ch;
    this.charId = ch.id;
    this.meta = meta || {};
    // 本局是不是每日挑战（决定结算时是否写每日成绩）
    this.daily = !!this.meta.daily;
    // 画面/声音设置随局带进来，渲染层直接读取（震屏、闪屏、伤害数字）
    this.settings = this.meta.settings || {};
    // 局外难度档：档位只影响数值倍率，不改规则
    const dIdx = clamp(Math.round(Number(this.meta.difficulty) || 0), 0, DIFFICULTIES.length - 1);
    this.difficulty = dIdx;
    this.diff = DIFFICULTIES[dIdx];
    // 种子：显式传 meta.seed 就复现同一局，否则随机开一局
    const raw = this.meta.seed;
    const useSeed = raw !== undefined && raw !== null && Number.isFinite(Number(raw));
    this.seed = useSeed ? (Number(raw) >>> 0) : ((Math.random() * 1e9) | 0) >>> 0;
    this.r = rng(this.seed);
    this.time = 0;
    this.state = "play";
    this.enemies.length = 0;
    this.bullets.length = 0;
    this.ebullets.length = 0;
    this.gems.length = 0;
    this.drops.length = 0;
    this.parts.length = 0;
    this.nums.length = 0;
    this.rings.length = 0;
    this.hazards.length = 0;
    this.fxEvents.length = 0;
    this.pending = 0;
    this.offers = [];
    this.kills = 0;
    this.gold = 0;
    this.dmgDealt = 0;
    this.level = 1;
    this.xp = 0;
    this.overflowXp = 0;
    this.boon = 0;
    this._thornT = 0;
    this.shake = 0;
    this.tideKills = 0;
    this.frenzy = 0;
    this.tideIdx = -1;
    this.eliteIdx = 0;
    this.spawnT = 0.6;
    this.bossSpawned = false;
    this.bossDead = false;
    this.won = false;
    this.dead = false;
    // 结局归因：dead | won | dawn。onEnd 会把它带给 UI。
    this.endKind = null;
    // 天亮 / 最后喘息 / 升级经济
    this.dawn = false;
    this.lastBreath = true;
    this.guards = 0;          // 夜摊「守夜符」：抵消致命伤的次数
    this.rerolls = REROLL_BASE;
    this.bossTotems = [];
    // 结算归因：武器伤害账本 + 受击来源 + 区域停留
    this.dmgByWeapon = {};
    this.lastHitBy = "未知";
    this.hitLog = [];
    this.regionTime = {};
    this._src = null;
    this._hazardSrc = null;
    this._hurtT = 0;
    // 夜之变体：开局抽 2 个，改规则。seed 固定时变体也固定（每日挑战因此可复现）。
    // meta.mods 传数组即强制（空数组 = 本局无变体，测试与对照用；全是无效 id 则回退随机）。
    let forced = null;
    if (this.meta && Array.isArray(this.meta.mods)) {
      forced = this.meta.mods.map((id) => MODIFIERS.find((m) => m.id === id)).filter(Boolean);
      if (this.meta.mods.length > 0 && forced.length === 0) forced = null;
    }
    this.mods = forced || rollMods(this.r, 2);
    this.applyMods();
    this.flashT = 0;
    this.banner = null;
    this.input = { x: 0, y: 0, dash: false };
    this.cam = { x: 0, y: 0 };
    // 每局换世界种子：同样的 seed 会长出同样的墓碑/祭坛组合（战斗与地图用两条独立的流）
    this.worldSeed = (this.seed ^ 0x9e3779b9) >>> 0;
    setWorldSeed(this.worldSeed);
    this.broken = new Set();
    this.altar = null;
    this.region = null;
    this._regBannerT = 0;
    this._propCheck = 0;
    // 区域专属事件：沼地毒雾 / 灰烬焚风
    this.zones = [];
    this._miasmaT = 4;
    this._emberT = 26;
    this.miasmaT = 0;

    const s = {
      hp: ch.hp, speed: ch.speed, dmgMul: ch.dmg, pickup: ch.pickup, crit: ch.crit,
      critMul: 1.8, atkSpeed: 1, area: 1, regen: 0, xpMul: 1, armor: 0, knock: 1, lifesteal: 0,
    };
    // 局外成长
    for (const up of META_UPGRADES) {
      const n = (this.meta.upgrades || {})[up.id] || 0;
      for (let i = 0; i < n; i++) up.apply(s);
    }
    this.base = s;
    this.st = { ...s };

    this.p = {
      x: 0, y: 0, vx: 0, vy: 0, r: 9, flip: false, anim: 0, moving: 0,
      hp: s.hp, maxHp: s.hp, iframe: 0, dashCd: 0, dashT: 0, dashDx: 1, dashDy: 0,
      hurtT: 0, level: 1, xp: 0,
      weapons: [{ id: ch.weapon, lvl: 1, t: 0.3 }],
      passives: {},
      step: 0,
    };
    this.cam.x = 0;
    this.cam.y = 0;
    this.recompute();
    // 开局先把两个变体报给玩家：这局规则和上一局不一样
    const modNames = (this.mods || []).map((m) => m.name).join(" · ");
    this.banner = modNames
      ? { text: modNames, sub: "夜之变体 · 活过八分钟", t: 3.4, kind: "start" }
      : { text: "血潮将至", sub: "活过八分钟", t: 3.2, kind: "start" };
  }

  // ------------------------------------------------------------ 派生属性
  recompute() {
    const s = { ...this.base };
    const P = this.p.passives;
    const areaBonus = (P.area || 0) * 0.09 + (this.char.perk === "area" ? 0.15 : 0);
    s.dmgMul *= 1 + (P.power || 0) * 0.12;
    s.atkSpeed *= 1 + (P.haste || 0) * 0.08;
    s.area *= 1 + areaBonus;
    s.maxHp = s.hp + (P.armor || 0) * 16;
    s.armor += (P.armor || 0) * 1;
    s.speed *= 1 + (P.swift || 0) * 0.06;
    s.pickup *= 1 + (P.magnet || 0) * 0.22;
    s.crit += (P.crit || 0) * 0.05;
    s.critMul += (P.crit || 0) * 0.12;
    s.regen += (P.regen || 0) * 0.5;
    s.xpMul *= 1 + (P.greed || 0) * 0.08;
    if (this.char.perk === "area") s.area *= 1.0;
    // 满级之后的溢出经验：每 250 点换一层「夜之馈赠」，直接抬伤害与攻速
    const boon = this.boon || 0;
    if (boon > 0) {
      s.dmgMul *= 1 + boon * 0.05;
      s.atkSpeed *= 1 + Math.min(0.35, boon * 0.025);
    }
    // 天亮：撑过 8 分钟不该只是"再熬 55 秒"。黎明给玩家一次明确的反打窗口，
    // 夜王同时狂暴——最后这段是整局唯一"双方都在变强"的时刻。
    if (this.dawn) {
      s.dmgMul *= 1.5;
      s.atkSpeed *= 1.25;
      s.speed *= 1.08;
      s.regen += 1.2;
    }
    // 进化武器附带的被动（例如 断月刃 自带撕裂）不重复乘算
    s.knock *= this.char.perk === "tough" ? 1.25 : 1;
    // 变体：贪食的治疗惩罚、孤星的伤害加成（都在乘算链的最后一次性结算）
    if (this.modMul) {
      s.dmgMul *= this.modMul.dmg;
      s.regen *= this.modMul.heal;
    }
    this.st = s;
    const ratio = this.p.hp / this.p.maxHp;
    this.p.maxHp = Math.round(s.maxHp);
    this.p.hp = Math.min(this.p.maxHp, Math.round(ratio * this.p.maxHp));
  }

  get stats() { return this.st; }
  get maxHp() { return this.p.maxHp; }

  // ---------------------------------------------------------- 场景道具
  // 墓石/火盆：走过去就碎，掉东西；火盆碎了这片就黑了（拿光换钱）。
  // 祭坛：踩到弹出二选一，是每局不同的"事件点"。
  updateProps(dt) {
    this._propCheck -= dt;
    if (this._propCheck > 0) return;
    this._propCheck = 0.1;
    const p = this.p;
    const { props } = nearProps(p, 48);
    for (const pr of props) {
      if (this.broken.has(pr.key)) continue;
      const dx = pr.x - p.x, dy = pr.y - p.y;
      if (dx * dx + dy * dy > 20 * 20) continue;
      if (pr.kind === "altar") { this.openAltar(pr); return; }
      if (pr.kind === "confess") { this.openConfess(pr); return; }
      if (pr.kind === "grave" || pr.kind === "brazier") this.breakProp(pr);
    }
  }

  // ---------------------------------------------------------- 区域专属事件
  // 沼地：毒雾（玩家掉血、敌人变慢）；灰烬：焚风（先示警再烧地）。
  updateZones(dt) {
    const p = this.p;
    const rid = this.region ? this.region.id : "graveyard";

    if (rid === "swamp") {
      this._miasmaT -= dt;
      if (this._miasmaT <= 0) {
        this._miasmaT = 6 + this.r() * 4;
        const live = this.zones.filter((z) => z.kind === "miasma").length;
        if (live < 3) {
          const a = this.r() * TAU, d = 90 + this.r() * 130;
          this.zones.push({
            kind: "miasma", x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d,
            r: 54 + this.r() * 20, t: 0, warn: 1.2, life: 15,
            vx: (this.r() - 0.5) * 16, vy: (this.r() - 0.5) * 11, tick: 0,
          });
        }
      }
    }

    if (rid === "ashen") {
      this._emberT -= dt;
      if (this._emberT <= 0) {
        this._emberT = 34 + this.r() * 14;
        this.banner = { text: "焚风", sub: "脚下的地开始发红", kind: "tide", accent: "#ff9a5a" };
        this.sfx("tide");
        for (let i = 0; i < 7; i++) {
          const a = this.r() * TAU, d = 36 + this.r() * 156;
          this.zones.push({
            kind: "ember", x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d,
            r: 32 + this.r() * 16, t: 0, warn: 1.4, life: 2.1, tick: 0,
          });
        }
      }
    }

    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.t += dt;
      if (z.vx) { z.x += z.vx * dt; z.y += z.vy * dt; }
      if (z.t > z.warn + z.life) { this.zones.splice(i, 1); continue; }
      if (z.t < z.warn) continue;
      z.tick -= dt;
      const dx = p.x - z.x, dy = p.y - z.y;
      const inside = dx * dx + dy * dy < z.r * z.r;
      if (z.kind === "miasma") {
        if (inside) {
          this.miasmaT = 0.25;
          p.hp -= 1.8 * dt;
          this.lastHitBy = "毒雾";
          if (this.r() < dt * 4) {
            this.parts.push({
              x: p.x + (this.r() - 0.5) * 14, y: p.y + (this.r() - 0.5) * 10,
              vx: 0, vy: -10 - this.r() * 16, life: 0.8, max: 0.8, c: 0xff6fae7a, s: 1,
            });
          }
          if (p.hp <= 0) { this.tryDeath(); return; }
        }
      } else if (z.kind === "ember" && z.tick <= 0 && inside) {
        z.tick = 1.1;
        this.hurtPlayer(8 + this.time * 0.015, "焚风");
        this.spark(p.x, p.y, 0xffff9a45, 9);
      }
    }
    this.miasmaT = Math.max(0, this.miasmaT - dt);
  }

  // 忏悔室（教堂废墟专属）：满足条件的武器直接进化，否则给一把武器升级 + 回血。
  // 不弹面板，走过去就发生——和祭坛的"停下来做决定"形成对比。
  openConfess(pr) {
    this.broken.add(pr.key);
    const p = this.p;
    let evolved = null;
    for (const w of p.weapons) {
      const def = weaponDef(w.id);
      if (!def || w.lvl < 5) continue;
      const ev = def.evo;
      if (!ev) continue;
      if ((p.passives[ev.passive] || 0) < 1) continue;
      evolved = { from: w.id, id: ev.to, name: (EVOLVED[ev.to] || {}).name || ev.to };
      break;
    }
    this.fx("smite", pr.x, pr.y - 6, {});
    this.fx("collect", pr.x, pr.y - 4, {});
    this.sfx("evolve");
    this.shake = Math.max(this.shake, 3);
    if (evolved) {
      const w = p.weapons.find((x) => x.id === evolved.from);
      if (w) { w.id = evolved.id; w.lvl = 1; w.t = 0.2; }
      this.recompute();
      this.banner = { text: "忏悔室", sub: `你的武器回应了你 · ${evolved.name}`, kind: "tide", accent: "#f0d9a0" };
      this.fx("magic-circle", p.x, p.y + 4, {});
      this.sfx("levelup");
    } else {
      let low = null;
      for (const w of p.weapons) {
        if (w.lvl >= 5) continue;
        if (!low || w.lvl < low.lvl) low = w;
      }
      if (low) { low.lvl += 1; low.t = 0.1; }
      const heal = Math.round(p.maxHp * 0.28 * this.healMul());
      p.hp = Math.min(p.maxHp, p.hp + heal);
      this.recompute();
      const nm = low ? (weaponDef(low.id) || {}).name || "武器" : "生命";
      this.banner = { text: "忏悔室", sub: low ? `${nm} 加强 · 回复 ${heal}` : `回复 ${heal} 生命`, kind: "tide", accent: "#f0d9a0" };
    }
    this.spark(pr.x, pr.y - 8, 0xfff0d9a0, 14);
  }

  // 调试用：立刻在玩家周围铺一片事件区域（?zone=miasma|ember）
  debugZone(kind) {
    const p = this.p;
    if (kind === "miasma") {
      this.zones.push({
        kind: "miasma", x: p.x + 26, y: p.y - 8, r: 66,
        t: 2, warn: 1.2, life: 20, vx: 6, vy: -3, tick: 0,
      });
    } else {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        this.zones.push({
          kind: "ember", x: p.x + Math.cos(a) * 58, y: p.y + Math.sin(a) * 44,
          r: 34, t: 1.6, warn: 1.4, life: 3, tick: 0,
        });
      }
    }
  }

  dropGems(x, y, n, v) {
    for (let i = 0; i < n; i++) {
      const a = this.r() * TAU, s = 22 + this.r() * 46;
      this.gems.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 26,
        xp: v, mul: 1, t: 0, kind: v >= 3 ? 3 : v >= 2 ? 2 : 1, life: 0,
      });
    }
  }

  breakProp(pr) {
    this.broken.add(pr.key);
    this.dropGems(pr.x, pr.y, pr.kind === "grave" ? 3 : 4, 2 + this.r() * 2);
    if (this.r() < 0.12) this.drops.push({ x: pr.x, y: pr.y, kind: "heart", v: 14, t: 0 });
    if (pr.kind === "grave") {
      this.spark(pr.x, pr.y - 6, 0xff6a6f7f, 10);
      this.fx("poof", pr.x, pr.y - 4, {});
      this.sfx("kill");
      this.shake = Math.max(this.shake, 1.4);
      this.rings.push({ x: pr.x, y: pr.y, r: 2, max: 26, life: 0.3, w: 2, c: 0xff8a8f9f });
    } else {
      // 火盆炸开：烧一圈，然后熄灭
      this.spark(pr.x, pr.y - 10, 0xffff9a45, 18);
      this.fx("hit-spark", pr.x, pr.y - 6, {});
      this.sfx("boom");
      this.shake = Math.max(this.shake, 3);
      for (const e of this.enemies) {
        const dx = e.x - pr.x, dy = e.y - pr.y;
        if (dx * dx + dy * dy < 68 * 68) this.hitEnemy(e, 14 + this.time * 0.04, { knock: 40 });
      }
      this.rings.push({ x: pr.x, y: pr.y, r: 4, max: 78, life: 0.42, w: 3, c: 0xffff9a45 });
    }
  }

  openAltar(pr, forceId) {
    this.broken.add(pr.key);
    const pool = ["blood", "temper", "trial"];
    const idx = forceId && pool.includes(forceId)
      ? pool.indexOf(forceId)
      : Math.abs(Math.round(pr.x * 0.37 + pr.y * 0.11) + (this.worldSeed % 97)) % pool.length;
    // 身上有金币时，祭坛有小概率是个夜摊——金币在局内只在这里花得掉。
    if (forceId === "stall" || (!forceId && this.gold >= 8 && this.r() < Math.min(0.55, this.gold / 70))) {
      this.openStall(pr);
      return;
    }
    this.altar = { id: pool[idx], x: pr.x, y: pr.y };
    this.state = "altar";
    this.fx("magic-circle", pr.x, pr.y, {});
    this.sfx("evolve");
    this.rings.push({ x: pr.x, y: pr.y, r: 6, max: 60, life: 0.6, w: 2, c: 0xffb07ce8 });
  }

  /** 夜摊：三件随机货，用金币买；买过的划掉，离开即关。 */
  openStall(pr) {
    const r = this.r;
    const pool = STALL_ITEMS.slice();
    const items = [];
    while (items.length < 3 && pool.length) {
      const i = (r() * pool.length) | 0;
      const it = pool.splice(i, 1)[0];
      items.push({ id: it.id, name: it.name, desc: it.desc, cost: stallCost(it, this.time), sold: false });
    }
    this.altar = { id: "stall", x: pr.x, y: pr.y, items };
    this.state = "altar";
    this.fx("magic-circle", pr.x, pr.y, {});
    this.sfx("evolve");
    this.banner = { text: "夜摊", sub: "用金币换点东西", kind: "boon" };
    this.rings.push({ x: pr.x, y: pr.y, r: 6, max: 54, life: 0.5, w: 2, c: 0xffe6c37c });
  }

  /** 买夜摊第 i 件：钱够且没卖过才算数。返回是否成交。 */
  buyStall(i) {
    const a = this.altar;
    if (!a || a.id !== "stall") return false;
    const it = a.items[i];
    if (!it || it.sold || this.gold < it.cost) return false;
    const p = this.p;
    this.gold -= it.cost;
    it.sold = true;
    if (it.id === "heal") {
      const heal = Math.round(p.maxHp * 0.35 * this.healMul());
      p.hp = Math.min(p.maxHp, p.hp + heal);
      this.nums.push({ x: p.x, y: p.y - 18, v: "+" + heal, c: 0xff7ee08a, life: 1.1, max: 1.1, big: false });
    } else if (it.id === "reroll") {
      this.rerolls += 1;
    } else if (it.id === "weapon") {
      const cands = p.weapons.filter((w) => w.lvl < 5);
      const w = cands.length ? cands[(this.r() * cands.length) | 0] : p.weapons[0];
      if (w && w.lvl < 5) { w.lvl += 1; w.t = 0.2; }
      this.recompute();
    } else if (it.id === "passive") {
      const pool = OFFERABLE.filter((id) => (p.passives[id] || 0) < PASSIVES[id].max);
      if (pool.length) {
        const id = pool[(this.r() * pool.length) | 0];
        p.passives[id] = (p.passives[id] || 0) + 1;
        this.recompute();
      }
    } else if (it.id === "guard") {
      this.guards = (this.guards || 0) + 1;
    }
    this.sfx("upgrade");
    this.fx("magic-circle", a.x, a.y, {});
    return true;
  }

  closeStall() {
    if (!this.altar || this.altar.id !== "stall") return;
    this.altar = null;
    this.state = "play";
  }

  /** 祭坛结算：accept=true 付代价拿收益，false 拿一点安慰奖就走。 */
  resolveAltar(accept) {
    const a = this.altar;
    if (!a) return;
    if (a.id === "stall") { this.closeStall(); return; }
    const p = this.p;
    if (!accept) {
      this.dropGems(a.x, a.y, 4, 3);
      this.altar = null;
      this.state = "play";
      return;
    }
    if (a.id === "blood") {
      // 血誓：付 30% 最大生命换伤害
      const pay = Math.round(p.maxHp * 0.3);
      if (p.hp <= pay + 1) { this.state = "play"; this.altar = null; return; }
      p.hp -= pay;
      this.st.dmgMul *= 1.15;
      this.banner = { text: "血誓", sub: "伤害 +15%", kind: "boon" };
      this.fx("crit-hit", a.x, a.y - 8, {});
      this.sfx("evolve");
    } else if (a.id === "temper") {
      // 淬火：投入当前进度的一半经验，换一次武器升级
      const spent = Math.floor(this.xp * 0.5);
      this.xp -= spent;
      const cands = p.weapons.filter((w) => w.lvl < 5);
      const w = cands.length ? cands[(this.r() * cands.length) | 0] : p.weapons[0];
      if (w && w.lvl < 5) { w.lvl += 1; w.t = 0.2; }
      this.recompute();
      this.banner = { text: "淬火", sub: this.upgradeName({ kind: "weapon", id: w.id, lvl: w.lvl }), kind: "boon" };
      this.fx("magic-circle", a.x, a.y, {});
      this.sfx("evolve");
    } else {
      // 试炼：不付代价，但会招来一群东西
      this.banner = { text: "试炼", sub: "它醒了", kind: "tide" };
      for (let i = 0; i < 5; i++) this.spawnOne(false, i === 0, i === 0 ? "ward" : null);
      this.fx("dark-explosion", a.x, a.y, {});
      this.sfx("boss");
      this.shake = 8;
    }
    this.altar = null;
    this.state = "play";
  }

  // ------------------------------------------------------------ 主循环
  update(dt) {
    if (this.state !== "play") {
      // 选卡时世界冻结，但特效/粒子继续跑，避免画面完全静止
      this.stepFx(dt);
      return;
    }
    dt = Math.min(dt, 0.05);
    this.time += dt;
    const p = this.p;
    // 防御性夹紧：回血/换段/黎明重算都各自 clamp 过，但任何遗漏都不该让 HUD 显示 149/145
    if (p.hp > p.maxHp) p.hp = p.maxHp;

    // —— 移动
    let ix = this.input.x, iy = this.input.y;
    const mag = Math.hypot(ix, iy);
    if (mag > 1) { ix /= mag; iy /= mag; }
    const spd = this.st.speed * (this.frenzy > 0 ? 1.1 : 1);
    if (this.input.dash && p.dashCd <= 0 && (Math.abs(ix) + Math.abs(iy) > 0.01 || mag > 0.01)) {
      p.dashCd = (this.char.perk === "dash" ? 0.9 : 1.15) * (this.modFlag ? this.modFlag.dashCd : 1);
      p.dashT = 0.16;
      const l = Math.hypot(ix, iy) || 1;
      p.dashDx = ix / l; p.dashDy = iy / l;
      this.fx("hit-spark", p.x + p.dashDx * 8, p.y, {});
      this.sfx("dash");
    }
    this.input.dash = false;
    if (p.dashT > 0) {
      p.dashT -= dt;
      p.x += p.dashDx * spd * 3.4 * dt;
      p.y += p.dashDy * spd * 3.4 * dt;
      p.iframe = Math.max(p.iframe, 0.1);
      this.parts.push({ x: p.x, y: p.y + 6, vx: 0, vy: 0, life: 0.3, max: 0.3, c: this.char.accent, s: 2 });
    } else {
      p.x += ix * spd * dt;
      p.y += iy * spd * dt;
    }
    p.dashCd = Math.max(0, p.dashCd - dt);
    this.updateProps(dt);
    this.updateZones(dt);
    p.moving = Math.hypot(ix, iy);
    if (p.moving > 0.05) {
      p.anim += dt * 7.5;
      p.step = Math.floor(p.anim) % 2 === 0 ? 1 : 2;
      if (Math.abs(ix) > 0.25) p.flip = ix < 0;
    } else {
      p.step = 0;
    }
    p.iframe = Math.max(0, p.iframe - dt);
    p.hurtT = Math.max(0, p.hurtT - dt);
    if (this.st.regen > 0 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + this.st.regen * dt);

    // —— 相机
    this.cam.x += (p.x - this.cam.x) * Math.min(1, dt * 7);
    this.cam.y += (p.y - this.cam.y) * Math.min(1, dt * 7);

    // —— 血潮（饥荒变体下整局不会来）
    const tide = this.modFlag && this.modFlag.noTide ? false : this.tideActive();
    const phase = Math.floor(this.time / TIDE_PERIOD);
    if (phase !== this.tideIdx) {
      this.tideIdx = phase;
      this.tideKills = 0;
    }
    if (this.time > TIDE_START && tide && !this.banner && this.frenzy <= 0) {
      this.banner = { text: "血潮", sub: "它们全来了", t: 2.0, kind: "tide" };
      this.sfx("tide");
    }
    if (this.frenzy > 0) {
      this.frenzy = Math.max(0, this.frenzy - dt);
      if (this.frenzy === 0) this.banner = { text: "狂怒结束", sub: "", t: 1.2, kind: "calm" };
    }
    if (this.banner) { this.banner.t -= dt; if (this.banner.t <= 0) this.banner = null; }

    // —— 区域：进入新区域时给提示，敌人构成 / 掉落倍率 / 刷怪节奏都跟着变
    const reg = regionAt(p.x, p.y);
    if (reg !== this.region) {
      if (!this.region) {
        this.region = reg;
        this._regCand = reg;
        this._regT = 0;
      } else if (reg === this._regCand) {
        // 在边界上来回蹭不该反复弹横幅：要在新区域里待够 1.2 秒才算"进入"
        this._regT += dt;
        if (this._regT > 1.2) {
          this.region = reg;
          this._regT = 0;
          const perk = reg.xpMul > 1.001 ? `经验 ×${reg.xpMul.toFixed(2)}` : reg.spawnMul > 1.001 ? "怪更多" : "较为平静";
        this.banner = { text: reg.name, sub: `${reg.sub}　${perk}`, kind: "region", accent: reg.accent };
          this.sfx("tide");
        }
      } else {
        this._regCand = reg;
        this._regT = 0;
      }
    } else {
      this._regT = 0;
      this._regCand = reg;
    }
    if (this.region) this.regionTime[this.region.name] = (this.regionTime[this.region.name] || 0) + dt;

    // —— 刷怪
    this.spawnT -= dt;
    if (this.spawnT <= 0 && !this.bossDead) {
      const iv = clamp(1.05 - this.time * 0.0017, 0.3, 1.05) * (tide ? 0.42 : 1) / (this.region ? this.region.spawnMul : 1);
      this.spawnT = iv;
      const base = 1 + Math.floor(this.time / 55) + (tide ? 2 : 0);
      const n = Math.max(1, Math.round(base * (this.modMul ? this.modMul.spawnN : 1)));
      const cap = this.bossSpawned ? 100 : 130;
      for (let i = 0; i < n && this.enemies.length < cap; i++) this.spawnOne(tide);
    }
    // 精英：每次血潮开始时刷一只（静夜变体下不刷）
    if (this.time > 75 && tide && this.eliteIdx < phase && !(this.modFlag && this.modFlag.noElite)) {
      this.eliteIdx = phase;
      this.spawnOne(tide, true);
    }
    // Boss
    if (!this.bossSpawned && this.time >= BOSS_TIME) {
      this.bossSpawned = true;
      this.spawnBoss();
    }
    // 天亮：480s 进入终局阶段（黎明增益 + 夜王狂暴），540s 强制收束。
    // 没有这段，打不动夜王的局会永远停在 state="play"，玩家只能自己退。
    if (!this.dawn && this.time >= DAWN_TIME) this.startDawn();
    if (this.time >= FINAL_TIME) { this.finishRun("dawn"); return; }

    // —— 敌人
    const grid = this.buildGrid();
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      this.updateEnemy(e, dt, grid);
      if (e.hp <= 0) { this.kill(e); this.enemies.splice(i, 1); }
    }

    // —— 武器
    const atk = this.frenzy > 0 ? this.st.atkSpeed * 1.5 : this.st.atkSpeed;
    for (const w of p.weapons) {
      w.t -= dt * atk;
      if (w.t <= 0) {
        const def = weaponDef(w.id);
        const lv = def.levels[Math.min(w.lvl - 1, def.levels.length - 1)];
        const cd = this.fire(w, def, lv);
        w.t = cd;
      }
    }
    for (const w of p.weapons) if (w.slashT > 0) w.slashT -= dt;

    // —— 地面危险物（铁蒺藜 / 荆棘王座）
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.t += dt;
      h.tick -= dt;
      if (h.tick <= 0 && h.t < h.life) {
        h.tick = 0.4;
        for (const e of this.enemies) {
          if ((e.x - h.x) ** 2 + (e.y - h.y) ** 2 < (h.r + e.r) ** 2) {
            this.hitEnemy(e, h.dmg, { slow: h.slow, src: h.src });
            if (h.bleed) { e.bleed = 2.4; e.bleedD = Math.max(e.bleedD || 0, h.bleed); }
          }
        }
      }
      if (h.t >= h.life) {
        for (let k = 0; k < 4; k++) {
          this.spark(h.x + (this.r() - 0.5) * h.r * 1.6, h.y + (this.r() - 0.5) * h.r, 0xff6fa85a, 1);
        }
        this.hazards.splice(i, 1);
      }
    }
    if (this._thornT > 0) this._thornT -= dt;

    // —— 子弹
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.trail = (b.trail + dt) % 0.05;
      let dead = b.life <= 0;
      if (!dead) {
        for (const e of this.enemies) {
          if (b.hits.has(e)) continue;
          const rr = e.r + b.r;
          if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 < rr * rr) {
            b.hits.add(e);
            this.hitEnemy(e, b.dmg, { slow: b.slow, crit: b.crit, src: b.src });
            b.pierce--;
            if (b.pierce <= 0) { dead = true; break; }
          }
        }
      }
      if (dead) {
        if (b.vial) this.burstVial(b);
        this.spark(b.x, b.y, b.color, 4);
        this.bullets.splice(i, 1);
      }
    }
    // —— 敌弹
    for (let i = this.ebullets.length - 1; i >= 0; i--) {
      const b = this.ebullets[i];
      b.life -= dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.life <= 0) { this.ebullets.splice(i, 1); continue; }
      if ((p.x - b.x) ** 2 + (p.y - b.y) ** 2 < (9 + b.r) ** 2) {
        this.hurtPlayer(b.dmg, b.src || "暗影");
        this.ebullets.splice(i, 1);
      }
    }
    // —— 宝石 / 掉落
    for (let i = this.gems.length - 1; i >= 0; i--) {
      const g = this.gems[i];
      g.t += dt;
      const dx = p.x - g.x, dy = p.y - g.y;
      const d = Math.hypot(dx, dy);
      const pickR = this.st.pickup;
      if (d < pickR) {
        const pull = 260 + (1 - d / pickR) * 420;
        g.x += (dx / (d || 1)) * pull * dt;
        g.y += (dy / (d || 1)) * pull * dt;
      }
      if (d < 10) {
        const v = Math.max(1, Math.round(g.xp * this.st.xpMul * g.mul));
        if (this.level >= MAX_LEVEL) {
          // 满级后经验不再浪费：每 250 点换一层夜之馈赠
          this.overflowXp = (this.overflowXp || 0) + v;
          const b = Math.floor(this.overflowXp / 250);
          if (b > this.boon) {
            this.boon = b;
            this.recompute();
            this.banner = {
              text: "夜之馈赠",
              sub: `伤害 +${Math.round(b * 5)}% · 攻速 +${Math.round(Math.min(35, b * 2.5))}%`,
              t: 2.4, kind: "boon",
            };
            this.sfx("upgrade");
            this.fx("magic-circle", this.p.x, this.p.y, { light: 1.0 });
          }
        } else this.xp += v;
        // 宝石每帧都在吸，collect 特效太密会在地上铺满白色碎光：每 6 颗出一次
        this._gemFx = (this._gemFx || 0) + 1;
        if (this._gemFx % 6 === 1) this.fx("collect", g.x, g.y, {});
        this.sfx("gem");
        this.gems.splice(i, 1);
        this.checkLevel();
      } else if (g.t > 42) {
        g.xp = Math.max(1, g.xp);
      }
    }
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.t += dt;
      const dist = Math.hypot(p.x - d.x, p.y - d.y);
      if (dist < 20) {
        if (d.kind === "heart") {
          p.hp = Math.min(p.maxHp, p.hp + d.v * this.healMul());
          this.nums.push({ x: d.x, y: d.y, v: `+${d.v}`, life: 0.9, max: 0.9, c: 0xff7ccf6f });
        } else if (d.kind === "chest") {
          this.openChest(d);
        }
        this.sfx("pickup");
        this.drops.splice(i, 1);
      }
    }
    this.stepFx(dt);
    this.shake = Math.max(0, this.shake - dt * 26);
    this.flashT = Math.max(0, this.flashT - dt);
  }

  stepFx(dt) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const q = this.parts[i];
      q.life -= dt;
      q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.grav) q.vy += q.grav * dt;
      q.vx *= 1 - dt * 2.4; q.vy *= 1 - dt * 2.4;
      if (q.life <= 0) this.parts.splice(i, 1);
    }
    for (let i = this.nums.length - 1; i >= 0; i--) {
      const n = this.nums[i];
      n.life -= dt; n.y -= dt * 26;
      if (n.life <= 0) this.nums.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt; r.r += r.spd * dt;
      if (r.life <= 0) this.rings.splice(i, 1);
    }
  }

  tideActive() {
    const ph = this.time % TIDE_PERIOD;
    return this.time > TIDE_START && ph >= TIDE_PERIOD - TIDE_LEN;
  }

  // ------------------------------------------------------------ 刷怪
  // 把本局抽到的变体聚合成一张乘法表 + 一张开关表，update 里只读这两张表。
  applyMods() {
    const mul = {
      enemyHp: 1, enemyDmg: 1, enemySpd: 1, xp: 1, gold: 1,
      heal: 1, dmg: 1, spawnN: 1, vision: 1, bossHp: 1,
    };
    const flag = { noElite: false, noTide: false, maxWeapons: 4, gems: 0, dashCd: 1 };
    for (const m of this.mods || []) {
      if (m.mul) for (const k in m.mul) mul[k] = (mul[k] === undefined ? 1 : mul[k]) * m.mul[k];
      if (!m.flag) continue;
      if (m.flag.noElite) flag.noElite = true;
      if (m.flag.noTide) flag.noTide = true;
      if (m.flag.maxWeapons !== undefined) flag.maxWeapons = Math.min(flag.maxWeapons, m.flag.maxWeapons);
      if (m.flag.gems) flag.gems += m.flag.gems;
      if (m.flag.dashCd !== undefined) flag.dashCd *= m.flag.dashCd;
    }
    this.modMul = mul;
    this.modFlag = flag;
  }

  // 变体「贪食」：所有主动回血减半（保命机制除外，否则太狠）
  healMul() { return this.modMul ? this.modMul.heal : 1; }

  timeMul() {
    const d = this.diff || DIFFICULTIES[0];
    const mm = this.modMul || {};
    return {
      hp: (1 + this.time / 260) * d.hp * (mm.enemyHp || 1),
      dmg: (1 + this.time / 800) * d.dmg * (mm.enemyDmg || 1),
      spd: (1 + this.time / 1400) * d.spd * (mm.enemySpd || 1),
    };
  }

  spawnOne(tide, elite, forceAffix) {
    const t = this.time;
    const pool = [["wisp", 1]];
    if (t > 20) pool.push(["bat", 0.8]);
    if (t > 45) pool.push(["ghoul", 1.1]);
    if (t > 95) pool.push(["archer", 0.8]);
    if (t > 160) pool.push(["knight", 0.7]);
    if (t > 250) pool.push(["warden", 0.6], ["troll", 0.4]);
    if (t > 330) pool.push(["lich", 0.5]);
    // 区域修正：某些区域偏爱某些敌人（沼地多幽魂/蝙蝠，教堂多骑士/巫妖）
    const bias = this.region ? this.region.enemies : null;
    if (bias) for (const e of pool) { const b = bias[e[0]]; if (b) e[1] *= b; }
    let total = 0;
    for (const [, w] of pool) total += w;
    let roll = this.r() * total, id = pool[0][0];
    for (const [k, w] of pool) { roll -= w; if (roll <= 0) { id = k; break; } }
    if (elite && this.modFlag && this.modFlag.noElite && !forceAffix) elite = false;
    if (elite) id = t > 250 ? "troll" : t > 160 ? "knight" : "ghoul";
    const def = ENEMIES[id];
    const m = this.timeMul();
    // 出生点贴着屏幕外沿：竖屏半高 360 > 原来的圆形半径 210~280，
    // 圆形刷怪会让敌人在上下方向"凭空出现在画面里"。改成按屏幕矩形的边界取点。
    const a = this.r() * TAU;
    const ca = Math.cos(a), sa = Math.sin(a);
    const margin = 18 + this.r() * 26;
    const tx = (W / 2 + margin) / Math.max(1e-4, Math.abs(ca));
    const ty = (H / 2 + margin) / Math.max(1e-4, Math.abs(sa));
    const dist = Math.min(tx, ty);
    const e = {
      def, id, x: this.cam.x + ca * dist, y: this.cam.y + sa * dist,
      hp: def.hp * m.hp, maxHp: def.hp * m.hp, dmg: def.dmg * m.dmg,
      speed: def.speed * m.spd, r: def.r, xp: Math.round(def.xp * (this.region ? this.region.xpMul : 1)), gold: def.gold,
      ai: def.ai, t: this.r() * 2, flash: 0, slow: 0, burn: 0, burnD: 0,
      kx: 0, ky: 0, elite: !!elite, boss: false, hitCd: 0, phase: 0, anim: this.r() * 10,
      sprite: def.sprite, scale: elite ? 1.35 : 1, tide: !!tide,
    };
    if (elite) {
      e.hp *= 6.5; e.maxHp = e.hp; e.dmg *= 1.45; e.xp = Math.round(def.xp * 7); e.gold *= 6;
      e.speed *= 0.86;
      // 精英词缀：让每次血潮刷出的精英不只是"血更厚"，而要有不同的应对方式
      const roll2 = this.r();
      e.affix = forceAffix || (roll2 < 0.34 ? "swift" : roll2 < 0.67 ? "ward" : "burst");
      if (e.affix === "swift") e.speed *= 1.55;
      if (e.affix === "ward") { e.shield = e.hp * 0.4; e.maxShield = e.shield; }
    }
    if (tide) e.tide = true;
    this.enemies.push(e);
    if (this.enemies.length < 40 && Math.hypot(e.x - this.cam.x, e.y - this.cam.y) < 230) {
      this.fx("poof", e.x, e.y + e.r, { light: 0.5 });
    }
  }

  spawnBoss() {
    const def = ENEMIES.boss;
    const d = this.diff || DIFFICULTIES[0];
    const bossHp = def.hp * d.hp * (this.modMul ? this.modMul.bossHp : 1);
    const a = -Math.PI / 2 + (this.r() - 0.5) * 0.9;   // 从上方入场，竖屏里必定可见
    const e = {
      def, id: "boss", x: this.p.x + Math.cos(a) * 235, y: this.p.y + Math.sin(a) * 235,
      hp: bossHp, maxHp: bossHp, dmg: def.dmg * d.dmg, speed: def.speed * d.spd,
      r: def.r,
      xp: def.xp, gold: def.gold, ai: "boss", t: 0, flash: 0, slow: 0, burn: 0, burnD: 0,
      kx: 0, ky: 0, elite: true, boss: true, hitCd: 0, phase: 0, anim: 0,
      sprite: "boss", scale: 1, shotT: 2.2, summonT: 4, dashT: 6, dashVx: 0, dashVy: 0,
      stage: 1, invuln: 1.2, vuln: 0,
    };
    this.enemies.push(e);
    this.banner = { text: "夜王", sub: "八分钟的债，来收", t: 3.4, kind: "boss" };
    this.sfx("boss");
    this.shake = 8;
    this.fx("boss-spawn", e.x, e.y, {});
  }

  // 夜王换段：66% / 33% 各一次。换段瞬间无敌 + 落地两根图腾，
  // 于是"打 Boss"变成"先决定拆哪根图腾"，而不是站桩磨血。
  bossStage(e, stage) {
    e.stage = stage;
    e.phase2 = stage >= 2;
    e.invuln = 1.8;
    e.shotT = 0.9;
    e.summonT = 3.2;
    e.dashT = Math.max(e.dashT, 1.2);
    const defs = {
      2: ["夜王 · Ⅱ · 裂相", "图腾亮起来了"],
      3: ["夜王 · Ⅲ · 终末", "把图腾拆干净"],
    };
    const [text, sub] = defs[stage] || ["夜王 · Ⅲ", ""];
    this.banner = { text, sub, t: 3.0, kind: "boss" };
    this.sfx("boss");
    this.shake = stage === 3 ? 14 : 10;
    this.flashT = 0.26;
    this.fx("dark-explosion", e.x, e.y, {});
    this.spark(e.x, e.y, 0xff6be2ff, 26);
    const n = stage === 2 ? 2 : 3;
    for (let i = 0; i < n; i++) this.spawnTotem(e, i, n, stage);
  }

  spawnTotem(boss, i, n, stage) {
    const a = -Math.PI / 2 + (i / n) * TAU + (this.r() - 0.5) * 0.3;
    const dist = 96 + this.r() * 40;
    const def = ENEMIES.totem;
    const hp = Math.round((220 + stage * 90 + this.time * 0.4) * (this.diff || DIFFICULTIES[0]).hp);
    const e = {
      def, id: "totem", x: boss.x + Math.cos(a) * dist, y: boss.y + Math.sin(a) * dist,
      hp, maxHp: hp, dmg: def.dmg * (this.diff || DIFFICULTIES[0]).dmg, speed: 0, r: def.r, xp: def.xp, gold: def.gold,
      ai: "totem", t: 0, flash: 0, slow: 0, burn: 0, burnD: 0,
      kx: 0, ky: 0, elite: false, boss: false, hitCd: 0, phase: 0, anim: this.r() * 10,
      sprite: def.sprite, scale: 1, totem: true, root: boss, shotT: 1.2 + this.r() * 0.8,
    };
    this.enemies.push(e);
    this.bossTotems.push(e);
    // 图腾登场用小型紫色法阵：dark-explosion 的包围盒太大，几根同时放会把 Boss 自己也糊住
    this.fx("magic-circle", e.x, e.y + 6, { light: 0.6 });
    this.spark(e.x, e.y, 0xffb07ce8, 12);
  }

  // 8 分钟到了：天将亮。玩家拿黎明增益，夜王开始狂暴，55 秒后天亮。
  startDawn() {
    this.dawn = true;
    this.recompute();
    this.banner = { text: "天将亮", sub: "撑到天亮 · 夜王开始拼命", t: 3.4, kind: "dawn" };
    this.sfx("boss");
    this.shake = 9;
    this.flashT = 0.3;
    this.fx("magic-circle", this.p.x, this.p.y + 4, { light: 1.4 });
    const boss = this.enemies.find((e) => e.boss);
    if (boss) {
      boss.rage = true;
      boss.dmg *= 1.25;
      boss.speed *= 1.12;
      boss.shotT = Math.min(boss.shotT, 1.0);
    }
  }

  // 统一收束：dead / won / dawn 都走这里，保证 onEnd 只触发一次
  finishRun(kind) {
    if (this.state !== "play") return;
    this.endKind = kind;
    this.state = "won";
    this.won = kind === "won";
    this.sfx(kind === "won" ? "bossdie" : "boss");
    this.onEnd && this.onEnd(this.won, kind);
  }

  // 最后喘息：整局一次，血量首次归零时回 28% 并把近身敌人推开。
  // 目的不是免死，而是把"十几秒的死亡螺旋"变成"一次要玩家立刻反应的机会"。
  tryDeath() {
    const p = this.p;
    if (p.hp > 0) return false;
    // 夜摊买的守夜符先顶上：回 45% 血 + 1.4s 无敌，比最后喘息弱，先用便宜的
    if (this.guards > 0) {
      this.guards -= 1;
      p.hp = Math.max(1, Math.round(p.maxHp * 0.45));
      p.iframe = 1.4;
      this.banner = { text: "守夜符", sub: `替你挡了一下 · 还剩 ${this.guards}`, t: 2.2, kind: "boon" };
      this.rings.push({ x: p.x, y: p.y, r: 8, max: 96, spd: 520, life: 0.4, c: 0xffb07ce8, w: 3 });
      this.fx("magic-circle", p.x, p.y, { light: 1.1 });
      this.sfx("evolve");
      this.shake = 8;
      return true;
    }
    if (this.lastBreath) {
      this.lastBreath = false;
      p.hp = Math.max(1, Math.round(p.maxHp * 0.28));
      p.iframe = 2.2;
      const rr = 170;
      for (const e of this.enemies) {
        const dx = e.x - p.x, dy = e.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > rr) continue;
        const k = 1 - d / rr;
        e.kx += (dx / d) * k * 620;
        e.ky += (dy / d) * k * 620;
        if (!e.boss) this.hitEnemy(e, 24 + this.time * 0.25, { knock: 0, src: "lastbreath" });
      }
      this.rings.push({ x: p.x, y: p.y, r: 10, max: rr, spd: 640, life: 0.45, c: 0xffe6c37c, w: 4 });
      this.banner = { text: "最后喘息", sub: "你还有一口气 · 一局只有一次", t: 2.8, kind: "last" };
      this.sfx("frenzy");
      this.shake = 12;
      this.flashT = 0.35;
      this.fx("magic-circle", p.x, p.y, { light: 1.6 });
      return true;
    }
    p.hp = 0;
    this.die();
    return true;
  }

  // ------------------------------------------------------------ 敌人 AI
  buildGrid() {
    const g = new Map();
    for (const e of this.enemies) {
      const k = `${(e.x / 40) | 0},${(e.y / 40) | 0}`;
      let arr = g.get(k);
      if (!arr) g.set(k, arr = []);
      arr.push(e);
    }
    return g;
  }

  separate(e, grid) {
    const cx = (e.x / 40) | 0, cy = (e.y / 40) | 0;
    let px = 0, py = 0, n = 0;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const arr = grid.get(`${cx + ox},${cy + oy}`);
      if (!arr) continue;
      for (const o of arr) {
        if (o === e) continue;
        const dx = e.x - o.x, dy = e.y - o.y;
        const d2 = dx * dx + dy * dy;
        const min = (e.r + o.r) * 0.92;
        if (d2 > min * min || d2 < 0.0001) continue;
        const d = Math.sqrt(d2);
        px += (dx / d) * (1 - d / min);
        py += (dy / d) * (1 - d / min);
        n++;
      }
    }
    if (n) return { x: px / n * 46, y: py / n * 46 };
    return { x: 0, y: 0 };
  }

  updateEnemy(e, dt, grid) {
    const p = this.p;
    e.t += dt;
    e.hitCd = Math.max(0, e.hitCd - dt);
    e.flash = Math.max(0, e.flash - dt * 6);
    e.anim += dt;
    if (e.burn > 0) {
      e.burn -= dt;
      e.hp -= e.burnD * dt;
      if (this.r() < dt * 8) this.parts.push({ x: e.x + (this.r() - 0.5) * e.r, y: e.y - this.r() * e.r, vx: 0, vy: -20, life: 0.4, max: 0.4, c: 0xff459aff, s: 1 });
    }
    if (e.bleed > 0) {
      e.bleed -= dt;
      e.hp -= (e.bleedD || 6) * dt;
      if (this.r() < dt * 6) this.parts.push({ x: e.x + (this.r() - 0.5) * e.r, y: e.y - this.r() * e.r * 0.5, vx: 0, vy: 30, life: 0.3, max: 0.3, c: 0xff3a24b0, s: 1 });
    }
    let slowK = e.slow > 0 ? 0.45 : 1;
    if (e.slow > 0) e.slow -= dt;
    // 毒雾里的敌人变慢（玩家能借地形拉开距离）
    if (this.zones.length) {
      for (const z of this.zones) {
        if (z.kind !== "miasma" || z.t < z.warn) continue;
        const zx = e.x - z.x, zy = e.y - z.y;
        if (zx * zx + zy * zy < z.r * z.r) { slowK *= 0.55; break; }
      }
    }
    const dx = p.x - e.x, dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const sep = e.totem ? { x: 0, y: 0 } : this.separate(e, grid);
    let vx = 0, vy = 0;
    const sp = e.speed * slowK;
    switch (e.ai) {
      case "erratic": {
        const w = Math.sin(e.t * 3.1 + e.anim) * 0.7;
        vx = (dx / d - dy / d * w) * sp;
        vy = (dy / d + dx / d * w) * sp;
        break;
      }
      case "ranged": {
        const want = 108;
        const k = d > want + 24 ? 1 : d < want - 24 ? -1 : 0;
        vx = (dx / d) * sp * k; vy = (dy / d) * sp * k;
        if (e.def.shot) {
          if (!e.shotT) e.shotT = e.def.shot.cd * (0.5 + this.r());
          e.shotT -= dt;
          if (e.shotT <= 0 && d < 300) {
            e.shotT = e.def.shot.cd;
            this.enemyShoot(e, dx, dy);
          }
        }
        break;
      }
      case "charge": {
        if (e.chargeT === undefined) e.chargeT = 2 + this.r() * 2;
        e.chargeT -= dt;
        if (e.chargeT <= 0 && d < 170) {
          e.chargeT = 3.4;
          e.cvx = (dx / d) * 240; e.cvy = (dy / d) * 240; e.ct = 0.34;
          this.spark(e.x, e.y, 0xffaec7cf, 4);
        }
        if (e.ct > 0) {
          e.ct -= dt;
          vx = e.cvx; vy = e.cvy;
        } else {
          vx = (dx / d) * sp; vy = (dy / d) * sp;
        }
        break;
      }
      case "slam": {
        vx = (dx / d) * sp; vy = (dy / d) * sp;
        if (!e.slamT) e.slamT = 2.2;
        e.slamT -= dt;
        if (e.slamT <= 0 && d < 58) {
          e.slamT = e.def.slam.cd;
          const s = e.def.slam;
          this.rings.push({ x: e.x, y: e.y, r: 8, max: s.radius * this.st.area, spd: 150, life: 0.42, c: 0xffd65c8a, w: 3 });
          this.fx("quake", e.x, e.y, {});
          this.shake = Math.max(this.shake, 4);
          if (Math.hypot(p.x - e.x, p.y - e.y) < s.radius) this.hurtPlayer(e.dmg, e.def.name);
        }
        break;
      }
      case "totem": {
        // 图腾钉在原地，只朝玩家吐暗弹。不清掉它就打不动夜王——这是 Boss 战的"目标"。
        vx = 0; vy = 0;
        if (e.shotT === undefined) e.shotT = 1.4 + this.r();
        e.shotT -= dt;
        if (e.shotT <= 0 && d < 320) {
          e.shotT = 2.2 + this.r() * 0.8;
          const a0 = Math.atan2(dy, dx);
          for (let i = -1; i <= 1; i++) {
            const a = a0 + i * 0.2;
            this.ebullets.push({
              x: e.x, y: e.y - 8, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90,
              r: 4, dmg: 6 + this.time * 0.012, life: 3.2, c: 0xffb07ce8, src: e.def.name,
            });
          }
          this.sfx("eshoot");
        }
        break;
      }
      case "boss":
        this.updateBoss(e, dt, dx, dy, d);
        return;
      default:
        vx = (dx / d) * sp; vy = (dy / d) * sp;
    }
    if (e.knockT === undefined) e.knockT = 0;
    if (e.kx || e.ky) {
      e.x += e.kx * dt; e.y += e.ky * dt;
      e.kx *= 1 - dt * 7; e.ky *= 1 - dt * 7;
      if (Math.abs(e.kx) < 6) e.kx = 0;
      if (Math.abs(e.ky) < 6) e.ky = 0;
    }
    e.x += (vx + sep.x) * dt;
    e.y += (vy + sep.y) * dt;
    // 是否在移动：渲染层据此给单帧精灵加"迈步"帧，避免平移时像贴纸在滑
    e.moving = (vx * vx + vy * vy) > 36 || (sep.x * sep.x + sep.y * sep.y) > 9;
    if (e.affix === "swift" && e.moving && this.r() < dt * 16) {
      this.parts.push({ x: e.x + (this.r() - 0.5) * 8, y: e.y - this.r() * 10, vx: 0, vy: 0, life: 0.24, max: 0.24, c: 0xff9be8ff, s: 1 });
    }

    // 接触伤害
    if (e.hitCd <= 0 && d < e.r + 10) {
      if (this.hurtPlayer(e.dmg * 0.38, e.def.name)) e.hitCd = 0.9;
    }
  }

  updateBoss(e, dt, dx, dy, d) {
    const p = this.p;
    const sp = e.speed;
    e.invuln = Math.max(0, (e.invuln || 0) - dt);
    e.vuln = Math.max(0, (e.vuln || 0) - dt);
    // —— 三阶段：66% / 33% 各换一次段。换段瞬间无敌 + 落地图腾，
    //    于是"打夜王"变成"先决定拆哪根图腾"，而不是站桩磨血。
    const frac = e.hp / e.maxHp;
    const stage = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
    if (stage > (e.stage || 1)) this.bossStage(e, stage);
    const p2 = e.stage >= 2 ? 1 : 0;
    const rage = e.rage ? 1 : 0;
    if (e.dashVx || e.dashVy) {
      e.x += e.dashVx * dt; e.y += e.dashVy * dt;
      this.parts.push({ x: e.x, y: e.y + 20, vx: 0, vy: 0, life: 0.3, max: 0.3, c: 0xff8a4aff, s: 3 });
      e.dashT -= dt;
      if (e.dashT <= 0) { e.dashVx = e.dashVy = 0; e.dashT = (p2 ? 4.2 : 6.5) - rage * 0.9; }
    } else {
      e.x += (dx / d) * sp * dt;
      e.y += (dy / d) * sp * dt;
      e.dashT -= dt;
      if (e.dashT <= 0 && d < (p2 ? 300 : 240)) {
        const dv = (p2 ? 380 : 330) + rage * 40;
        e.dashVx = (dx / d) * dv; e.dashVy = (dy / d) * dv; e.dashT = p2 ? 0.62 : 0.55;
        this.sfx("bossdash");
      }
    }
    e.shotT -= dt;
    if (e.shotT <= 0) {
      e.shotT = (p2 ? 1.75 : 2.6) - rage * 0.35;
      const n = (p2 ? 18 : 12) + rage * 4;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + this.time * (p2 ? 0.9 : 0.6);
        const v = (p2 ? 104 : 92) + rage * 8;
        this.ebullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 4, dmg: e.dmg * 0.5, life: 4.5, c: 0xff8a4aff, src: e.def.name });
      }
      this.sfx("bossshot");
    }
    e.summonT -= dt;
    if (e.summonT <= 0) {
      e.summonT = p2 ? 6.5 : 9;
      const adds = p2 ? 4 : 3;
      for (let i = 0; i < adds; i++) this.spawnOne(false);
      this.fx("dark-explosion", e.x, e.y, {});
    }
    if (e.hitCd <= 0 && d < e.r + 12) {
      if (this.hurtPlayer(e.dmg, e.def.name)) e.hitCd = 1.0;
    }
    if (e.flash > 0.6) this.shake = Math.max(this.shake, 2);
  }

  enemyShoot(e, dx, dy) {
    const s = e.def.shot;
    const a0 = Math.atan2(dy, dx);
    const n = s.spread || 1;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i - (n - 1) / 2) * 0.26;
      this.ebullets.push({
        x: e.x, y: e.y - 6, vx: Math.cos(a) * s.speed, vy: Math.sin(a) * s.speed,
        r: 4, dmg: s.dmg * (1 + this.time / 600), life: 3.4, src: e.def.name,
        c: e.id === "lich" ? 0xffffa0d0 : 0xffaec7cf,
      });
    }
    this.sfx("eshoot");
  }

  // 血滴瓶落地：范围伤害 + 流血
  burstVial(b) {
    const v = b.burst;
    const r = v.radius;
    this.rings.push({ x: b.x, y: b.y, r: 8, max: r, spd: 320, life: 0.3, c: 0xff4a6aff, w: 3 });
    const n = Math.max(8, Math.round(r / 5));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + this.r();
      const rr = r * (0.4 + this.r() * 0.6);
      this.parts.push({
        x: b.x + Math.cos(a) * rr, y: b.y + Math.sin(a) * rr * 0.7,
        vx: Math.cos(a) * 30, vy: -30 - this.r() * 40,
        life: 0.45, max: 0.45, c: i % 2 ? 0xff4a6aff : 0xff9fc0ff, s: 2,
      });
    }
    let hit = 0;
    for (const e of this.enemies) {
      if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 < (r + e.r) ** 2) {
        this.hitEnemy(e, b.dmg * 0.85, { knock: 30, src: b.src });
        if (v.bleed) { e.bleed = 3; e.bleedD = Math.max(e.bleedD || 0, v.bleed); }
        hit++;
      }
    }
    if (v.leech && hit) {
      const heal = Math.min(8, hit * v.leech * 12) * this.healMul();
      this.p.hp = Math.min(this.p.maxHp, this.p.hp + heal);
      this.nums.push({ x: this.p.x, y: this.p.y - 30, v: `+${Math.round(heal)}`, life: 0.8, max: 0.8, c: 0xff7ad07a });
    }
    if (hit) this.sfx("boom");
  }

  // ------------------------------------------------------------ 武器开火
  fire(w, def, lv) {
    const st = this.st;
    const p = this.p;
    const dmg = lv.dmg * st.dmgMul;
    const area = st.area;
    // 伤害归因的当前上下文：本帧 fire 内的 hitEnemy 都记到这把武器头上
    this._src = w.id;
    switch (def.kind) {
      case "arc": {
        const target = this.nearest(p.x, p.y, lv.range * area + 40);
        const ang = target ? Math.atan2(target.y - p.y, target.x - p.x) : (p.flip ? Math.PI : 0);
        w.ang = ang;
        w.slashT = 0.22;
        const range = lv.range * area;
        const hits = [];
        for (const e of this.enemies) {
          const ed = Math.hypot(e.x - p.x, e.y - p.y);
          if (ed > range + e.r) continue;
          let da = Math.atan2(e.y - p.y, e.x - p.x) - ang;
          while (da > Math.PI) da -= TAU;
          while (da < -Math.PI) da += TAU;
          if (Math.abs(da) > lv.arc / 2) continue;
          hits.push(e);
        }
        for (const e of hits) {
          const crit = this.r() < st.crit;
          this.hitEnemy(e, dmg * (crit ? st.critMul : 1), { crit, knock: (lv.knock || 30) * st.knock, ang });
          if (lv.bleed) { e.bleed = 3; e.bleedD = Math.max(e.bleedD || 0, lv.bleed); }
        }
        if (lv.shock) {
          this.rings.push({ x: p.x, y: p.y, r: 12, max: 92 * area, spd: 260, life: 0.36, c: 0xff8ad0ff, w: 3 });
          for (const e of this.enemies) {
            if (Math.hypot(e.x - p.x, e.y - p.y) < 92 * area) this.hitEnemy(e, lv.shock, { knock: 140 });
          }
          this.fx("quake", p.x, p.y + 6, { light: 0.9 });
        }
        if (hits.length) this.sfx("slash");
        w.slashAng = ang;
        break;
      }
      case "bolt": {
        const target = this.nearest(p.x, p.y, lv.range);
        const ang = target ? Math.atan2(target.y - p.y - 4, target.x - p.x) : (p.flip ? Math.PI : 0);
        const crit = this.r() < st.crit;
        this.bullets.push({
          x: p.x + Math.cos(ang) * 10, y: p.y - 6 + Math.sin(ang) * 10,
          vx: Math.cos(ang) * lv.speed, vy: Math.sin(ang) * lv.speed,
          r: 4, dmg: dmg * (crit ? st.critMul : 1), crit, pierce: lv.pierce,
          life: lv.range / lv.speed, slow: lv.slow || 0, hits: new Set(), src: w.id,
          color: def.id === "frostlance" ? 0xfff2e39f : 0xffffe9bf, trail: 0, ang,
        });
        this.sfx("bolt");
        break;
      }
      case "aura": {
        const r = lv.radius * area;
        this.rings.push({ x: p.x, y: p.y, r: 10, max: r, spd: 420, life: 0.34, c: 0xff459aff, w: 3 });
        // 自绘火焰环：pixelfx 的 fire-ring 会给整块包围盒打光，长驻会在地面留下亮矩形
        const fn = Math.max(10, Math.round(r / 5));
        for (let i = 0; i < fn; i++) {
          const a2 = (i / fn) * TAU + this.time * 0.6;
          const rr2 = r * (0.92 + this.r() * 0.12);
          this.parts.push({
            x: p.x + Math.cos(a2) * rr2, y: p.y + Math.sin(a2) * rr2 * 0.62,
            vx: Math.cos(a2) * 12, vy: -20 - this.r() * 34,
            life: 0.3 + this.r() * 0.16, max: 0.46,
            c: i % 3 === 0 ? 0xff9fd4ff : 0xff3a7bff, s: 2,
          });
        }
        for (const e of this.enemies) {
          if (Math.hypot(e.x - p.x, e.y - p.y) < r + e.r) {
            this.hitEnemy(e, dmg, { knock: 30 });
            e.burn = 2.6; e.burnD = (lv.burn || 4) * st.dmgMul;
          }
        }
        this.sfx("boom");
        break;
      }
      case "strike": {
        const targets = [];
        const cand = this.enemies.slice();
        for (let i = 0; i < lv.strikes && cand.length; i++) {
          const idx = Math.floor(this.r() * cand.length);
          targets.push(cand.splice(idx, 1)[0]);
        }
        for (const e of targets) {
          this.hitEnemy(e, dmg, { knock: 10 });
          this.fx("lightning-strike", e.x, e.y, { light: 1.4 });
          this.rings.push({ x: e.x, y: e.y, r: 4, max: 34, spd: 190, life: 0.26, c: 0xffa8f0ff, w: 2 });
          if (lv.chain) {
            let src = e;
            for (let c = 0; c < lv.chain; c++) {
              const nx = this.nearest(src.x, src.y, 120, src);
              if (!nx) break;
              this.hitEnemy(nx, dmg * 0.55, {});
              this.fx("chain-lightning", (src.x + nx.x) / 2, (src.y + nx.y) / 2, { light: 1.2 });
              src = nx;
            }
          }
        }
        if (targets.length) this.sfx("thunder");
        break;
      }
      case "spike": {
        const range = lv.range * area;
        this.rings.push({ x: p.x, y: p.y, r: 8, max: range, spd: 700, life: 0.2, c: 0xffaec7cf, w: 2 });
        // 自绘地刺：pixelfx 的 thorns 会铺一块大面积底色，长驻会盖住地面，改为轻量粒子
        for (let i = 0; i < 12; i++) {
          const a2 = (i / 12) * TAU + this.time * 1.7;
          const rr = range * (0.3 + this.r() * 0.65);
          this.parts.push({
            x: p.x + Math.cos(a2) * rr, y: p.y + Math.sin(a2) * rr,
            vx: Math.cos(a2) * 10, vy: -60 - this.r() * 60,
            life: 0.42, max: 0.42, c: i % 3 ? 0xff5f9e56 : 0xff8fd07a, s: 2,
          });
        }
        for (let i = 0; i < lv.spikes; i++) {
          const a = (i / lv.spikes) * TAU + this.time;
          for (const e of this.enemies) {
            const dx = e.x - p.x, dy = e.y - p.y;
            const d = Math.hypot(dx, dy);
            if (d > range + e.r) continue;
            let da = Math.atan2(dy, dx) - a;
            while (da > Math.PI) da -= TAU;
            while (da < -Math.PI) da += TAU;
            if (Math.abs(da) < 0.28) this.hitEnemy(e, dmg, { knock: 40 });
          }
        }
        if (lv.leech) {
          const heal = Math.min(3, 1 + lv.leech * 10) * this.healMul();
          p.hp = Math.min(p.maxHp, p.hp + heal * 0.4);
        }
        this.sfx("slash");
        break;
      }
      case "caltrop": {
        const rr = lv.radius * area;
        const n = lv.count || 1;
        for (let i = 0; i < n; i++) {
          const a = this.r() * TAU;
          const d = i === 0 ? 0 : 14 + this.r() * 14;
          const hx = p.x + Math.cos(a) * d, hy = p.y + Math.sin(a) * d;
          // 站着不动时不要在同一处堆十几片：附近已有就刷新而不是新增
          const near = this.hazards.find((h) => (h.x - hx) ** 2 + (h.y - hy) ** 2 < (rr * 0.55) ** 2);
          if (near) {
            near.t = 0; near.life = lv.life; near.r = Math.max(near.r, rr);
            near.dmg = Math.max(near.dmg, dmg); near.src = w.id;
          } else {
            this.hazards.push({
              x: hx, y: hy,
              r: rr, dmg, life: lv.life, t: 0, tick: 0,
              slow: lv.slow || 0, bleed: lv.bleed || 0, src: w.id,
            });
          }
        }
        for (let i = 0; i < 6; i++) {
          this.parts.push({
            x: p.x + (this.r() - 0.5) * rr * 1.4, y: p.y + (this.r() - 0.5) * rr * 0.7,
            vx: 0, vy: -18 - this.r() * 26, life: 0.3, max: 0.3,
            c: i % 2 ? 0xff6fa85a : 0xffa8d08a, s: 1,
          });
        }
        this.sfx("pickup");
        break;
      }
      case "vial": {
        const target = this.nearest(p.x, p.y, lv.range);
        const ang = target ? Math.atan2(target.y - p.y - 4, target.x - p.x) : (p.flip ? Math.PI : 0);
        const dist = target ? Math.max(40, Math.hypot(target.x - p.x, target.y - p.y)) : lv.range;
        this.bullets.push({
          x: p.x + Math.cos(ang) * 8, y: p.y - 8 + Math.sin(ang) * 8,
          vx: Math.cos(ang) * lv.speed, vy: Math.sin(ang) * lv.speed,
          r: 5, dmg, crit: false, pierce: 1, slow: 0, src: w.id,
          life: dist / lv.speed, hits: new Set(),
          color: 0xff4a6aff, trail: 0, ang, vial: true,
          burst: { radius: lv.radius * area, bleed: lv.bleed || 0, leech: lv.leech || 0 },
        });
        this.sfx("bolt");
        break;
      }
    }
    return lv.cd;
  }

  nearest(x, y, range, exclude) {
    let best = null, bd = range * range;
    for (const e of this.enemies) {
      if (e === exclude) continue;
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // ------------------------------------------------------------ 伤害
  hitEnemy(e, dmg, o = {}) {
    if (e.hp <= 0) return;
    let d = dmg * (1 - (e.def.tough || 0));
    if (e.elite && !e.boss) d *= 0.92;
    // 夜王：换段无敌期几乎免疫；图腾没拆完时大幅减伤；拆完图腾后短暂易伤。
    // 这三条合起来把"磨血"变成"先拆图腾、再打窗口"。
    if (e.boss) {
      if (e.invuln > 0) d *= 0.1;
      else if (this.bossTotems.length) d *= 0.25;
      else if (e.vuln > 0) d *= 1.5;
    }
    // 结算归因：这一刀算在谁头上
    const src = o.src || this._src || "other";
    this.dmgByWeapon[src] = (this.dmgByWeapon[src] || 0) + d;
    if (e.shield > 0) {
      // 护盾：先吃伤害，破了才掉血，给玩家"先破盾"的明确目标
      const absorbed = Math.min(e.shield, d);
      e.shield -= absorbed;
      e.hp -= d - absorbed;
      this.dmgDealt += absorbed;
      if (e.shield <= 0) {
        e.shield = 0;
        this.spark(e.x, e.y - e.r * 0.5, 0xff9be8ff, 16);
        this.fx("chain-lightning", e.x, e.y, { light: 0.8 });
        this.sfx("boom");
        this.shake = Math.max(this.shake, 3);
      }
    } else {
      e.hp -= d;
      this.dmgDealt += d;
    }
    e.flash = 0.5;
    if (o.knock && !e.totem) {
      const a = o.ang ?? Math.atan2(e.y - this.p.y, e.x - this.p.x);
      const k = o.knock * (e.boss ? 0.12 : e.elite ? 0.5 : 1);
      e.kx += Math.cos(a) * k * 6;
      e.ky += Math.sin(a) * k * 6;
    }
    if (o.slow) e.slow = Math.max(e.slow || 0, 1.4);
    const bigger = o.crit || d > 30;
    // 同位置 0.22s 内的数字合并，避免割草时刷屏
    let merged = null;
    for (let i = this.nums.length - 1; i >= 0 && i > this.nums.length - 6; i--) {
      const n = this.nums[i];
      if (n.add && Math.abs(n.x - e.x) < 16 && Math.abs(n.y - (e.y - e.r - 4)) < 16 && n.max - n.life < 0.22) { merged = n; break; }
    }
    if (merged) { merged.v = String(Number(merged.v) + Math.round(d)); merged.life = merged.max; merged.big = merged.big || bigger; }
    else if (this.nums.length < 16) {
      this.nums.push({
        x: e.x + (this.r() - 0.5) * 6, y: e.y - e.r - 4, v: String(Math.round(d)), add: true,
        life: 0.6, max: 0.6, c: o.crit ? 0xff6be2ff : d > 30 ? 0xff5cb4ff : 0xffe0ecf0, big: bigger,
      });
    }
    for (let i = 0; i < (o.crit ? 6 : 3); i++) {
      const a = this.r() * TAU, s = 30 + this.r() * 60;
      this.parts.push({ x: e.x, y: e.y - e.r * 0.6, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: 0.3, max: 0.3, c: o.crit ? 0xff6be2ff : 0xff3c2f8f, s: 1 });
    }
    if (o.crit && this.time - (this._critFx || -1) > 0.22) { this._critFx = this.time; this.fx("crit-hit", e.x, e.y, { light: 1.0 }); }
    this.sfx("hit");
  }

  hurtPlayer(dmg, src) {
    const p = this.p;
    if (p.iframe > 0 || this.state !== "play") return false;
    const d = Math.max(1, dmg - this.st.armor * 0.5);
    p.hp -= d;
    // 死因归因：结算页要能说出"是谁打死的你"
    this.lastHitBy = src || this.lastHitBy;
    if (src) {
      this.hitLog.push(src);
      if (this.hitLog.length > 6) this.hitLog.shift();
    }
    p.iframe = 0.75;
    p.hurtT = 0.4;
    this.shake = Math.max(this.shake, 4);
    this.flashT = 0.18;
    this.nums.push({ x: p.x, y: p.y - 26, v: `-${Math.round(d)}`, life: 0.8, max: 0.8, c: 0xff4f57e0 });
    this.sfx("hurt");
    const thorn = p.weapons.find((x) => x.id === "bloodthorn");
    if (thorn) {
      for (const e of this.enemies) {
        if (Math.hypot(e.x - p.x, e.y - p.y) < 70) this.hitEnemy(e, 18 * this.st.dmgMul, { knock: 40, src: "反击" });
      }
    }
    // 棘誓者：受击时藤刺把伤害回敬一圈（0.55s 内置冷却，避免贴脸瞬间清屏）
    if (this.char.perk === "thorns" && this._thornT <= 0) {
      this._thornT = 0.55;
      const rr = 78;
      for (const e of this.enemies) {
        if (Math.hypot(e.x - p.x, e.y - p.y) < rr + e.r) {
          this.hitEnemy(e, d * 0.7 + 4, { knock: 70, ang: Math.atan2(e.y - p.y, e.x - p.x), src: "反击" });
        }
      }
      this.rings.push({ x: p.x, y: p.y, r: 10, max: rr, spd: 420, life: 0.3, c: 0xff6fa85a, w: 3 });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU + this.r() * 0.4;
        this.parts.push({
          x: p.x + Math.cos(a) * 12, y: p.y + Math.sin(a) * 12,
          vx: Math.cos(a) * 150, vy: Math.sin(a) * 150 - 20,
          life: 0.34, max: 0.34, c: i % 2 ? 0xff6fa85a : 0xffb8f08a, s: 2,
        });
      }
      this.sfx("thunder");
    }
    if (p.hp <= 0) this.tryDeath();
    return true;
  }

  die() {
    this.state = "dead";
    this.dead = true;
    this.endKind = "dead";
    this.sfx("die");
    this.shake = 10;
    for (let i = 0; i < 30; i++) {
      const a = this.r() * TAU, s = 40 + this.r() * 120;
      this.parts.push({ x: this.p.x, y: this.p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1.2, max: 1.2, c: 0xff8a4aff, s: 2, grav: 60 });
    }
    this.onEnd && this.onEnd(false, "dead");
  }

  kill(e) {
    this.kills++;
    if (e.boss) {
      this.bossDead = true;
      this.won = true;
      this.endKind = "won";
      this.state = "won";
      this.shake = 12;
      for (let i = 0; i < 5; i++) this.fx("dark-explosion", e.x + (this.r() - 0.5) * 60, e.y + (this.r() - 0.5) * 40, {});
      this.onEnd && this.onEnd(true, "won");
    }
    if (e.totem) {
      const i = this.bossTotems.indexOf(e);
      if (i >= 0) this.bossTotems.splice(i, 1);
      const b = this.enemies.find((x) => x.boss);
      if (b) b.vuln = 2.5;
      this.banner = {
        text: "图腾破碎",
        sub: this.bossTotems.length ? `还剩 ${this.bossTotems.length} 根` : "夜王失衡 · 现在是你的窗口",
        t: 1.8, kind: "boss",
      };
      this.sfx("boom");
      this.shake = Math.max(this.shake, 5);
    }
    if (this.tideActive()) {
      this.tideKills++;
      if (this.tideKills >= FRENZY_KILLS && this.frenzy <= 0) {
        this.frenzy = FRENZY_TIME;
        this.banner = { text: "狂怒", sub: "现在轮到你", t: 2.2, kind: "frenzy" };
        this.sfx("frenzy");
        this.shake = 6;
      }
    }
    const xp = e.xp * (this.tideActive() ? 1.5 : 1) * (this.modMul ? this.modMul.xp : 1);
    const n = e.boss ? 40 : e.elite ? 8 : 1 + (e.def.xp > 5 ? 1 : 0) + (this.modFlag ? this.modFlag.gems : 0);
    for (let i = 0; i < n; i++) {
      const a = this.r() * TAU, s = 30 + this.r() * 70;
      this.gems.push({
        x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30,
        xp: xp / n, mul: 1, t: 0,
        kind: xp >= 3 ? 3 : xp >= 2 ? 2 : 1, life: 0,
      });
    }
    this.gold += (e.gold || 0) * (this.modMul ? this.modMul.gold : 1);
    this.spark(e.x, e.y, e.elite ? 0xff6be2ff : 0xff3c2f8f, e.elite ? 14 : 6);
    if (e.elite) {
      this.drops.push({ x: e.x, y: e.y, kind: "chest", t: 0 });
      this.fx("chest-open", e.x, e.y, {});
      // 爆裂词缀：死亡时炸出一圈子弹，逼玩家在收尾时也要走位
      if (e.affix === "burst") {
        const n = 10;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + this.r() * 0.2;
          this.ebullets.push({
            x: e.x, y: e.y - 6, vx: Math.cos(a) * 116, vy: Math.sin(a) * 116,
            r: 4, dmg: e.dmg * 0.45, life: 3.2, c: 0xff4a86ff, src: e.def.name,
          });
        }
        this.fx("dark-explosion", e.x, e.y, {});
        this.sfx("boom");
        this.shake = Math.max(this.shake, 4);
      }
    } else if (this.r() < 0.06) {
      this.drops.push({ x: e.x, y: e.y, kind: "heart", v: 14, t: 0 });
    }
    this.sfx(e.boss ? "bossdie" : "kill");
  }

  spark(x, y, c, n) {
    for (let i = 0; i < n; i++) {
      const a = this.r() * TAU, s = 40 + this.r() * 110;
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.28 + this.r() * 0.2, max: 0.5, c, s: 1 + (this.r() < 0.3 ? 1 : 0) });
    }
  }

  // ------------------------------------------------------------ 升级
  checkLevel() {
    let need = xpNeed(this.level);
    while (this.xp >= need && this.level < MAX_LEVEL) {
      this.xp -= need;
      this.level++;
      this.p.level = this.level;
      this.pending++;
      need = xpNeed(this.level);
      this.sfx("levelup");
    }
    if (this.pending > 0 && this.state === "play") {
      this.offers = this.rollOffers();
      this.state = "levelup";
    }
  }

  rollOffers() {
    const p = this.p;
    const pool = [];
    for (const w of p.weapons) {
      const def = weaponDef(w.id);
      if (def.evolved) continue;
      if (def.evo && w.lvl >= 5) {
        const pass = p.passives[def.evo.passive] || 0;
        if (pass >= 3 && !p.weapons.some((x) => x.id === def.evo.to)) {
          pool.push({ kind: "evo", id: def.evo.to, from: w.id, name: EVOLVED[def.evo.to].name, desc: EVOLVED[def.evo.to].desc, weight: 5, tag: "进化" });
        }
      }
      if (w.lvl < def.max) {
        const next = def.levels[w.lvl];
        let hint = "";
        // 进化条件在选卡时就要看得见：否则玩家要到满级才发现"被动差一级"
        if (def.evo && !p.weapons.some((x) => x.id === def.evo.to)) {
          const need = 3;
          const have = p.passives[def.evo.passive] || 0;
          hint = `进化 ${PASSIVES[def.evo.passive].name} ${"ⅠⅡⅢⅣⅤ"[have] || "0"}/Ⅲ · 武器 ${w.lvl + 1}/5`;
        }
        pool.push({
          kind: "weapon", id: w.id, lvl: w.lvl + 1, weight: 1.15,
          name: `${def.name} ${w.lvl + 1}`, desc: `伤害 ${next.dmg} · 冷却 ${next.cd}s`, hint,
        });
      }
    }
    if (p.weapons.length < (this.modFlag ? this.modFlag.maxWeapons : 4)) {
      for (const id in WEAPONS) {
        if (p.weapons.some((w) => w.id === id)) continue;
        const def = WEAPONS[id];
        pool.push({ kind: "weapon", id, lvl: 1, weight: 1, name: def.name, desc: def.desc });
      }
    }
    for (const id of OFFERABLE) {
      const lvl = p.passives[id] || 0;
      if (lvl >= (PASSIVES[id].max || 5)) continue;
      if (!p.passives[id] && Object.keys(p.passives).length >= 4) continue;
      pool.push({
        kind: "passive", id, lvl: lvl + 1, weight: 1, name: `${PASSIVES[id].name} ${"ⅠⅡⅢⅣⅤ"[lvl]}`,
        desc: PASSIVES[id].desc,
      });
    }
    // 去掉已达上限的
    const out = [];
    let guard = 0;
    const picked = new Set();
    // 进化优先保底：满足条件时必定出现在三选一里（这是本局的爽点）
    for (const o of pool) {
      if (o.kind === "evo" && out.length < 2) { picked.add(o.kind + o.id); out.push(o); }
    }
    while (out.length < Math.min(3, pool.length) && guard++ < 80) {
      let total = 0;
      for (const o of pool) if (!picked.has(o.kind + o.id)) total += o.weight;
      if (total <= 0) break;
      let roll = this.r() * total, pick = null;
      for (const o of pool) {
        if (picked.has(o.kind + o.id)) continue;
        roll -= o.weight;
        if (roll <= 0) { pick = o; break; }
      }
      if (!pick) break;
      picked.add(pick.kind + pick.id);
      out.push(pick);
    }
    // 保底：至少给一个能选的
    if (!out.length) out.push({ kind: "passive", id: "power", lvl: 1, name: "凶性 Ⅰ", desc: PASSIVES.power.desc });
    return out;
  }

  applyUpgrade(u) {
    const p = this.p;
    if (u.kind === "weapon") {
      const w = p.weapons.find((x) => x.id === u.id);
      if (w) w.lvl = u.lvl;
      else p.weapons.push({ id: u.id, lvl: 1, t: 0.2 });
      this.fx("poof", p.x, p.y - 10, { light: 1.0 });
      this.sfx("upgrade");
    } else if (u.kind === "passive") {
      p.passives[u.id] = (p.passives[u.id] || 0) + 1;
      this.recompute();
      this.sfx("upgrade");
    } else if (u.kind === "evo") {
      const w = p.weapons.find((x) => x.id === u.from);
      if (w) { w.id = u.id; w.lvl = 1; w.t = 0.2; }
      this.recompute();
      this.sfx("evolve");
      this.fx("magic-circle", p.x, p.y + 4, {});
      this.fx("smite", p.x, p.y, {});
      this.shake = 5;
    }
    this.pending--;
    this.offers = [];
    if (this.pending > 0) {
      this.offers = this.rollOffers();
    } else {
      this.state = "play";
    }
  }

  // 重掷：把当前三张换掉。次数全局有限，所以要留着用在"快进化了"的时候。
  rerollOffers() {
    if (this.state !== "levelup" || this.rerolls <= 0) return false;
    this.rerolls--;
    this.offers = this.rollOffers();
    this.sfx("upgrade");
    return true;
  }

  // 跳过：不选卡，换一口血 + 一点经验。给"这一手三张都不能用"的局一个出口。
  skipOffer() {
    if (this.state !== "levelup") return false;
    this.pending = Math.max(0, this.pending - 1);
    const p = this.p;
    const heal = Math.round(p.maxHp * 0.16 * this.healMul());
    p.hp = Math.min(p.maxHp, p.hp + heal);
    p.iframe = Math.max(p.iframe, 0.4);
    this.xp += 5 + this.level * 2;
    this.nums.push({ x: p.x, y: p.y - 28, v: `+${heal}`, life: 0.9, max: 0.9, c: 0xff7ad07a });
    this.offers = [];
    this.state = "play";
    this.sfx("upgrade");
    this.checkLevel();
    if (this.state !== "levelup") this.state = "play";
    return true;
  }

  // 结算归因：武器伤害榜 / 死因 / 区域停留 / 进化数
  sourceName(id) {
    if (WEAPONS[id]) return WEAPONS[id].name;
    if (EVOLVED[id]) return EVOLVED[id].name;
    if (id === "反击") return "荆棘反击";
    if (id === "lastbreath") return "最后喘息";
    return id;
  }

  summary() {
    const total = Object.values(this.dmgByWeapon).reduce((a, b) => a + b, 0) || 1;
    const rows = Object.entries(this.dmgByWeapon)
      .filter(([, d]) => d > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([id, d]) => ({ name: this.sourceName(id), dmg: Math.round(d), pct: Math.round((d / total) * 100) }));
    const regions = Object.entries(this.regionTime)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([name, t]) => ({ name, t }));
    return {
      rows, regions, total: Math.round(total),
      lastHit: this.lastHitBy,
      hits: this.hitLog.slice(-3),
      evolved: this.p.weapons.filter((w) => EVOLVED[w.id]).length,
      breath: !this.lastBreath,
      difficulty: this.diff ? this.diff.name : "夜行",
      difficultySub: this.diff ? this.diff.sub : "",
      mods: (this.mods || []).map((m) => ({ id: m.id, name: m.name, sub: m.sub, desc: m.desc })),
    };
  }

  openChest() {
    const p = this.p;
    const pool = [];
    for (const w of p.weapons) {
      const def = weaponDef(w.id);
      if (!def.evolved && w.lvl < def.max) pool.push({ kind: "weapon", id: w.id, lvl: w.lvl + 1 });
    }
    if (p.weapons.length < (this.modFlag ? this.modFlag.maxWeapons : 4)) for (const id in WEAPONS) if (!p.weapons.some((w) => w.id === id)) pool.push({ kind: "weapon", id, lvl: 1 });
    for (const id of OFFERABLE) {
      const lvl = p.passives[id] || 0;
      if (lvl >= (PASSIVES[id].max || 5)) continue;
      if (!p.passives[id] && Object.keys(p.passives).length >= 4) continue;
      pool.push({ kind: "passive", id, lvl: lvl + 1 });
    }
    if (pool.length) {
      const u = pool[Math.floor(this.r() * pool.length)];
      this.applyUpgradeDirect(u);
      this.banner = { text: "宝箱", sub: `获得 ${this.upgradeName(u)}`, t: 2.0, kind: "chest" };
    }
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.3 * this.healMul());
    this.fx("chest-open", p.x, p.y, {});
    this.sfx("chest");
  }

  applyUpgradeDirect(u) {
    const p = this.p;
    if (u.kind === "weapon") {
      const w = p.weapons.find((x) => x.id === u.id);
      if (w) w.lvl = u.lvl; else p.weapons.push({ id: u.id, lvl: 1, t: 0.2 });
    } else {
      p.passives[u.id] = (p.passives[u.id] || 0) + 1;
      this.recompute();
    }
  }

  upgradeName(u) {
    if (u.kind === "weapon") return `${weaponDef(u.id).name} ${u.lvl}`;
    if (u.kind === "passive") return `${PASSIVES[u.id].name} ${"ⅠⅡⅢⅣⅤ"[(u.lvl || 1) - 1]}`;
    return "进化";
  }

  // ------------------------------------------------------------ 特效 / 音效挂钩
  fx(name, x, y, o) {
    this.fxEvents.push({ name, x, y, o: o || {} });
    if (this.fxEvents.length > 40) this.fxEvents.shift();
  }
  sfx(name) { this.onSfx && this.onSfx(name); }
  onEnd;
  onSfx;

  crystalParts() {
    // 难度档只放大结算，不改局内掉率——难一档，同一夜换的结晶更多
    const m = (this.diff || DIFFICULTIES[0]).crystal || 1;
    return {
      xp: Math.floor((this.xp / 20 + (this.overflowXp || 0) / 20) * m),
      gold: Math.floor((this.gold / 60) * m),
      kill: Math.floor((this.kills / 60) * m),
      mult: m,
    };
  }

  crystals() {
    const c = this.crystalParts();
    return c.xp + c.gold + c.kill;
  }
}
