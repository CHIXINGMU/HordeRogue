// 一切数值与文案。改平衡只动这里。
// 命名规则：weapon.kind 决定开火逻辑（arc=近战扇形 / bolt=弹 / aura=身周 / strike=落点 / spike=环刺）。

export const CHARACTERS = [
  {
    id: "watch", name: "守夜人", title: "提着灯走进夜里的人",
    desc: "短刃贴身连斩，冲刺更快。第一次进夜就选他。",
    hp: 145, speed: 88, dmg: 1.0, pickup: 44, crit: 0.05,
    weapon: "knife", perk: "dash", accent: "#ffb45c",
    hood: "round",
  },
  {
    id: "frost", name: "霜语者", title: "把冬天带在袖子里",
    desc: "脆而快，霜矛穿透成列，范围更大。",
    hp: 134, speed: 97, dmg: 0.95, pickup: 48, crit: 0.06,
    weapon: "staff", perk: "area", accent: "#8fe6ff",
    hood: "point",
  },
  {
    id: "breaker", name: "破墙者", title: "城墙也是可以砸开的",
    desc: "厚血慢速，巨斧横扫击退，硬吃伤害。",
    hp: 175, speed: 78, dmg: 1.15, pickup: 38, crit: 0.03,
    weapon: "axe", perk: "tough", accent: "#ff8a5c",
    hood: "horn",
  },
  {
    id: "oath", name: "棘誓者", title: "把痛回敬给夜的人",
    desc: "血最厚、走得最慢，被打中时藤刺回敬一圈。",
    hp: 178, speed: 80, dmg: 1.08, pickup: 40, crit: 0.03,
    weapon: "thorn", perk: "thorns", accent: "#8fd07a",
    hood: "horn",
  },
];

