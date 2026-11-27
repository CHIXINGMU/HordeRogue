// 修复：上一步把负数的 toString(16) 直接拼进了源码，形如 0x0-75b501 / 0x-75b501。
const fs = require("fs");
const path = require("path");
const dir = path.join(__dirname, "..", "src");
let total = 0;
for (const name of fs.readdirSync(dir)) {
  if (!name.endsWith(".js")) continue;
  const p = path.join(dir, name);
  const src = fs.readFileSync(p, "utf8");
  let n = 0;
  const out = src.replace(/0x0*-([0-9a-fA-F]+)/g, (m, hex) => {
    n++;
    const abs = parseInt(hex, 16);
    const u = (0x100000000 - abs) >>> 0;
    return "0x" + u.toString(16);
  });
  if (n) {
    fs.writeFileSync(p, out);
    total += n;
    console.log(name, n);
  }
}
console.log("total", total);
