// 验收：精英词缀 + 夜王二阶段
import { Game } from "../src/game.js";

function mk() {
  const g = new Game();
  g.reset("watch", null);
  g.state = "play";
  return g;
}

// ---------- 1. 精英词缀分布 ----------
{
  const g = mk();
  const seen = { swift: 0, ward: 0, burst: 0 };
  let shields = 0, total = 0;
  for (let i = 0; i < 300; i++) {
    g.enemies.length = 0;
    g.time = 120;
    g.spawnOne(false, true);
    const e = g.enemies[0];
    total++;
    if (seen[e.affix] === undefined) { console.log("BAD affix", e.affix); break; }
    seen[e.affix]++;
    if (e.affix === "ward") { shields++; if (!(e.shield > 0 && e.maxShield > 0)) console.log("BAD ward shield", e.shield); }
  }
  console.log("affix:", JSON.stringify(seen), "ward 有护盾:", shields, "/", total);
}

// ---------- 2. 护盾吸收：破盾前不掉血 ----------
{
  const g = mk();
  g.random = undefined;
  g.enemies.length = 0;
  g.time = 120;
  for (let i = 0; i < 40; i++) {
    g.spawnOne(false, true);
    const e = g.enemies[g.enemies.length - 1];
    if (e.affix === "ward") {
      const hp0 = e.hp, sh0 = e.shield;
      g.hitEnemy(e, sh0 * 0.5, {});
      console.log(`破盾前: hp ${hp0.toFixed(0)}->${e.hp.toFixed(0)}  shield ${sh0.toFixed(0)}->${e.shield.toFixed(0)}`);
      g.hitEnemy(e, sh0, {});
      console.log(`破盾后: hp ${e.hp.toFixed(0)} (max ${e.maxHp.toFixed(0)})  shield=${e.shield.toFixed(0)}`);
      break;
    }
  }
}

// ---------- 3. 爆裂词缀死亡弹幕 ----------
{
  const g = mk();
  g.enemies.length = 0;
  for (let i = 0; i < 60; i++) {
    g.spawnOne(false, true);
    const e = g.enemies[g.enemies.length - 1];
    if (e.affix === "burst") {
      const before = g.ebullets.length;
      g.hitEnemy(e, 1e9, {});
      g.kill(e);
      console.log(`爆裂死亡: +${g.ebullets.length - before} 发子弹 (期望 10)`);
      break;
    }
  }
}

// ---------- 4. 夜王二阶段 ----------
{
  const g = mk();
  g.enemies.length = 0;
  g.spawnBoss();
  const b = g.enemies.find((e) => e.boss);
  console.log("boss 初始 phase2 =", !!b.phase2, "hp", b.hp);
  b.hp = b.maxHp * 0.49;
  const shots0 = g.ebullets.length;
  for (let i = 0; i < 60 * 4; i++) {
    g.p.hp = g.p.maxHp;
    g.update(1 / 60);
    if (g.state === "levelup") { g.applyUpgrade(g.offers[0]); g.state = "play"; }
    g.enemies = g.enemies.filter((e) => e === b || true);
  }
  console.log("4 秒后 phase2 =", !!b.phase2, " 弹幕 +", g.ebullets.length - shots0, " banner =", g.banner && g.banner.text);
  console.log("shotT 间隔 =", g.enemies.find((e) => e.boss).shotT.toFixed(2), "(一阶段 2.6 / 二阶段 1.75)");
}