export const WEAPONS = {
  knife: {
    id: "knife", name: "碎骨短刃", icon: "knife", kind: "arc", max: 5,
    desc: "朝最近的敌人挥出扇形斩击。",
    levels: [
      { dmg: 13, cd: 0.56, range: 50, arc: 1.6, knock: 28 },
      { dmg: 17, cd: 0.52, range: 55, arc: 1.7, knock: 32 },
      { dmg: 22, cd: 0.48, range: 60, arc: 1.85, knock: 36 },
      { dmg: 27, cd: 0.44, range: 64, arc: 2.0, knock: 42 },
      { dmg: 34, cd: 0.4, range: 69, arc: 2.15, knock: 48 },
    ],
    evo: { passive: "sharp", to: "moonblade" },
  },
  axe: {
    id: "axe", name: "裂墙巨斧", icon: "axe", kind: "arc", max: 5,
    desc: "更慢更重的大范围横扫，把人推开。",
    levels: [
      { dmg: 19, cd: 1.2, range: 56, arc: 2.2, knock: 80 },
      { dmg: 24, cd: 1.1, range: 60, arc: 2.35, knock: 95 },
      { dmg: 30, cd: 1.02, range: 65, arc: 2.5, knock: 110 },
      { dmg: 37, cd: 0.94, range: 70, arc: 2.7, knock: 130 },
      { dmg: 45, cd: 0.86, range: 76, arc: 2.9, knock: 150 },
    ],
    evo: { passive: "power", to: "quake" },
  },
  staff: {
    id: "staff", name: "霜结长杖", icon: "staff", kind: "bolt", max: 5,
    desc: "发射可穿透的霜弹，命中减速。",
    levels: [
      { dmg: 11, cd: 0.72, range: 260, speed: 220, pierce: 2, slow: 0.3 },
      { dmg: 14, cd: 0.66, range: 280, speed: 226, pierce: 3, slow: 0.34 },
      { dmg: 18, cd: 0.6, range: 300, speed: 232, pierce: 4, slow: 0.38 },
      { dmg: 22, cd: 0.54, range: 320, speed: 238, pierce: 5, slow: 0.42 },
      { dmg: 27, cd: 0.46, range: 340, speed: 246, pierce: 7, slow: 0.46 },
    ],
    evo: { passive: "haste", to: "frostlance" },
  },
  fireRing: {
    id: "fireRing", name: "余烬环", icon: "ring", kind: "aura", max: 5,
    desc: "身周定时炸开火环，灼烧贴近的敌人。",
    levels: [
      { dmg: 14, cd: 1.8, radius: 56 },
      { dmg: 18, cd: 1.65, radius: 62 },
      { dmg: 23, cd: 1.5, radius: 68 },
      { dmg: 29, cd: 1.35, radius: 74 },
      { dmg: 36, cd: 1.2, radius: 82 },
    ],
    evo: { passive: "area", to: "hellring" },
  },
  lightning: {
    id: "lightning", name: "引雷钉", icon: "bolt", kind: "strike", max: 5,
    desc: "天雷落到随机敌人头上，不会打空。",
    levels: [
      { dmg: 22, cd: 2.0, strikes: 1 },
      { dmg: 27, cd: 1.85, strikes: 2 },
      { dmg: 33, cd: 1.7, strikes: 2 },
      { dmg: 40, cd: 1.55, strikes: 3 },
      { dmg: 48, cd: 1.4, strikes: 4 },
    ],
    evo: { passive: "crit", to: "judgement" },
  },
  thorn: {
    id: "thorn", name: "坟茔荆棘", icon: "thorn", kind: "spike", max: 5,
    desc: "向四周刺出骨刺，也能反伤贴身的敌人。",
    levels: [
      { dmg: 10, cd: 1.6, spikes: 6, range: 46 },
      { dmg: 13, cd: 1.5, spikes: 8, range: 50 },
      { dmg: 17, cd: 1.4, spikes: 10, range: 54 },
      { dmg: 21, cd: 1.3, spikes: 12, range: 58 },
      { dmg: 26, cd: 1.2, spikes: 14, range: 62 },
    ],
    evo: { passive: "armor", to: "bloodthorn" },
  },
  caltrop: {
    id: "caltrop", name: "铁蒺藜", icon: "thorn", kind: "caltrop", max: 5,
    desc: "在脚下撒出一片蒺藜，踩中的敌人受伤并被拖慢。",
    levels: [
      { dmg: 8, cd: 1.5, radius: 26, life: 3.2, slow: 0.34, count: 1 },
      { dmg: 11, cd: 1.34, radius: 29, life: 3.6, slow: 0.38, count: 1 },
      { dmg: 14, cd: 1.18, radius: 32, life: 4.0, slow: 0.42, count: 2 },
      { dmg: 18, cd: 1.02, radius: 35, life: 4.4, slow: 0.46, count: 2 },
      { dmg: 23, cd: 0.86, radius: 38, life: 5.0, slow: 0.5, count: 3 },
    ],
    evo: { passive: "swift", to: "thornthrone" },
  },
  vial: {
    id: "vial", name: "血滴瓶", icon: "ring", kind: "vial", max: 5,
    desc: "掷出吸血瓶，落地炸开一片并让敌人流血。",
    levels: [
      { dmg: 16, cd: 1.5, range: 210, speed: 240, radius: 34, bleed: 3 },
      { dmg: 21, cd: 1.38, range: 230, speed: 248, radius: 38, bleed: 4 },
      { dmg: 27, cd: 1.26, range: 250, speed: 256, radius: 42, bleed: 5 },
      { dmg: 34, cd: 1.14, range: 270, speed: 264, radius: 46, bleed: 6 },
      { dmg: 43, cd: 1.0, range: 290, speed: 274, radius: 52, bleed: 8 },
    ],
    evo: { passive: "regen", to: "bloodmoon" },
  },
};

