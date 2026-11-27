import { newFrame, fillRect, drawShadow, C } from "../src/pixel.js";
const f = newFrame(40, 40);
fillRect(f, 0, 0, 40, 40, 0xff808080); // 中灰地面
drawShadow(f, 20, 20, 8, 4, 0.72);
for (let y = 14; y <= 28; y++) {
  let row = "";
  for (let x = 12; x <= 28; x++) {
    const c = f.color[y * 40 + x];
    row += String((c & 255)).padStart(4);
  }
  console.log(String(y).padStart(2), row);
}
console.log("C.ink =", (C.ink >>> 0).toString(16));
