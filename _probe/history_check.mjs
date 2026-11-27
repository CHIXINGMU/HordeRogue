// 战绩流水：recordRun 的写入、上限、每日成绩合并与裁剪、坏数据兜底。
// 跑法：node _probe\history_check.mjs
const mem = Object.create(null);
globalThis.localStorage = {
  getItem: (k) => (k in mem ? mem[k] : null),
  setItem: (k, v) => { mem[k] = String(v); },
  removeItem: (k) => { delete mem[k]; },
};

const { loadSave, saveSave, recordRun, MAX_HISTORY, MAX_DAILY_DAYS } = await import("../src/save.js");

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${extra !== undefined ? " → " + JSON.stringify(extra) : ""}`); }
};

console.log("== 空存档 ==");
const s0 = loadSave();
ok("history 是空数组", Array.isArray(s0.history) && s0.history.length === 0);
ok("daily 是空对象", s0.daily && typeof s0.daily === "object" && Object.keys(s0.daily).length === 0);

console.log("== 流水 ==");
const s = loadSave();
const r1 = recordRun(s, { diff: 1, time: 312.7, kills: 420, level: 22, kind: "dead" });
ok("记录被裁成整数", r1.time === 312 && r1.kills === 420 && r1.level === 22, r1);
ok("kind 保留", r1.kind === "dead");
ok("history 有新条目", s.history.length === 1 && s.history[0].time === 312);
ok("带时间戳", typeof r1.at === "number" && r1.at > 0);

recordRun(s, { diff: 0, time: 100, kills: 1, level: 3, kind: "won" });
ok("新记录在最前面", s.history[0].time === 100 && s.history[1].time === 312);

for (let i = 0; i < 30; i++) recordRun(s, { diff: 0, time: i, kills: 0, level: 1, kind: "dead" });
ok(`流水上限 ${MAX_HISTORY}`, s.history.length === MAX_HISTORY, s.history.length);
ok("丢弃的是最旧的（末尾不再有 312）", !s.history.some((r) => r.time === 312));

console.log("== 每日成绩 ==");
const d = loadSave();
recordRun(d, { time: 200, kills: 50, level: 10, kind: "dead", daily: true, date: "2026-11-24" });
ok("第一次写入 runs=1", d.daily["2026-11-24"].runs === 1);
ok("第一次就是当前最佳", d.daily["2026-11-24"].best.time === 200);

recordRun(d, { time: 150, kills: 40, level: 9, kind: "dead", daily: true, date: "2026-11-24" });
ok("第二次 runs=2", d.daily["2026-11-24"].runs === 2);
ok("更差的不覆盖最佳", d.daily["2026-11-24"].best.time === 200, d.daily["2026-11-24"].best);

recordRun(d, { time: 260, kills: 80, level: 14, kind: "won", daily: true, date: "2026-11-24" });
ok("更好的刷新最佳", d.daily["2026-11-24"].best.time === 260 && d.daily["2026-11-24"].best.kills === 80);

// 非每日局不写每日成绩
recordRun(d, { time: 500, kills: 999, level: 30, kind: "won", daily: false, date: "2026-11-24" });
ok("非每日局不污染每日成绩", d.daily["2026-11-24"].runs === 3 && d.daily["2026-11-24"].best.time === 260);

console.log("== 每日裁剪 ==");
const d2 = loadSave();
for (let i = 1; i <= 10; i++) {
  const day = `2026-11-${String(i).padStart(2, "0")}`;
  recordRun(d2, { time: i * 10, kills: 1, level: 1, kind: "dead", daily: true, date: day });
}
const days = Object.keys(d2.daily).sort();
ok(`只留最近 ${MAX_DAILY_DAYS} 天`, days.length === MAX_DAILY_DAYS, days);
ok("留下的是最近的", days[0] === "2026-11-04" && days[days.length - 1] === "2026-11-10", days);

console.log("== 坏数据兜底 ==");
saveSave({ history: "nope", daily: [1, 2, 3] });
const bad1 = loadSave();
ok("history 非数组回退为空", Array.isArray(bad1.history) && bad1.history.length === 0);
ok("daily 非对象回退为空", bad1.daily && typeof bad1.daily === "object" && Object.keys(bad1.daily).length === 0);

saveSave({ daily: { "bad-key": { runs: 1 }, "2026-01-01": { runs: "x", best: { time: "y" } } } });
const bad2 = loadSave();
ok("非法日期键被丢掉", !("bad-key" in bad2.daily), Object.keys(bad2.daily));
ok("runs/best 位数被清洗", bad2.daily["2026-01-01"].runs === 0 && bad2.daily["2026-01-01"].best.time === 0, bad2.daily);

saveSave({ history: [{ diff: 1, time: 10, kills: 2, level: 3, kind: "won", at: 1 }, null, "x"] });
const bad3 = loadSave();
ok("流水里的非对象项被过滤", bad3.history.length === 1 && bad3.history[0].time === 10, bad3.history);

console.log("== 往返 ==");
saveSave(d);
const rt = loadSave();
ok("每日成绩往返一致", rt.daily["2026-11-24"].runs === 3 && rt.daily["2026-11-24"].best.time === 260);
ok("流水往返一致", rt.history.length === d.history.length && rt.history[0].time === d.history[0].time);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