// 进化后的武器：独立定义，图标沿用基础武器。
export const EVOLVED = {
  moonblade: {
    id: "moonblade", name: "断月刃", icon: "knife", kind: "arc", max: 1, evolved: true,
    desc: "360° 圆斩，命中撕裂流血。",
    levels: [{ dmg: 42, cd: 0.38, range: 74, arc: Math.PI * 2, knock: 60, bleed: 9 }],
  },
  quake: {
    id: "quake", name: "裂地怒号", icon: "axe", kind: "arc", max: 1, evolved: true,
    desc: "重斩并掀起冲击环，把整圈敌人推开。",
    levels: [{ dmg: 74, cd: 0.8, range: 80, arc: 2.7, knock: 220, shock: 48 }],
  },
  frostlance: {
    id: "frostlance", name: "永冻之矛", icon: "staff", kind: "bolt", max: 1, evolved: true,
    desc: "贯穿一切的冰矛，重度减速。",
    levels: [{ dmg: 30, cd: 0.42, range: 400, speed: 270, pierce: 99, slow: 0.6 }],
  },
  hellring: {
    id: "hellring", name: "狱火之环", icon: "ring", kind: "aura", max: 1, evolved: true,
    desc: "炸开巨型火环，留下持续燃烧。",
    levels: [{ dmg: 62, cd: 1.0, radius: 104, burn: 12 }],
  },
  judgement: {
    id: "judgement", name: "夜之审判", icon: "bolt", kind: "strike", max: 1, evolved: true,
    desc: "五道连锁天雷，在敌人之间跳跃。",
    levels: [{ dmg: 92, cd: 1.1, strikes: 5, chain: 2 }],
  },
  bloodthorn: {
    id: "bloodthorn", name: "血蒺藜", icon: "thorn", kind: "spike", max: 1, evolved: true,
    desc: "满身血刺，命中回血，受击反伤。",
    levels: [{ dmg: 34, cd: 0.9, spikes: 18, range: 64, leech: 0.06 }],
  },
  thornthrone: {
    id: "thornthrone", name: "荆棘王座", icon: "thorn", kind: "caltrop", max: 1, evolved: true,
    desc: "走到哪都留下钉刺，踩中的敌人被钉住并流血。",
    levels: [{ dmg: 30, cd: 0.5, radius: 42, life: 6, slow: 0.62, count: 2, bleed: 6 }],
  },
  bloodmoon: {
    id: "bloodmoon", name: "血月瓶", icon: "ring", kind: "vial", max: 1, evolved: true,
    desc: "血月砸地，范围更大，命中的伤害会补回自己。",
    levels: [{ dmg: 62, cd: 0.82, range: 300, speed: 292, radius: 66, bleed: 10, leech: 0.12 }],
  },
};

for (const k in EVOLVED) EVOLVED[k].evolved = true;
const ALL_W = { ...WEAPONS, ...EVOLVED };
export function weaponDef(id) { return ALL_W[id]; }

export const PASSIVES = {
  power: { id: "power", name: "凶性", max: 5, desc: "伤害 +12%", icon: "fist" },
  haste: { id: "haste", name: "急躁", max: 5, desc: "攻击速度 +8%", icon: "wing" },
  area: { id: "area", name: "扩张", max: 5, desc: "作用范围 +9%", icon: "ring" },
  armor: { id: "armor", name: "硬壳", max: 5, desc: "最大生命 +16，减伤 +1", icon: "plate" },
  swift: { id: "swift", name: "轻步", max: 5, desc: "移动速度 +6%", icon: "boot" },
  magnet: { id: "magnet", name: "牵引", max: 5, desc: "拾取范围 +22%", icon: "magnet" },
  crit: { id: "crit", name: "准星", max: 5, desc: "暴击率 +5%，暴伤 +12%", icon: "eye" },
  regen: { id: "regen", name: "愈合", max: 5, desc: "每秒回复 +0.5 生命", icon: "heart" },
  greed: { id: "greed", name: "贪婪", max: 5, desc: "经验 +8%", icon: "bag" },
  sharp: { id: "sharp", name: "锋利", max: 3, desc: "解锁碎骨短刃的进化", icon: "blade" },
};

// 所有可出现的被动（锋利只服务于短刃进化，但必须能被拿到）。
export const OFFERABLE = ["power", "haste", "area", "armor", "swift", "magnet", "crit", "regen", "greed", "sharp"];

