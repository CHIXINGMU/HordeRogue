// 夜摊端到端：真浏览器里打开摊位、点商品、看金币与售出状态、离开。
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { rmSync } from "node:fs";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9334;
const URL_BASE = "http://127.0.0.1:8123/?advance=150&altar=stall";
const PROFILE = "E:\\H5\\HordeRogue\\_probe\\cdp-stall";
rmSync(PROFILE, { recursive: true, force: true });

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${extra ? "  " + extra : ""}`); }
};

const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars",
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
  "--window-size=500,750", URL_BASE,
], { stdio: "ignore" });

async function target() {
  for (let i = 0; i < 80; i++) {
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
const send = (method, params = {}) => {
  const mid = ++id;
  ws.send(JSON.stringify({ id: mid, method, params }));
  return new Promise((res) => pending.set(mid, res));
};
async function evaluate(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + " " + (r.exceptionDetails.exception?.description || ""));
  return r.result.value;
}

try {
  ws = new WebSocket(await target());
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg.result); pending.delete(msg.id); }
  };
  await send("Runtime.enable");

  // 等快进与摊位打开
  let ready = false;
  for (let i = 0; i < 40; i++) {
    ready = await evaluate(`!!(window.__game && window.__game.altar && window.__game.altar.id === "stall")`);
    if (ready) break;
    await sleep(250);
  }
  ok("夜摊已打开", ready === true);

  const before = await evaluate(`(() => {
    const g = window.__game;
    return { gold: g.gold, rows: document.querySelectorAll(".stall-row").length,
             title: document.querySelector("#altar-title").textContent,
             firstLabel: document.querySelector(".stall-row").textContent,
             firstCost: g.altar.items[0].cost, firstSold: g.altar.items[0].sold };
  })()`);
  ok("三件货渲染成三行", before.rows === 3, String(before.rows));
  ok("标题是夜摊", before.title.includes("夜"), before.title);
  ok("初始未售出", before.firstSold === false);

  // 点第一件
  const after = await evaluate(`(() => {
    const g = window.__game;
    const btn = document.querySelectorAll(".stall-row")[0];
    btn.click();
    return { gold: g.gold, sold: g.altar.items[0].sold, rows: document.querySelectorAll(".stall-row").length,
             soldClass: document.querySelectorAll(".stall-row")[0].className,
             text: document.querySelectorAll(".stall-row")[0].textContent };
  })()`);
  ok("买完金币减少", after.gold < before.gold, `${before.gold} -> ${after.gold}`);
  ok("状态标记为售出", after.sold === true);
  ok("行上出现售出样式", after.soldClass.includes("sold"), after.soldClass);
  ok("行文案变成售出", after.text.includes("售出"), after.text);
  ok("金币差额等于标价", before.gold - after.gold === before.firstCost, `${before.gold - after.gold} vs ${before.firstCost}`);

  // 再点同一行没反应
  const again = await evaluate(`(() => {
    const g = window.__game;
    const gold = g.gold;
    document.querySelectorAll(".stall-row")[0].click();
    return { gold: g.gold, same: gold === g.gold };
  })()`);
  ok("售出后再点不扣钱", again.same === true, JSON.stringify(again));

  // 离开
  const closed = await evaluate(`(() => {
    document.querySelector("#btn-altar-yes").click();
    const g = window.__game;
    return { state: g.state, altar: g.altar, screenHidden: document.querySelector("#screen-altar").classList.contains("hidden") };
  })()`);
  ok("离开后回到局内", closed.state === "play", closed.state);
  ok("摊位已关闭", closed.altar === null);
  ok("祭坛面板已隐藏", closed.screenHidden === true);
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
