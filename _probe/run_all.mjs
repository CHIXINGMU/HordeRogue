// 一把跑完所有纯 Node 测试（不含需要浏览器的 *_e2e）：
//   node _probe/run_all.mjs   或   npm run check
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";

const SRC = readdirSync("src").filter((f) => f.endsWith(".js")).map((f) => `src/${f}`);
const UNIT = [
  "v11_unit",       // v1.1 天亮 / 三段图腾 / 最后喘息 / 归因
  "seed_check",     // 种子确定性
  "diff_check",     // 难度档倍率与解锁
  "stall_check",    // 夜摊买卖
  "history_check",  // 战绩与每日挑战
  "settings_check", // 设置存取与音量档
  "mods_check",     // 夜之变体
  "ui_wire_check",  // DOM id 与代码引用一致
  "render_smoke",   // 渲染四个场景不崩
];

let bad = 0;

console.log("== 语法检查 ==");
for (const f of SRC) {
  const r = spawnSync(process.execPath, ["--check", f], { encoding: "utf8" });
  if (r.status !== 0) {
    bad++;
    console.log(`FAIL ${f}\n${r.stderr}`);
  }
}
if (!bad) console.log(`OK  ${SRC.length} 个源文件`);

console.log("\n== 单元测试 ==");
for (const name of UNIT) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [`_probe/${name}.mjs`], { encoding: "utf8" });
  const ms = Date.now() - t0;
  const tail = (r.stdout || "").trim().split("\n").pop() || "";
  const ok = r.status === 0;
  if (!ok) bad++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(14)} ${tail}  (${ms}ms)`);
  if (!ok) console.log(r.stdout, r.stderr);
}

console.log(bad ? `\n${bad} 项失败` : "\n全部通过");
process.exit(bad ? 1 : 0);
