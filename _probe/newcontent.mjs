// 新内容冒烟：第 4 角色 + 铁蒺藜 + 血滴瓶 + 溢出馈赠
import { Game } from "../src/game.js";
import { CHARACTERS, weaponDef, MAX_LEVEL } from "../src/content.js";

const g = new Game();
g.reset("oath", {});
console.log("char:", g.char.name, "hp", g.p.maxHp, "weapons", g.p.weapons.map((w) => w.id + w.lvl));

// 铁蒺藜：撒地刺
g.p.weapons = [{ id: "caltrop", lvl: 5, t: 0 }];
g.spawnOne(false, false);
const e = g.enemies[0];
e.x = g.p.x + 8; e.y = g.p.y;
g.update(1 / 60);
for (let i = 0; i < 120; i++) g.update(1 / 60);
console.log("hazards:", g.hazards.length, "enemy hp:", Math.round(e.hp ?? 0), "/", e.maxHp);

// 血滴瓶：投掷后爆炸
g.hazards.length = 0;
g.p.weapons = [{ id: "vial", lvl: 5, t: 0 }];
const before = g.enemies.length;
for (let i = 0; i < 90; i++) g.update(1 / 60);
console.log("vial bullets:", g.bullets.length, "enemies alive:", g.enemies.length, "of", before);

// 受击反伤
g.p.weapons = [];
g.spawnOne(false, false);
const e2 = g.enemies[g.enemies.length - 1];
e2.x = g.p.x + 10; e2.y = g.p.y;
const hp0 = e2.hp;
g.hurtPlayer(10);
console.log("thorns reflect:", Math.round(hp0), "->", Math.round(e2.hp), "player hp", Math.round(g.p.hp));

// 溢出馈赠
g.level = MAX_LEVEL; g.xp = 0; g.overflowXp = 0; g.boon = 0;
g.gems.push({ x: g.p.x, y: g.p.y, xp: 600, mul: 1, t: 0 });
g.update(1 / 60);
console.log("overflow:", g.overflowXp, "boon:", g.boon, "dmgMul:", g.st.dmgMul.toFixed(3));
