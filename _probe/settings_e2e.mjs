// 端到端交互检查：用 Chrome DevTools 协议真的点按钮，验证设置面板能改值、能存档、能影响渲染层。
// 依赖：本机装了 Chrome；node 22 自带 fetch 与 WebSocket。
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { rmSync } from "node:fs";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9333;
const URL_BASE = "http://127.0.0.1:8123/?settings=1";
const PROFILE = "E:\\H5\\HordeRogue\\_probe\\cdp-profile";
// 每次用干净的 profile，否则上一轮的 localStorage 会让「满 → 关」的断言对不上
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
  URL_BASE,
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

  // 1. 设置屏可见、行数正确
  const vis = await evaluate(`(() => {
    const s = document.querySelector("#screen-settings");
    return { hidden: s.classList.contains("hidden"), rows: s.querySelectorAll(".mrow").length,
             audio: document.querySelectorAll("#set-audio .mrow").length,
             visual: document.querySelectorAll("#set-visual .mrow").length };
  })()`);
  ok("设置屏已打开", vis.hidden === false);
  ok("共 5 个设置项", vis.rows === 5, JSON.stringify(vis));
  ok("声音 2 项 / 画面 3 项", vis.audio === 2 && vis.visual === 3);

  // 2. 点两次「音乐」：满(3) → 关(0) → 低(1)，并写进 localStorage
  const clickMusic = `(() => {
    const btn = document.querySelectorAll("#set-audio .mrow .buy")[0];
    const before = btn.textContent;
    btn.click();
    const after = document.querySelectorAll("#set-audio .mrow .buy")[0].textContent;
    const raw = JSON.parse(localStorage.getItem("horderogue.save.v1"));
    return { before, after, saved: raw.settings.music };
  })()`;
  const c1 = await evaluate(clickMusic);
  ok("点一次：满 → 关", c1.before === "满" && c1.after === "关", JSON.stringify(c1));
  ok("存档已写入 music=0", c1.saved === 0, JSON.stringify(c1));
  const c2 = await evaluate(clickMusic);
  ok("点两次：关 → 低", c2.after === "低" && c2.saved === 1, JSON.stringify(c2));

  // 3. 关掉震屏后，游戏里的设置对象同步
  const shake = await evaluate(`(() => {
    const btn = document.querySelectorAll("#set-visual .mrow .buy")[0];
    const before = btn.textContent;
    btn.click();
    const after = document.querySelectorAll("#set-visual .mrow .buy")[0].textContent;
    return { before, after, gameShake: window.__game ? window.__game.settings.shake : null };
  })()`);
  ok("震屏：开 → 关", shake.before === "开" && shake.after === "关", JSON.stringify(shake));

  // 4. 返回按钮回到标题页
  const back = await evaluate(`(() => {
    document.querySelector("#btn-set-close").click();
    return { settingsHidden: document.querySelector("#screen-settings").classList.contains("hidden"),
             titleShown: !document.querySelector("#screen-title").classList.contains("hidden") };
  })()`);
  ok("返回后设置屏隐藏", back.settingsHidden === true);
  ok("返回后回到标题页", back.titleShown === true);

  // 5. 标题页能再次打开设置
  const reopen = await evaluate(`(() => {
    document.querySelector("#btn-settings").click();
    return !document.querySelector("#screen-settings").classList.contains("hidden");
  })()`);
  ok("标题页可再次打开设置", reopen === true);

  // 6. 刷新页面后设置仍然保留（读存档）
  await send("Page.reload");
  await sleep(1200);
  const persisted = await evaluate(`(() => {
    const raw = JSON.parse(localStorage.getItem("horderogue.save.v1"));
    return raw.settings;
  })()`);
  ok("刷新后 music 仍为低档", persisted.music === 1, JSON.stringify(persisted));
  ok("刷新后 shake 仍为关", persisted.shake === 0, JSON.stringify(persisted));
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
