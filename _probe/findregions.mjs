import { regionIdAt } from "../src/regions.js";
// 找四个区域各一个代表坐标（离原点 2000~6000，避免出生圈）
const want = { graveyard: null, swamp: null, chapel: null, ashen: null };
for (let i = 0; i < 200000 && Object.values(want).some((v) => !v); i++) {
  const x = ((i * 7919) % 12000) - 6000;
  const y = ((i * 104729) % 12000) - 6000;
  if (Math.hypot(x, y) < 1800) continue;
  const id = regionIdAt(x, y);
  if (!want[id]) want[id] = [x, y];
}
console.log(JSON.stringify(want));
