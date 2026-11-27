// 截结算页（带变体行）：node _probe/_shot_mods_end.cjs
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const PORT = 9347;
const PROFILE = "E:\\H5\\HordeRogue\\_probe\\cdp-shotmods";
fs.rmSync(PROFILE, { recursive: true, force: true });
const chrome = spawn("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", [
  "--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
  "--window-size=500,760", "http://127.0.0.1:8123/?mods=famine,lonestar&advance=40&boss=1&bosshp=1&seed=99",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  let url;
  for (let i = 0; i < 80 && !url; i++) {
    try {
      const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const p = l.find((t) => t.type === "page" && t.url.includes("8123"));
      if (p) url = p.webSocketDebuggerUrl;
    } catch {}
    if (!url) await sleep(250);
  }
  const ws = new WebSocket(url);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
  const send = (m, p = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method: m, params: p })); return new Promise((r) => pend.set(mid, r)); };
  await send("Page.enable"); await send("Runtime.enable");
  await sleep(1800);
  await send("Runtime.evaluate", {
    expression: `(() => {
      const g = window.__game;
      g.time = 540;
      for (let i = 0; i < 4; i++) g.update(1 / 60);
    })()`,
  });
  await sleep(1600);
  const dbg = await send("Runtime.evaluate", { expression: `(() => ({ state: window.__game.state, t: Math.round(window.__game.time), ek: window.__game.endKind, endHidden: document.querySelector("#screen-end").classList.contains("hidden") }))()`, returnByValue: true });
  console.log(JSON.stringify(dbg.result.value));
  const shot = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync("E:\\H5\\HordeRogue\\_probe\\ui_mods_end.png", Buffer.from(shot.data, "base64"));
  ws.close(); chrome.kill(); await sleep(300);
  fs.rmSync(PROFILE, { recursive: true, force: true });
  console.log("shot ok");
})().catch((e) => { console.error(e); chrome.kill(); process.exit(1); });
