// DOM 层：标题/角色选择/局外强化/升级三选一/暂停/结算。中文都放这里（像素字体只有 ASCII）。
import { CHARACTERS, PASSIVES, weaponDef, META_UPGRADES, TIDE_LEN, TIDE_PERIOD, FRENZY_KILLS, DIFFICULTIES } from "./content.js";
import { saveSave, buy, defaultSettings, recordRun } from "./save.js";
import { HERO_SPRITES } from "./sprites.js";
import { spriteCanvas } from "./pixel.js";

const $ = (s) => document.querySelector(s);
const pad = (n) => String(n).padStart(2, "0");
const mmss = (t) => `${Math.floor(t / 60)}:${pad(Math.floor(t % 60))}`;

export const UI = {
  save: null,
  game: null,
  api: null,
  el: {},
  selected: null,
  loadoutSig: "",
  bannerT: 0,
  toastT: 0,
  endShown: false,
  setFrom: "title",

  init(game, save, api) {
    this.game = game;
    this.save = save;
    this.api = api;
    this.el = {
      title: $("#screen-title"),
      levelup: $("#screen-levelup"),
      pause: $("#screen-pause"),
      end: $("#screen-end"),
      altar: $("#screen-altar"),
      altarSub: $("#altar-sub"),
      altarBody: $("#altar-body"),
      altarTitle: $("#altar-title"),
      altarHint: $("#altar-hint"),
      offers: $("#offers"),
      chars: $("#char-list"),
      meta: $("#meta-panel"),
      crystals: $("#crystal-count"),
      best: $("#best-line"),
      banner: $("#banner"),
      toast: $("#toast"),
      loadout: $("#hud-loadout"),
      tideTag: $("#tide-tag"),
      charTag: $("#char-tag"),
      hud: $("#hud"),
      endTitle: $("#end-title"),
      endSub: $("#end-sub"),
      endStats: $("#end-stats"),
      endNote: $("#end-note"),
      pauseStats: $("#pause-stats"),
      muteBtn: $("#btn-mute"),
      nomuteBtn: $("#btn-nomute"),
      counts: $("#levelup-count"),
      reroll: $("#btn-reroll"),
      skip: $("#btn-skip"),
      daily: $("#btn-daily"),
      dailySub: $("#daily-sub"),
      diff: $("#btn-diff"),
      settings: $("#screen-settings"),
      setAudio: $("#set-audio"),
      setVisual: $("#set-visual"),
    };
    this.buildChars();
    this.refreshMeta();
    this.refreshDaily();
    $("#btn-start").addEventListener("click", () => this.api.start(this.selected || CHARACTERS[0].id));
    if (this.el.daily) this.el.daily.addEventListener("click", () => this.api.startDaily());
    if (this.el.diff) this.el.diff.addEventListener("click", () => this.cycleDifficulty());
    $("#btn-settings").addEventListener("click", () => this.openSettings("title"));
    $("#btn-pause-settings")?.addEventListener("click", () => this.openSettings("pause"));
    $("#btn-set-close").addEventListener("click", () => this.closeSettings());
    $("#btn-resume").addEventListener("click", () => this.api.resume());
    $("#btn-restart").addEventListener("click", () => this.api.restart());
    $("#btn-quit").addEventListener("click", () => this.api.toTitle());
    $("#btn-end-again").addEventListener("click", () => this.api.restart());
    $("#btn-end-title").addEventListener("click", () => this.api.toTitle());
    for (const b of [this.el.muteBtn, this.el.nomuteBtn]) {
      if (b) b.addEventListener("click", () => this.api.toggleMute());
    }
    $("#btn-altar-yes").addEventListener("click", () => this.altarAnswer(true));
    $("#btn-altar-no").addEventListener("click", () => this.altarAnswer(false));
    if (this.el.reroll) this.el.reroll.addEventListener("click", () => this.reroll());
    if (this.el.skip) this.el.skip.addEventListener("click", () => this.skipPick());
    window.addEventListener("keydown", (e) => {
      if (this.game.state === "levelup") {
        const i = "123".indexOf(e.key);
        if (i >= 0 && this.game.offers[i]) { e.preventDefault(); this.pick(i); }
        const rk = e.key.toLowerCase();
        if (rk === "r") { e.preventDefault(); this.reroll(); }
        else if (rk === "s") { e.preventDefault(); this.skipPick(); }
      }
      if (this.game.state === "altar") {
        const k = e.key.toLowerCase();
        if (k === "y" || e.key === "Enter") { e.preventDefault(); this.altarAnswer(true); }
        if (k === "n" || e.key === "Escape") { e.preventDefault(); this.altarAnswer(false); }
      }
      if (e.key === "Escape" && this.game.state === "play") this.api.pause();
      else if (e.key === "Escape" && this.game.state === "paused") this.api.resume();
    });
  },

  buildChars() {
    this.el.chars.innerHTML = "";
    for (const c of CHARACTERS) {
      const d = document.createElement("button");
      d.className = "char";
      d.dataset.id = c.id;
      const ico = document.createElement("span");
      ico.className = "ico";
      const frames = HERO_SPRITES[c.id];
      if (frames) ico.appendChild(spriteCanvas(frames[0], 1));
      const body = document.createElement("span");
      body.innerHTML = `
        <span class="cn">${c.name}<em>${c.title}</em></span>
        <span class="cd">${c.desc}</span>`;
      const w = document.createElement("span");
      w.className = "cw";
      w.textContent = weaponDef(c.weapon).name;
      d.append(ico, body, w);
      d.title = `${c.name}：${c.desc}`;
      d.addEventListener("click", () => {
        this.selected = c.id;
        for (const el of this.el.chars.children) el.classList.toggle("on", el.dataset.id === c.id);
      });
      this.el.chars.appendChild(d);
      if (!this.selected || c.id === CHARACTERS[0].id) {
        if (!this.selected) { d.classList.add("on"); this.selected = c.id; }
      }
      if (this.selected === c.id) d.classList.add("on");
    }
  },

  refreshMeta() {
    const s = this.save;
    if (this.el.crystals) this.el.crystals.textContent = String(s.crystals);
    if (this.el.best) {
      const b = s.best;
      const bd = s.bestByDiff || {};
      const dIdx = Math.max(0, Math.min(DIFFICULTIES.length - 1, s.difficulty || 0));
      const cd = DIFFICULTIES[dIdx];
      const lines = [];
      lines.push(b && b.time
        ? `最佳 <b>${mmss(b.time)}</b> · ${b.kills} 杀 · LV ${b.level} · ${s.runs || 0} 局`
        : "还没有人从那片雾里回来");
      const cb = bd[dIdx];
      const info = this.api && this.api.dailyInfo ? this.api.dailyInfo() : null;
      const day = info ? (s.daily || {})[info.date] : null;
      const diffPart = cb && cb.time ? `${cd.name} <b>${mmss(cb.time)}</b>` : `${cd.name} 还没有记录`;
      const dayPart = day && day.runs
        ? `今日挑战 ${day.runs} 局 · 最好 <b>${mmss(day.best ? day.best.time : 0)}</b>`
        : "今日挑战 还没打";
      lines.push(`${diffPart} · ${dayPart}`);
      this.el.best.innerHTML = lines.join("<br>");
    }
    if (!this.el.meta) return;
    this.el.meta.innerHTML = "";
    for (const up of META_UPGRADES) {
      const cur = s.upgrades[up.id] || 0;
      const maxed = cur >= up.max;
      const cost = maxed ? 0 : up.cost(cur);
      const row = document.createElement("div");
      row.className = "mrow";
      const nm = document.createElement("span");
      nm.className = "mn";
      nm.innerHTML = `${up.name}<i>${up.desc}</i><b>${cur}/${up.max}</b>`;
      const btn = document.createElement("button");
      btn.className = "buy";
      btn.textContent = maxed ? "满" : `◆${cost}`;
      btn.disabled = maxed || s.crystals < cost;
      btn.addEventListener("click", () => {
        if (buy(s, up.id, up)) {
          saveSave(s);
          this.refreshMeta();
          this.toast(`${up.name} 强化完成`);
        }
      });
      row.append(nm, btn);
      this.el.meta.appendChild(row);
    }
  },

  hideScreens() {
    for (const k of ["title", "levelup", "pause", "end", "altar", "settings"]) this.el[k]?.classList.add("hidden");
  },

  showTitle() {
    this.hideScreens();
    this.endShown = false;
    this.el.title.classList.remove("hidden");
    this.el.hud.classList.add("hidden");
    this.el.banner.classList.remove("show");
    this.refreshMeta();
    this.refreshDaily();
    this.refreshDifficulty();
  },

  // 每日挑战按钮上的小字：日期 · 今日角色
  refreshDaily() {
    if (!this.el.dailySub || !this.api || !this.api.dailyInfo) return;
    const d = this.api.dailyInfo();
    this.el.dailySub.textContent = `${d.date} · ${d.charName}`;
  },

  // 难度按钮：只在已解锁的档位之间循环
  refreshDifficulty() {
    if (!this.el.diff) return;
    const d = Math.max(0, Math.min(this.save.unlocked - 1, this.save.difficulty || 0));
    const def = DIFFICULTIES[d];
    const maxed = (this.save.unlocked || 1) >= DIFFICULTIES.length;
    this.el.diff.innerHTML = `难度 · <b>${def.name}</b>${maxed ? "" : `<span class="unlock-n">${this.save.unlocked}/${DIFFICULTIES.length}</span>`}`;
  },

  cycleDifficulty() {
    const n = Math.max(1, Math.min(DIFFICULTIES.length, this.save.unlocked || 1));
    if (n <= 1) {
      this.toast("打赢「夜行」里的夜王，才解锁下一档");
      return;
    }
    this.save.difficulty = ((this.save.difficulty || 0) + 1) % n;
    saveSave(this.save);
    this.refreshDifficulty();
    this.toast(`难度 · ${DIFFICULTIES[this.save.difficulty].name}`);
  },

  showPlay() {
    this.hideScreens();
    this.el.hud.classList.remove("hidden");
  },

  // ------------------------------------------------------------ 设置
  openSettings(from) {
    this.setFrom = from || "title";
    this.hideScreens();
    this.el.settings.classList.remove("hidden");
    this.refreshSettings();
  },

  closeSettings() {
    if (this.setFrom === "pause" && this.game.state === "paused") this.showPause();
    else this.showTitle();
  },

  refreshSettings() {
    const s = this.save.settings || defaultSettings();
    const vol = ["关", "低", "中", "满"];
    const onoff = ["关", "开"];
    const make = (host, defs) => {
      if (!host) return;
      host.innerHTML = "";
      for (const [key, label, opts] of defs) {
        const row = document.createElement("div");
        row.className = "mrow";
        const nm = document.createElement("span");
        nm.className = "mn";
        nm.textContent = label;
        const btn = document.createElement("button");
        btn.className = "buy";
        const cur = Math.max(0, Math.min(opts.length - 1, s[key] | 0));
        btn.textContent = opts[cur];
        btn.addEventListener("click", () => {
          s[key] = (cur + 1) % opts.length;
          saveSave(this.save);
          if (this.api.applySettings) this.api.applySettings();
          this.refreshSettings();
        });
        row.append(nm, btn);
        host.appendChild(row);
      }
    };
    make(this.el.setAudio, [["music", "音乐", vol], ["sfx", "音效", vol]]);
    make(this.el.setVisual, [["shake", "震屏", onoff], ["flash", "受击闪屏", onoff], ["numbers", "伤害数字", onoff]]);
  },

  showLevelUp() {
    const g = this.game;
    this.hideScreens();
    this.el.levelup.classList.remove("hidden");
    const icons = { weapon: "武器", passive: "被动", evo: "进化" };
    const cls = { weapon: "new", passive: "pas", evo: "evo" };
    this.el.offers.innerHTML = "";
    g.offers.forEach((o, i) => {
      const d = document.createElement("button");
      d.className = "offer" + (o.kind === "evo" ? " evo" : "");
      d.innerHTML = `
        <span class="k">${i + 1}</span>
        <span class="kind ${cls[o.kind] || "up"}">${icons[o.kind] || ""}</span>
        <span class="nm">${o.name}${o.tag ? `<small>${o.tag}</small>` : ""}</span>
        <span class="ds">${o.desc}</span>${o.hint ? `<span class="hint2">${o.hint}</span>` : ""}`;
      d.addEventListener("click", () => this.pick(i));
      this.el.offers.appendChild(d);
    });
    if (this.el.counts) {
      this.el.counts.textContent = `等级 ${g.level} · 还有 ${Math.max(1, g.pending)} 次选择`;
    }
    this.refreshLevelupActions();
  },

  // 重掷/跳过的可用状态跟着 game 走（次数、是否还在选卡）
  refreshLevelupActions() {
    const g = this.game;
    if (this.el.reroll) {
      const n = g.rerolls || 0;
      this.el.reroll.disabled = n <= 0;
      this.el.reroll.innerHTML = n > 0 ? `重掷 <b>×${n}</b>` : "重掷 <b>已用尽</b>";
    }
    if (this.el.skip) this.el.skip.disabled = false;
  },

  reroll() {
    const g = this.game;
    if (g.state !== "levelup") return;
    if (!g.rerollOffers()) { this.toast("重掷已经用完了"); return; }
    this.showLevelUp();
  },

  skipPick() {
    const g = this.game;
    if (g.state !== "levelup") return;
    g.skipOffer();
    if (g.state === "levelup") this.showLevelUp();
    else this.showPlay();
  },

  /** 祭坛：每局随机事件点，二选一。 */
  showAltar(g) {
    const a = g.altar;
    if (!a) return;
    this.hideScreens();
    this.el.altar.classList.remove("hidden");
    if (a.id === "stall") { this.renderStall(g); return; }
    if (this.el.altarTitle) this.el.altarTitle.textContent = "祭 坛";
    if (this.el.altarHint) this.el.altarHint.textContent = "Y / N";
    const p = g.p;
    const payHp = Math.round(p.maxHp * 0.3);
    const canHp = p.hp > payHp + 1;
    const payXp = Math.floor(g.xp * 0.5);
    const best = p.weapons.find((w) => w.lvl < 5) || p.weapons[0];
    const T = {
      blood: {
        sub: "石台在等一滴血",
        body: `你把手按上去，石面立刻吸住。 <span class="ac">代价：${payHp} 点生命</span>`
          + `<br><span class="ag">收益：本局伤害 +15%</span>`
          + (canHp ? "" : `<br><span class="ac">你的血不够了。</span>`),
        ok: canHp,
      },
      temper: {
        sub: "把学到的东西熔掉",
        body: `火光从台心升起，烧的是你的经验。 <span class="ac">代价：${payXp} 点经验</span>`
          + `<br><span class="ag">收益：${best ? g.upgradeName({ kind: "weapon", id: best.id, lvl: Math.min(5, best.lvl + 1) }) : "一把武器 +1 级"}</span>`,
        ok: true,
      },
      trial: {
        sub: "它在笑",
        body: `石台裂开，土里有东西在往上爬。 <span class="ac">代价：一群守墓者（含一只精英）</span>`
          + `<br><span class="ag">收益：无 —— 就是打</span>`,
        ok: true,
      },
    };
    const t = T[a.id] || T.blood;
    this.el.altarSub.textContent = t.sub;
    this.el.altarBody.innerHTML = t.body;
    const yes = $("#btn-altar-yes");
    yes.disabled = !t.ok;
    yes.textContent = t.ok ? "接受" : "血不够";
    const no = $("#btn-altar-no");
    if (no) no.style.display = "";
  },

  // 夜摊：金币足够才点亮，买过的划掉并标「售出」
  renderStall(g) {
    const a = g.altar;
    if (this.el.altarTitle) this.el.altarTitle.textContent = "夜 摊";
    if (this.el.altarHint) this.el.altarHint.textContent = "点商品买下 · 离开后这家就收摊了";
    this.el.altarSub.textContent = `金币 ${g.gold} · 天亮前只此一夜`;
    this.el.altarBody.innerHTML = "";
    const list = document.createElement("div");
    list.className = "stall-list";
    a.items.forEach((it, i) => {
      const row = document.createElement("button");
      row.className = "stall-row" + (it.sold ? " sold" : "");
      const afford = !it.sold && g.gold >= it.cost;
      row.disabled = !afford;
      row.innerHTML = `<span class="sn">${it.name}</span><span class="sd">${it.desc}</span>`
        + `<span class="sc">${it.sold ? "售出" : it.cost + " 金"}</span>`;
      row.addEventListener("click", () => {
        if (!g.buyStall(i)) return;
        this.renderStall(g);
      });
      list.appendChild(row);
    });
    this.el.altarBody.appendChild(list);
    const yes = $("#btn-altar-yes");
    yes.disabled = false;
    yes.textContent = "离开";
    const no = $("#btn-altar-no");
    if (no) no.style.display = "none";
  },

  altarAnswer(accept) {
    const g = this.game;
    if (g.state !== "altar") return;
    if (g.altar && g.altar.id === "stall") {
      g.closeStall();
      this.el.altar.classList.add("hidden");
      this.altarShown = false;
      this.showPlay();
      return;
    }
    if (accept && $("#btn-altar-yes").disabled) return;
    g.resolveAltar(accept);
    this.el.altar.classList.add("hidden");
    this.altarShown = false;
    this.showPlay();
  },

  pick(i) {
    const g = this.game;
    const u = g.offers[i];
    if (!u) return;
    g.applyUpgrade(u);
    if (g.state === "levelup") this.showLevelUp();
    else this.showPlay();
  },

  showPause() {
    this.hideScreens();
    this.el.pause.classList.remove("hidden");
    const g = this.game;
    this.el.pauseStats.innerHTML = `
      <div><b>${mmss(g.time)}</b><span>存活</span></div>
      <div><b>${g.kills}</b><span>击杀</span></div>
      <div><b>${g.level}</b><span>等级</span></div>
      <div><b>${g.dmgDealt.toFixed(0)}</b><span>总伤害</span></div>`;
    this.syncMute();
  },

  showEnd(won, kind) {
    const g = this.game;
    if (this.endShown) return;
    this.endShown = true;
    const k = kind || (won ? "won" : "dead");
    const sum = g.summary ? g.summary() : null;
    const boss = g.enemies.find((e) => e.boss);
    const bossPct = boss ? Math.max(0, Math.round((boss.hp / boss.maxHp) * 100)) : 0;
    const earned = g.crystals();
    this.save.crystals += earned;
    this.save.runs = (this.save.runs || 0) + 1;
    if (!this.save.best || g.time > this.save.best.time) {
      this.save.best = { time: Math.floor(g.time), kills: g.kills, level: g.level };
    }
    // 分档最佳 + 通关解锁下一档（只认「夜王倒下」，天亮平局不算）
    const bd = this.save.bestByDiff || (this.save.bestByDiff = {});
    const prev = bd[g.difficulty || 0];
    if (!prev || g.time > prev.time) bd[g.difficulty || 0] = { time: Math.floor(g.time), kills: g.kills, level: g.level };
    let unlockMsg = "";
    if (k === "won") {
      const cur = this.save.unlocked || 1;
      if (cur < DIFFICULTIES.length && (g.difficulty || 0) + 1 >= cur) {
        this.save.unlocked = cur + 1;
        unlockMsg = `<br><b class="gold">解锁难度：${DIFFICULTIES[this.save.unlocked - 1].name}</b> — ${DIFFICULTIES[this.save.unlocked - 1].sub}`;
      }
    }
    // 流水与每日成绩：先落记录，再算「今日第几次 / 有没有刷新」的文案
    const info = this.api && this.api.dailyInfo ? this.api.dailyInfo() : null;
    let rec = null;
    try {
      rec = recordRun(this.save, {
        diff: g.difficulty || 0, time: g.time, kills: g.kills, level: g.level, kind: k,
        daily: !!g.daily, date: info ? info.date : null,
      });
    } catch { /* 隐私模式下写失败不影响结算 */ }
    saveSave(this.save);
    this.hideScreens();
    this.el.end.classList.remove("hidden");
    this.el.hud.classList.add("hidden");
    this.el.endTitle.textContent = k === "won" ? "夜王倒下" : k === "dawn" ? "天亮了" : "你倒在夜里";
    this.el.endSub.textContent =
      (sum ? `【${sum.difficulty}】` : "") +
      (k === "won" ? "天快亮了，这一夜归你。"
        : k === "dawn" ? `夜王还站着（剩 ${bossPct}%），但夜已经结束。`
          : `致命一击：${sum ? sum.lastHit : "未知"}`);
    this.el.endStats.innerHTML = `
      <div><b class="gold">${mmss(g.time)}</b><span>存活</span></div>
      <div><b>${g.kills}</b><span>击杀</span></div>
      <div><b>${g.level}</b><span>等级</span></div>
      <div><b class="blood">${Math.round(g.dmgDealt)}</b><span>总伤害</span></div>
      <div><b>${sum ? sum.evolved : 0}</b><span>进化武器</span></div>
      <div><b>${sum && sum.rows[0] ? sum.rows[0].name : "—"}</b><span>主要输出</span></div>`;
    const cp = g.crystalParts();
    const goldC = cp.gold ? ` · 拾金 ${cp.gold}` : "";
    let note = `带回 <b>◆ ${earned}</b> 结晶（经验 ${cp.xp} · 击杀 ${cp.kill}${goldC}）　现有 <b>◆ ${this.save.crystals}</b>`;
    if (sum && cp.mult && cp.mult !== 1) note += `　难度 <b>${sum.difficulty}</b> ×${cp.mult}`;
    if (unlockMsg) note += unlockMsg;
    if (g.seed != null) note += `<br>种子 <b>${g.seed}</b>${g.seed === this.api?.dailyInfo?.().seed ? "（每日挑战）" : ""}`;
    if (g.daily && info && this.save.daily && this.save.daily[info.date] && rec) {
      const day = this.save.daily[info.date];
      const isBest = day.best && day.best.time === rec.time;
      note += `<br>今日挑战 第 <b>${day.runs}</b> 次 · ${isBest ? "<b class=\"gold\">今日最佳</b>" : `最好 ${mmss(day.best.time)}`}`;
    }
    if (sum) {
      if (sum.mods && sum.mods.length) note += `<br>夜之变体：${sum.mods.map((m) => `<b>${m.name}</b>（${m.desc}）`).join(" · ")}`;
      if (sum.rows.length) note += `<br>输出：${sum.rows.map((r) => `${r.name} ${r.pct}%`).join(" · ")}`;
      if (k === "dead" && sum.hits.length) note += `<br>最后命中：${sum.hits.join(" / ")}`;
      if (sum.regions.length) note += `<br>足迹：${sum.regions.map((r) => `${r.name} ${mmss(r.t)}`).join(" · ")}`;
    }
    this.el.endNote.innerHTML = note;
    this.refreshMeta();
  },

  syncMute() {
    const m = !!this.save.muted;
    const label = m ? "音效：关" : "音效：开";
    if (this.el.muteBtn) this.el.muteBtn.textContent = label;
    if (this.el.nomuteBtn) this.el.nomuteBtn.textContent = label;
  },

  setBanner(text, sub, kind, accent) {
    const b = this.el.banner;
    b.className = "show " + (kind || "");
    b.innerHTML = `<div class="b1">${text}</div>${sub ? `<div class="b2">${sub}</div>` : ""}`;
    const b1 = b.querySelector(".b1");
    if (b1) b1.style.color = accent || "";
    this.bannerT = 2.3;
  },

  toast(text) {
    const t = this.el.toast;
    t.innerHTML = `<span>${text}</span>`;
    t.classList.add("show");
    this.toastT = 1.9;
  },

  tick(dt) {
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) this.el.toast.classList.remove("show");
    }
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) this.el.banner.classList.remove("show");
    }
  },

  syncHud() {
    const g = this.game;
    const playing = g.state === "play" || g.state === "levelup";
    if (!playing) {
      if (this.el.tideTag) this.el.tideTag.textContent = "";
      return;
    }
    const tide = g.tideActive();
    const bossAlive = g.bossSpawned && !g.bossDead;
    const parts = [];
    if (g.dawn) parts.push(`<b class="dawn">天将亮</b>`);
    if (g.frenzy > 0) parts.push(`<b class="frz">狂怒 ${g.frenzy.toFixed(1)}s</b>`);
    else if (bossAlive) {
      const b = g.enemies.find((e) => e.boss);
      const st = b ? (b.stage || 1) : 1;
      const tot = (g.bossTotems || []).length;
      parts.push(`<b class="tide">夜王 ${"ⅠⅡⅢ"[st - 1] || "Ⅲ"}${tot ? ` · 图腾 ${tot}` : ""}</b>`);
    }
    else if (tide) parts.push(`<b class="tide">血潮 · 屠戮 ${g.tideKills}/${FRENZY_KILLS}</b>`);
    else {
      const period = TIDE_PERIOD;
      const inTide = g.time % period;
      const toTide = inTide < period - TIDE_LEN ? (period - TIDE_LEN) - inTide : 0;
      parts.push(`<span class="dim">血潮 ${Math.ceil(toTide)}s</span>`);
    }
    this.el.tideTag.innerHTML = parts.join("");

    if (this.el.charTag) {
      const c = CHARACTERS.find((x) => x.id === g.charId);
      const title = c ? c.title : "";
      this.el.charTag.innerHTML = `${c ? c.name : g.charId}<small>${title}</small>`;
    }

    const sig = g.p.weapons.map((w) => w.id + w.lvl).join(",") + "|" + JSON.stringify(g.p.passives);
    if (sig !== this.loadoutSig) {
      this.loadoutSig = sig;
      // 变体放在最前：这局的规则和默认不一样，得一直看得见
      const chips = (g.mods || []).map((m) => `<span class="chip mod" title="${m.desc}">${m.name}</span>`);
      for (const w of g.p.weapons) {
        const d = weaponDef(w.id);
        chips.push(`<span class="chip${d.evolved ? " evo" : ""}">${d.name}<b>${d.evolved ? "★" : w.lvl}</b></span>`);
      }
      for (const [k, v] of Object.entries(g.p.passives)) {
        chips.push(`<span class="chip">${PASSIVES[k]?.name || k}<b>${v}</b></span>`);
      }
      this.el.loadout.innerHTML = chips.join("");
    }
  },
};
