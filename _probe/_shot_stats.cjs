const { spawn } = require("node:child_process");
const fs = require("node:fs");
const PORT = 9336, PROFILE = "E:\\H5\\HordeRogue\\_probe\\cdp-shot";
fs.rmSync(PROFILE, { recursive: true, force: true });
const chrome = spawn("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", [
  "--headless=new","--disable-gpu","--hide-scrollbars",`--remote-debugging-port=${PORT}`,
  `--user-data-dir=${PROFILE}`,"--window-size=500,750","http://127.0.0.1:8123/?screen=title"
], { stdio: "ignore" });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  let wsUrl;
  for (let i = 0; i < 60; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const p = l.find(t => t.type === "page" && t.url.includes("8123")); if (p) { wsUrl = p.webSocketDebuggerUrl; break; } } catch {}
    await sleep(250);
  }
  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
  const send = (method, params = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method, params })); return new Promise(r => pend.set(mid, r)); };
  await send("Runtime.enable"); await sleep(600);
  // 造三局数据：两局夜行 + 一局长夜，今日挑战两局
  await send("Runtime.evaluate", { expression: `(() => {
    const k = "horderogue.save.v1";
    const d = new Date(); const p = (n) => String(n).padStart(2, "0");
    const today = d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
    const s = { crystals: 42, upgrades: {}, best: { time: 312, kills: 842, level: 24 }, runs: 7,
      muted: false, difficulty: 1, unlocked: 2,
      bestByDiff: { 0: { time: 312, kills: 842, level: 24 }, 1: { time: 268, kills: 611, level: 21 } },
      history: [{ diff: 1, time: 268, kills: 611, level: 21, kind: "dead", at: 1 }],
      daily: { [today]: { runs: 2, best: { time: 301, kills: 733, level: 23 } } },
      settings: { music: 3, sfx: 3, shake: 1, flash: 1, numbers: 1 } };
    localStorage.setItem(k, JSON.stringify(s));
  })()` });
  await send("Page.reload"); await sleep(1200);
  const shot = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync("E:\\H5\\HordeRogue\\_probe\\ui_title_stats.png", Buffer.from(shot.data, "base64"));
  // 再截结算页：起一局 → 直接置死
  await send("Page.navigate", { url: "http://127.0.0.1:8123/?daily=1&advance=60" }); await sleep(1800);
  await send("Runtime.evaluate", { expression: `(() => { const g = window.__game; g.p.iframe = 0; g.guards = 0; g.lastBreath = false; g.hurtPlayer(99999, "测试"); })()` });
  await sleep(1800);
  const shot2 = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync("E:\\H5\\HordeRogue\\_probe\\ui_end_stats.png", Buffer.from(shot2.data, "base64"));
  ws.close(); chrome.kill(); await sleep(300);
  fs.rmSync(PROFILE, { recursive: true, force: true });
  console.log("shots done");
})();
