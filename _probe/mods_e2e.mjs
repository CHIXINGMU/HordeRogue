// 夜之变体端到端：真浏览器里验证 ?mods= 入口、HUD 上的变体 chip、结算备注。
// 用法：node _probe/mods_e2e.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";

const PORT = 9346;
const PROFILE = "E:\\H5\\HordeRogue\\_probe\\cdp-mods";
const BASE = "http://127.0.0.1:8123/";
let pass = 0, fail = 0;
function ok(cond, msg, extra) {
  if (cond) { pass++; console.log("  PASS " + msg); }
  else { fail++; console.log("  FAIL " + msg + (extra !== undefined ? "  -> " + JSON.stringify(extra) : "")); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.rmSync(PROFILE, { recursive: true, force: true });

const chrome = spawn("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", [
  "--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
  "--window-size=500,900", BASE,
], { stdio: "ignore" });

let ws = null, id = 0;
const pend = new Map();
async function connect() {
  let url;
  for (let i = 0; i < 80 && !url; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const p = list.find((t) => t.type === "page" && t.url.includes("8123"));
      if (p) url = p.webSocketDebuggerUrl;
    } catch {}
    if (!url) await sleep(250);
  }
  ws = new WebSocket(url);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
  };
}
function send(method, params = {}) {
  const mid = ++id;
  ws.send(JSON.stringify({ id: mid, method, params }));
  return new Promise((r) => pend.set(mid, r));
}
async function nav(url) {
  await send("Page.navigate", { url });
  await sleep(1600);
}
async function evaluate(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + " " + (r.exceptionDetails.exception?.description || ""));
  return r.result.value;
}

(async () => {
  await connect();
  await send("Page.enable");
  await send("Runtime.enable");

  // 1. 强制两个变体
  await nav(BASE + "?mods=bloodmoon,dark&advance=30");
  const forced = await evaluate(`(() => {
    const g = window.__game;
    return {
      names: g.mods.map(m => m.name),
      ids: g.mods.map(m => m.id),
      enemyHp: g.modMul.enemyHp,
      vision: g.modMul.vision,
      chips: [...document.querySelectorAll("#hud-loadout .chip.mod")].map(e => e.textContent),
      state: g.state,
    };
  })()`);
  ok(forced.state === "play", "进了局内", forced.state);
  ok(forced.ids.join(",") === "bloodmoon,dark", "?mods= 指定的两个变体生效", forced.ids);
  ok(Math.abs(forced.enemyHp - 1.3) < 1e-9, "血月的敌人生命倍率生效", forced.enemyHp);
  ok(Math.abs(forced.vision - 0.75) < 1e-9, "无光的视野倍率生效", forced.vision);
  ok(forced.chips.length === 2, "HUD 上出现两个变体 chip", forced.chips);
  ok(forced.chips.join("") === "血月无光", "chip 文案是变体名", forced.chips);

  // 2. 不指定：随机抽 2 个
  await nav(BASE + "?advance=30&seed=424242");
  const auto = await evaluate(`(() => {
    const g = window.__game;
    return { n: g.mods.length, ids: g.mods.map(m => m.id), chips: document.querySelectorAll("#hud-loadout .chip.mod").length };
  })()`);
  ok(auto.n === 2, "不传 ?mods= 时随机抽 2 个", auto.n);
  ok(auto.chips === 2, "随机变体也上 HUD", auto.chips);

  // 3. 同 seed 复现同一组
  await nav(BASE + "?advance=30&seed=424242");
  const again = await evaluate(`window.__game.mods.map(m => m.id).join(",")`);
  ok(again === auto.ids.join(","), "同 seed 复现同一组变体", [auto.ids, again]);

  // 4. 非法 id 回退随机，不炸
  await nav(BASE + "?mods=nope,alsonope&advance=10");
  const bad = await evaluate(`(() => ({ n: window.__game.mods.length, state: window.__game.state }))()`);
  ok(bad.state === "play" && bad.n === 2, "非法 ?mods= 不崩、回退随机", bad);

  // 5. 结算页写出变体（直接跑一次结束态）
  await nav(BASE + "?mods=famine,lonestar&advance=40&bosshp=1&boss=1");
  const endNote = await evaluate(`(async () => {
    const g = window.__game;
    // 强制收束，走真实 onEnd -> showEnd
    g.time = 540;
    for (let i = 0; i < 4; i++) g.update(1 / 60);
    await new Promise(r => setTimeout(r, 1400));
    return {
      state: g.state,
      endKind: g.endKind,
      note: document.querySelector("#end-note").innerText.replace(/\\s+/g, " ").trim(),
      visible: !document.querySelector("#screen-end").classList.contains("hidden"),
    };
  })()`);
  ok(endNote.state === "won" && endNote.endKind === "dawn", "540s 触发天亮收束", [endNote.state, endNote.endKind]);
  ok(endNote.visible, "结算屏弹出");
  ok(/夜之变体/.test(endNote.note) && /饥荒/.test(endNote.note), "结算写明了本局变体", endNote.note.slice(0, 160));
  ok(/孤星/.test(endNote.note), "结算含第二个变体", endNote.note.slice(0, 160));

  console.log(`\n${pass} passed, ${fail} failed`);
  ws.close();
  chrome.kill();
  await sleep(300);
  fs.rmSync(PROFILE, { recursive: true, force: true });
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error("ERROR", e);
  chrome.kill();
  process.exit(1);
});
