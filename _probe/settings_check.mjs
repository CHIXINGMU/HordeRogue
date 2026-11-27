// 设置项单元断言：默认值、存档合并、音量档位换算。
// 用内存版 localStorage，node 里也能跑 save.js。
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
  clear: () => mem.clear(),
};

const { loadSave, saveSave, defaultSettings, volOf } = await import("../src/save.js");

let pass = 0, fail = 0;
function ok(name, cond, extra = "") {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${extra ? "  " + extra : ""}`); }
}
const near = (a, b) => Math.abs(a - b) < 1e-9;

// 1. 空存档带默认设置
mem.clear();
let s = loadSave();
ok("默认设置齐全", ["music", "sfx", "shake", "flash", "numbers"].every((k) => typeof s.settings[k] === "number"), JSON.stringify(s.settings));
ok("默认音量满档", s.settings.music === 3 && s.settings.sfx === 3);
ok("默认开关全开", s.settings.shake === 1 && s.settings.flash === 1 && s.settings.numbers === 1);

// 2. 老存档（没有 settings 字段）合并出默认值
mem.clear();
mem.set("horderogue.save.v1", JSON.stringify({ crystals: 42, runs: 7, best: { time: 100 } }));
s = loadSave();
ok("老存档保留结晶", s.crystals === 42);
ok("老存档补默认设置", s.settings.sfx === 3 && s.settings.shake === 1);
ok("老存档补默认 best", s.best.time === 100 && s.best.kills === 0);

// 3. 部分设置只覆盖对应键
mem.clear();
mem.set("horderogue.save.v1", JSON.stringify({ settings: { music: 1, shake: 0 } }));
s = loadSave();
ok("覆盖 music", s.settings.music === 1);
ok("未覆盖 sfx 仍默认", s.settings.sfx === 3);
ok("覆盖 shake=0 生效", s.settings.shake === 0);

// 4. 存档往返
mem.clear();
s = loadSave();
s.settings.numbers = 0;
s.settings.music = 2;
saveSave(s);
const s2 = loadSave();
ok("设置可往返", s2.settings.numbers === 0 && s2.settings.music === 2);

// 5. 坏 JSON 不崩
mem.clear();
mem.set("horderogue.save.v1", "{oops");
s = loadSave();
ok("坏存档回退默认", s.settings.sfx === 3);

// 6. volOf 边界
ok("volOf(0)=0", near(volOf(0), 0));
ok("volOf(1)=1/3", near(volOf(1), 1 / 3));
ok("volOf(3)=1", near(volOf(3), 1));
ok("volOf(9) 夹到 1", near(volOf(9), 1));
ok("volOf(-2) 夹到 0", near(volOf(-2), 0));
ok("volOf(undefined)=0", near(volOf(undefined), 0));

// 7. defaultSettings 是副本
const d1 = defaultSettings();
d1.sfx = 0;
ok("defaultSettings 返回副本", defaultSettings().sfx === 3);

// 8. 5 个设置项都能被 JSON 序列化（写进存档不丢）
mem.clear();
s = loadSave();
saveSave(s);
const raw = JSON.parse(mem.get("horderogue.save.v1"));
ok("设置已落盘", raw.settings && raw.settings.numbers === 1 && raw.settings.music === 3);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
