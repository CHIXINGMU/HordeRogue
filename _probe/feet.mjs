import { HERO_SPRITES, ENEMY_SPRITES } from "../src/sprites.js";
for (const [id, frames] of Object.entries(HERO_SPRITES)) {
  console.log(id, frames.map((f, i) => `#${i} h=${f.h} foot=${f.foot}`).join("  "));
}
console.log("enemy feet:", Object.entries(ENEMY_SPRITES).map(([k, s]) => `${k}=${s.foot}/${s.h}`).join(" "));
