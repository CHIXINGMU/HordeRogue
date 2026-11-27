// 一次性工具：把 src 里 0xRRGGBB 形态的颜色字面量转成 pixelfx 的打包格式 (a<<24)|(b<<16)|(g<<8)|r。
const fs = require("fs");
const path = require("path");
const dir = path.join(__dirname, "..", "src");
let total = 0;
for (const name of fs.readdirSync(dir)) {
  if (!name.endsWith(".js")) continue;
  const p = path.join(dir, name);
  const src = fs.readFileSync(p, "utf8");
  let n = 0;
  const out = src.replace(/0x([0-9a-fA-F]{6})\b/g, (m, hex) => {
    const v = parseInt(hex, 16);
    const r = (v >> 16) & 255, g = (v >> 8) & 255, b = v & 255;
    n++;
    return "0x" + (0xff000000 | (b << 16) | (g << 8) | r).toString(16).padStart(8, "0");
  });
  if (n) {
    fs.writeFileSync(p, out);
    total += n;
    console.log(name, n);
  }
}
console.log("total", total);