export const ENEMIES = {
  wisp: { id: "wisp", name: "游魂", hp: 9, speed: 44, dmg: 4, r: 7, xp: 1, gold: 1, ai: "chase", sprite: "wisp" },
  bat: { id: "bat", name: "夜蝠", hp: 11, speed: 62, dmg: 5, r: 7, xp: 1, gold: 1, ai: "erratic", sprite: "bat" },
  ghoul: { id: "ghoul", name: "食尸鬼", hp: 24, speed: 33, dmg: 7, r: 9, xp: 2, gold: 1, ai: "chase", sprite: "ghoul" },
  archer: { id: "archer", name: "骨弓手", hp: 20, speed: 26, dmg: 6, r: 9, xp: 3, gold: 2, ai: "ranged", sprite: "archer", shot: { speed: 120, cd: 2.4, dmg: 7, range: 210 } },
  knight: { id: "knight", name: "枯甲骑士", hp: 58, speed: 30, dmg: 11, r: 10, xp: 5, gold: 3, ai: "charge", sprite: "knight" },
  warden: { id: "warden", name: "墓园守卫", hp: 96, speed: 22, dmg: 14, r: 11, xp: 8, gold: 4, ai: "chase", sprite: "warden", tough: 0.25 },
  troll: { id: "troll", name: "食人巨魔", hp: 170, speed: 21, dmg: 18, r: 13, xp: 12, gold: 6, ai: "slam", sprite: "troll", slam: { cd: 3.4, dmg: 16, radius: 46 } },
  lich: { id: "lich", name: "枯骨巫妖", hp: 126, speed: 24, dmg: 12, r: 10, xp: 14, gold: 8, ai: "ranged", sprite: "lich", shot: { speed: 105, cd: 2.2, dmg: 10, range: 240, spread: 3 } },
  boss: {
    id: "boss", name: "夜王", hp: 6400, speed: 27, dmg: 24, r: 21, xp: 200, gold: 120, ai: "boss",
    sprite: "boss", boss: true, tough: 0.15,
  },
  // 夜王召唤的图腾：钉在原地，存活时夜王获得大幅减伤。不是用来杀的怪，
  // 是给 Boss 战拆出来的"目标"——玩家得先决定拆哪一根。
  totem: {
    id: "totem", name: "夜之图腾", hp: 300, speed: 0, dmg: 6, r: 11, xp: 3, gold: 2,
    ai: "totem", sprite: "warden", tough: 0, totem: true,
  },
};

// 血潮 / 狂怒
export const TIDE_PERIOD = 60;
export const TIDE_LEN = 15;
export const TIDE_START = 40;
export const FRENZY_KILLS = 40;
export const FRENZY_TIME = 8;
export const BOSS_TIME = 425;
// 一局承诺"八分钟"：425 夜王入场，480 天将亮（黎明增益 + 夜王狂暴），
// 540 天彻底亮了还没分胜负就按"活到天亮"结算——不让一局无限拖下去。
export const DAWN_TIME = 480;
export const FINAL_TIME = 540;
export const REROLL_BASE = 2;
export const MAX_LEVEL = 30;

// 夜摊：金币的局内去处。踩到祭坛时如果身上有钱，可能不是二选一而是个摊子。
// 价格 = base * (1 + 局内时间/900)，越晚越贵；每件只能买一次。
export const STALL_ITEMS = [
  { id: "heal", name: "热汤", desc: "回复 35% 生命", base: 6 },
  { id: "reroll", name: "骰子", desc: "本局重掷 +1 次", base: 8 },
  { id: "weapon", name: "磨刀石", desc: "随机一把武器 +1 级", base: 11 },
  { id: "passive", name: "护符", desc: "随机被动 +1 级", base: 13 },
  { id: "guard", name: "守夜符", desc: "抵消一次致命伤（可叠）", base: 18 },
];

/** 夜摊价格：随时间上涨，取整到个位。 */
export function stallCost(item, time) {
  return Math.max(item.base, Math.round(item.base * (1 + time / 900)));
}

