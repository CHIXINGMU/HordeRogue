// 端到端交互检查：难度按钮循环、切档写存档、通关解锁。
// 依赖：本机装了 Chrome；node 22 自带 fetch 与 WebSocket。
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { rmSync } from "node:fs";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9334;
const BASE = "http://127.0.0.1:8123/";
const PROFILE = "E:\\H5\\HordeRogue\\_probe\\cdp-profile-diff";
rmSync(PROFILE, { recursive: true, force: true });

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${extra ? "  " + extra : ""}`); }
};

const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars",
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${PROFILE}`,
  "--window-size=500,750",
  BASE + "?screen=title",
], { stdio: "ignore" });

async function target() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await r.json();
      const page = list.find((t) => t.type === "page" && t.url.includes("127.0.0.1:8123"));
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error("找不到调试目标");
}

let id = 0;
const pending = new Map();
let ws;
function send(method, params = {}) {
  const mid = ++id;
  ws.send(JSON.stringify({ id: mid, method, params }));
  return new Promise((res, rej) => pending.set(mid, { res, rej }));
}
async function evaluate(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + " " + (r.exceptionDetails.exception?.description || ""));
  return r.result.value;
}
async function go(url, wait = 1800) {
  await send("Page.navigate", { url });
  await sleep(wait);
}

try {
  const wsUrl = await target();
  ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res } = pending.get(msg.id);
      pending.delete(msg.id);
      res(msg.result);
    }
  };
  await send("Runtime.enable");
  await sleep(800);

  // 1. 全新存档：只有一档，按钮上写着夜行与 1/3
  const fresh = await evaluate(`(() => {
    const b = document.querySelector("#btn-diff");
    return { text: b.textContent.replace(/\\s+/g, " ").trim(), cls: b.className,
             unlocked: JSON.parse(localStorage.getItem("horderogue.save.v1") || "{}").unlocked };
  })()`);
  ok("标题页有难度按钮", fresh.text.includes("难度") && fresh.text.includes("夜行"), JSON.stringify(fresh));
  ok("新存档只解锁 1 档（显示 1/3）", fresh.text.includes("1/3"), fresh.text);

  // 2. 只有一档时点击：只提示，不切换
  const single = await evaluate(`(() => {
    document.querySelector("#btn-diff").click();
    const t = document.querySelector("#toast");
    const b = document.querySelector("#btn-diff");
    return { text: b.textContent.replace(/\\s+/g, " ").trim(), toast: t.textContent, shown: t.classList.contains("show") };
  })()`);
  ok("单档点击仍停在夜行", single.text.includes("夜行"), single.text);
  ok("单档点击给出解锁提示", single.toast.includes("解锁"), single.toast);

  // 3. 手动解锁三档后：点击循环 夜行 → 长夜 → 无星 → 夜行
  await evaluate(`(() => {
    const k = "horderogue.save.v1";
    const s = JSON.parse(localStorage.getItem(k) || "{}");
    s.unlocked = 3; s.difficulty = 0;
    localStorage.setItem(k, JSON.stringify(s));
  })()`);
  await go(BASE + "?screen=title");
  const cycle = [];
  for (let i = 0; i < 3; i++) {
    cycle.push(await evaluate(`(() => {
      document.querySelector("#btn-diff").click();
      const s = JSON.parse(localStorage.getItem("horderogue.save.v1") || "{}");
      return { text: document.querySelector("#btn-diff").textContent.replace(/\\s+/g, " ").trim(), saved: s.difficulty };
    })()`));
  }
  ok("点一次切到长夜并落盘", cycle[0].text.includes("长夜") && cycle[0].saved === 1, JSON.stringify(cycle[0]));
  ok("点两次切到无星并落盘", cycle[1].text.includes("无星") && cycle[1].saved === 2, JSON.stringify(cycle[1]));
  ok("点三次回到夜行（循环）", cycle[2].text.includes("夜行") && cycle[2].saved === 0, JSON.stringify(cycle[2]));

  // 4. ?diff=2 直接开局，game 侧真的读到第三档
  await go(BASE + "?diff=2&advance=1", 2500);
  const d3 = await evaluate(`(() => {
    const g = window.__game;
    // 游戏已经跑了 1 秒左右，把时间曲线除掉才能看到纯难度倍率
    return { diff: g.diff.name, hp: g.timeMul().hp / (1 + g.time / 260), time: g.time };
  })()`);
  ok("?diff=2 开局难度为无星", d3.diff === "无星", JSON.stringify(d3));
  ok("无星敌人血量 ×1.55", Math.abs(d3.hp - 1.55) < 0.01, d3.hp);

  // 5. 通关解锁：清存档回单档，走真实 hitEnemy → kill → onEnd → showEnd 链路
  await evaluate(`localStorage.clear()`);
  await go(BASE + "?boss=1&advance=0.2", 2500);
  await evaluate(`(() => {
    const g = window.__game;
    const boss = g.enemies.find((e) => e.boss);
    boss.invuln = 0; boss.shield = 0;
    g.hitEnemy(boss, 99999, {});
  })()`);
  await sleep(2200);
  const win = await evaluate(`(() => {
    const g = window.__game;
    const s = JSON.parse(localStorage.getItem("horderogue.save.v1") || "{}");
    return {
      state: g.state, endKind: g.endKind,
      endHidden: document.querySelector("#screen-end").classList.contains("hidden"),
      sub: document.querySelector("#end-sub").textContent,
      note: document.querySelector("#end-note").textContent,
      unlocked: s.unlocked, diff: s.difficulty,
      bestByDiff: s.bestByDiff,
    };
  })()`);
  ok("夜王被打倒", win.endKind === "won", JSON.stringify({ state: win.state, endKind: win.endKind }));
  ok("结算屏弹出", win.endHidden === false);
  ok("结算标题/副标题带难度", win.sub.includes("【夜行】"), win.sub);
  ok("结算提示解锁长夜", win.note.includes("解锁难度") && win.note.includes("长夜"), win.note.slice(0, 120));
  ok("存档 unlocked 变成 2", win.unlocked === 2, win.unlocked);
  ok("分档最佳已记录", win.bestByDiff && win.bestByDiff["0"] && win.bestByDiff["0"].time > 0, JSON.stringify(win.bestByDiff));

  // 6. 回到标题页，难度按钮变成 2/3 且可切到长夜
  await evaluate(`document.querySelector("#btn-end-title").click()`);
  await sleep(400);
  const after = await evaluate(`(() => {
    const b = document.querySelector("#btn-diff");
    b.click();
    const s = JSON.parse(localStorage.getItem("horderogue.save.v1") || "{}");
    return { text: document.querySelector("#btn-diff").textContent.replace(/\\s+/g, " ").trim(), saved: s.difficulty, unlocked: s.unlocked };
  })()`);
  ok("通关后标题页显示 2/3", after.text.includes("2/3") || after.unlocked === 2, JSON.stringify(after));
  ok("通关后可切到长夜", after.text.includes("长夜") && after.saved === 1, JSON.stringify(after));
} catch (e) {
  fail++;
  console.log(`  FAIL 脚本异常: ${e.message}`);
} finally {
  try { ws?.close(); } catch {}
  chrome.kill();
  await sleep(300);
  try { rmSync(PROFILE, { recursive: true, force: true }); } catch {}
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
