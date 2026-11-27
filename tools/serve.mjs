// 极简静态服务器：只为本地跑 HordeRogue 用，无任何依赖。
// 用法： node tools/serve.mjs [端口]
// 浏览器打开： http://127.0.0.1:8123/
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const PORT = Number(process.argv[2] || 8123);
const HOST = process.argv[3] || "127.0.0.1";   // 想用手机玩就传 0.0.0.0
const OPEN = !process.argv.includes("--no-open");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    let rel = decodeURIComponent(url.pathname);
    if (rel.endsWith("/")) rel += "index.html";
    const abs = resolve(join(ROOT, normalize(rel)));
    // 防目录穿越：必须落在项目根目录内
    if (abs !== ROOT && !abs.startsWith(ROOT + sep)) {
      res.writeHead(403).end("forbidden");
      return;
    }
    const st = await stat(abs);
    if (st.isDirectory()) {
      res.writeHead(302, { Location: rel.replace(/\/?$/, "/") }).end();
      return;
    }
    const body = await readFile(abs);
    res.writeHead(200, {
      "Content-Type": MIME[extname(abs).toLowerCase()] || "application/octet-stream",
      "Content-Length": body.length,
      "Cache-Control": "no-cache",
    });
    res.end(body);
  } catch (err) {
    if (err && err.code === "ENOENT") res.writeHead(404).end("not found");
    else res.writeHead(500).end("server error");
  }
});

server.listen(PORT, HOST, () => {
  console.log(`HordeRogue 已启动： http://127.0.0.1:${PORT}/`);
  if (HOST !== "127.0.0.1") console.log(`手机同 Wi-Fi 访问： http://<本机内网IP>:${PORT}/`);
  console.log("按 Ctrl+C 停止。");
  if (OPEN) {
    const url = `http://127.0.0.1:${PORT}/`;
    const cmd = process.platform === "win32" ? ["cmd", ["/c", "start", "", url]]
      : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
    try { spawn(cmd[0], cmd[1], { stdio: "ignore", detached: true }).unref(); } catch { /* 打不开就算了 */ }
  }
});