// 局外难度档：先在标准档打赢夜王，才解锁下一档。
// crystal 是结算结晶倍率——难一档，一夜换的更多。
export const DIFFICULTIES = [
  { id: 0, name: "夜行", sub: "标准的一夜", hp: 1, dmg: 1, spd: 1, crystal: 1 },
  { id: 1, name: "长夜", sub: "它们更硬、更凶", hp: 1.25, dmg: 1.15, spd: 1.05, crystal: 1.35 },
  { id: 2, name: "无星", sub: "没有月亮替你照路", hp: 1.55, dmg: 1.35, spd: 1.1, crystal: 1.8 },
];

export function xpNeed(level) {
  const l = level - 1;
  return Math.round(16 + 8 * l + 1.72 * Math.pow(l, 1.72));
}

// 夜之变体：每局开局随机抽 2 个，改规则而不是堆数值。
// mul 里的键是乘法叠加（enemyHp/enemyDmg/enemySpd/xp/gold/heal/dmg/spawnN/vision），
// flag 里的键是开关或直接覆盖（noElite/noTide/maxWeapons/gems/dashCd）。
export const MODIFIERS = [
  {
    id: "bloodmoon", name: "血月", sub: "月亮是红的", color: "#d9455c",
    desc: "敌人生命 +30%，经验 +40%",
    mul: { enemyHp: 1.3, xp: 1.4 },
  },
  {
    id: "stillnight", name: "静夜", sub: "没有精英，只有他", color: "#76d9f0",
    desc: "不刷精英，夜王生命 +50%",
    mul: { bossHp: 1.5 }, flag: { noElite: true },
  },
  {
    id: "gluttony", name: "贪食", sub: "钱比命实在", color: "#e6c37c",
    desc: "金币 ×2，所有治疗 -50%",
    mul: { gold: 2, heal: 0.5 },
  },
  {
    id: "dark", name: "无光", sub: "别指望看得清", color: "#b07ce8",
    desc: "视野 -25%，敌人掉落宝石 +1",
    mul: { vision: 0.75 }, flag: { gems: 1 },
  },
  {
    id: "famine", name: "饥荒", sub: "血潮不会来了", color: "#8e2233",
    desc: "不刷血潮，经验 +50%",
    mul: { xp: 1.5 }, flag: { noTide: true },
  },
  {
    id: "lonestar", name: "孤星", sub: "只带得动两把", color: "#ffd79a",
    desc: "武器上限 2 把，伤害 +40%",
    mul: { dmg: 1.4 }, flag: { maxWeapons: 2 },
  },
  {
    id: "crows", name: "群鸦", sub: "它们挤满了街", color: "#938aa8",
    desc: "敌人数量 +50%，敌人生命 -20%",
    mul: { spawnN: 1.5, enemyHp: 0.8 },
  },
  {
    id: "rust", name: "铁锈", sub: "谁也跑不利索", color: "#a8853c",
    desc: "敌人速度 +15%，冲刺冷却 -25%",
    mul: { enemySpd: 1.15 }, flag: { dashCd: 0.75 },
  },
];


export const META_UPGRADES = [
  { id: "vit", name: "血脉", desc: "初始最大生命 +8", max: 5, cost: (n) => 18 + n * 14, apply: (s) => { s.hp += 8; } },
  { id: "might", name: "凶兆", desc: "伤害 +6%", max: 5, cost: (n) => 22 + n * 18, apply: (s) => { s.dmgMul += 0.06; } },
  { id: "feet", name: "轻足", desc: "移速 +4%", max: 5, cost: (n) => 16 + n * 12, apply: (s) => { s.speed *= 1.04; } },
  { id: "pull", name: "冥引", desc: "拾取范围 +15%", max: 5, cost: (n) => 14 + n * 10, apply: (s) => { s.pickup *= 1.15; } },
  { id: "fortune", name: "余荫", desc: "经验 +6%", max: 5, cost: (n) => 20 + n * 16, apply: (s) => { s.xpMul += 0.06; } },
];
