// 端到端：每日挑战打完两局后，标题页三行战绩与存档里的流水/每日成绩是否对得上。
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { rmSync } from "node:fs";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9335;
const BASE = "http://127.0.0.1:8123/";
const PROFILE = "E:\\H5\\HordeRogue\\_probe\\cdp-profile-hist";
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
async function go(url, wait = 2000) {
  await send("Page.navigate", { url });
  await sleep(wait);
}
const TITLE = `(() => document.querySelector("#best-line").innerText.replace(/\\s+/g, " ").trim())()`;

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

  // 1. 全新存档：三行提示都在
  const fresh = await evaluate(TITLE);
  ok("新存档显示「还没有人…」", fresh.includes("还没有人从那片雾里回来"), fresh);
  ok("新存档显示当前难度无记录", fresh.includes("夜行 还没有记录"), fresh);
  ok("新存档显示今日未打", fresh.includes("今日挑战 还没打"), fresh);

  // 2. 每日挑战跑一局（快进 90 秒后主动死亡，确保有结算）
  await go(BASE + "?daily=1&advance=90", 1500);
  const killed = await evaluate(`(() => {
    const g = window.__game;
    if (g.state !== "play") return { state: g.state, skipped: true };
    g.p.iframe = 0; g.guards = 0; g.lastBreath = false;
    g.hurtPlayer(99999, "测试");
    return { state: g.state, daily: g.daily, time: Math.round(g.time) };
  })()`);
  ok("开局被标记为每日挑战", killed.daily === true, JSON.stringify(killed));
  await sleep(1600);
  const run1 = await evaluate(`(() => {
    const s = JSON.parse(localStorage.getItem("horderogue.save.v1") || "{}");
    const dk = Object.keys(s.daily || {});
    return { endHidden: document.querySelector("#screen-end").classList.contains("hidden"),
             note: document.querySelector("#end-note").innerText.replace(/\\s+/g, " ").trim(),
             days: dk, day: dk.length ? s.daily[dk[0]] : null,
             hist: (s.history || []).length, first: (s.history || [])[0] };
  })()`);
  ok("结算屏出现", run1.endHidden === false);
  ok("结算页显示今日第 1 次", run1.note.includes("今日挑战 第 1 次"), run1.note.slice(0, 160));
  ok("存档写入 1 天每日成绩", run1.days.length === 1 && run1.day.runs === 1, JSON.stringify(run1.days));
  ok("流水写入 1 条", run1.hist === 1, run1.hist);
  ok("流水带难度与结局", run1.first && run1.first.diff === 0 && run1.first.kind === "dead", JSON.stringify(run1.first));

  // 3. 回标题页：三行都该有数据
  await evaluate(`document.querySelector("#btn-end-title").click()`);
  await sleep(500);
  const t2 = await evaluate(TITLE);
  ok("标题页显示总计", /最佳 \d+:\d\d/.test(t2), t2);
  ok("标题页显示夜行最佳", t2.includes("夜行") && !t2.includes("还没有记录"), t2);
  ok("标题页显示今日 1 局", t2.includes("今日挑战 1 局"), t2);
  ok("标题页显示今日最好成绩", t2.includes("最好"), t2);

  // 4. 再打一局更差的：今日次数 +1，最佳不被覆盖
  await go(BASE + "?daily=1&advance=10", 1200);
  await evaluate(`(() => {
    const g = window.__game;
    g.p.iframe = 0; g.guards = 0; g.lastBreath = false;
    g.hurtPlayer(99999, "测试");
  })()`);
  await sleep(1600);
  const run2 = await evaluate(`(() => {
    const s = JSON.parse(localStorage.getItem("horderogue.save.v1") || "{}");
    const dk = Object.keys(s.daily || {});
    const day = s.daily[dk[0]];
    return { runs: day.runs, best: day.best.time, hist: (s.history || []).length,
             note: document.querySelector("#end-note").innerText.replace(/\\s+/g, " ").trim() };
  })()`);
  ok("今日挑战次数累加到 2", run2.runs === 2, run2.runs);
  ok("更差的一局不覆盖最佳", run2.best >= 90, run2.best);
  ok("流水累加到 2 条", run2.hist === 2, run2.hist);
  ok("结算页出现「最好」而不是「今日最佳」", run2.note.includes("今日挑战 第 2 次") && !run2.note.includes("今日最佳"), run2.note.slice(0, 160));

  // 5. 刷新后仍在
  await go(BASE + "?screen=title", 1600);
  const t3 = await evaluate(TITLE);
  ok("刷新后标题页仍显示今日 2 局", t3.includes("今日挑战 2 局"), t3);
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
