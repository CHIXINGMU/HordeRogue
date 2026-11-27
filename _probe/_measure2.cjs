const { spawn } = require("node:child_process");
const fs = require("node:fs");
const PORT = 9338, PROFILE = "E:\\H5\\HordeRogue\\_probe\\cdp-m2";
fs.rmSync(PROFILE, { recursive: true, force: true });
const chrome = spawn("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", [
  "--headless=new","--disable-gpu",`--remote-debugging-port=${PORT}`,`--user-data-dir=${PROFILE}`,
  "--window-size=500,900","http://127.0.0.1:8123/?screen=title"
], { stdio: "ignore" });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  let wsUrl;
  for (let i = 0; i < 80; i++) { try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    const p = l.find(t => t.type === "page" && t.url.includes("8123")); if (p) { wsUrl = p.webSocketDebuggerUrl; break; } } catch {} await sleep(250); }
  const ws = new WebSocket(wsUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
  const send = (m, p = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method: m, params: p })); return new Promise(r => pend.set(mid, r)); };
  await send("Runtime.enable"); await sleep(2500);
  const seed = `(() => {
    const k = "horderogue.save.v1"; const d = new Date(); const p = n => String(n).padStart(2,"0");
    const today = d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate());
    localStorage.setItem(k, JSON.stringify({ crystals: 42, upgrades: {}, best: { time: 312, kills: 842, level: 24 }, runs: 7,
      muted: false, difficulty: 1, unlocked: 2, bestByDiff: { 0:{time:312,kills:842,level:24},1:{time:268,kills:611,level:21} },
      history: [], daily: { [today]: { runs: 2, best: { time: 301, kills: 733, level: 23 } } },
      settings: { music:3, sfx:3, shake:1, flash:1, numbers:1 } }));
  })()`;
  await send("Runtime.evaluate", { expression: seed });
  await send("Page.reload"); await sleep(2500);
  const r = await send("Runtime.evaluate", { expression: `(() => {
    const s = document.querySelector("#screen-title");
    const st = document.querySelector("#stage");
    return { stageH: Math.round(st.getBoundingClientRect().height), stageW: Math.round(st.getBoundingClientRect().width),
      cssH: getComputedStyle(st).height, screenScroll: s.scrollHeight, screenClient: s.clientHeight,
      overflow: s.scrollHeight - s.clientHeight,
      bestText: document.querySelector("#best-line").innerText.replace(/\\s+/g," ").trim(),
      hintTop: Math.round(document.querySelector("#screen-title .hint").getBoundingClientRect().top),
      stageBottom: Math.round(st.getBoundingClientRect().bottom) };
  })()`, returnByValue: true });
  console.log(JSON.stringify(r.result.value, null, 1));
  ws.close(); chrome.kill(); await sleep(300); fs.rmSync(PROFILE, { recursive: true, force: true });
})();
