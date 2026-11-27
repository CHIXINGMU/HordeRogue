// 接线检查：ui.js / main.js 里 $("#xxx") 引用的元素必须在 index.html 里存在。
// 防止改了 HTML 结构后静默 null 报错（例如新加的设置屏）。
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const files = ["../src/ui.js", "../src/main.js"];
const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${extra ? "  " + extra : ""}`); }
};

ok(`index.html 共 ${ids.size} 个 id`, ids.size > 20);

for (const f of files) {
  const src = readFileSync(new URL(f, import.meta.url), "utf8");
  const refs = new Set([
    ...[...src.matchAll(/\$\("#([A-Za-z0-9_-]+)"\)/g)].map((m) => m[1]),
    ...[...src.matchAll(/getElementById\("([A-Za-z0-9_-]+)"\)/g)].map((m) => m[1]),
    ...[...src.matchAll(/querySelector\("#([A-Za-z0-9_-]+)"\)/g)].map((m) => m[1]),
  ]);
  const missing = [...refs].filter((id) => !ids.has(id));
  ok(`${f} 的 ${refs.size} 个 id 引用都存在`, missing.length === 0, missing.join(", "));
}

// 设置屏的关键元素必须齐全
for (const id of ["screen-settings", "btn-settings", "btn-set-close", "set-audio", "set-visual"]) {
  ok(`设置屏需要 #${id}`, ids.has(id));
}
// 设置屏不该和标题页同时出现：ui.js 的 hideScreens 必须包含 settings
const ui = readFileSync(new URL("../src/ui.js", import.meta.url), "utf8");
ok("hideScreens 覆盖 settings", /hideScreens\s*\(\)\s*\{[^}]*"settings"/.test(ui));
ok("title 屏有每日挑战按钮", ids.has("btn-daily") && ids.has("daily-sub"));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
