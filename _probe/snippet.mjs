class X {
  /** 祭坛：每局随机事件点，二选一。 */
  showAltar(g) {
    const a = g.altar;
    if (!a) return;
    this.hideScreens();
    this.el.altar.classList.remove("hidden");
    const p = g.p;
    const payHp = Math.round(p.maxHp * 0.3);
    const canHp = p.hp > payHp + 1;
    const payXp = Math.floor(g.xp * 0.5);
    const best = p.weapons.find((w) => w.lvl < 5) || p.weapons[0];
    const T = {
      blood: {
        sub: "石台在等一滴血",
        body: `你把手按上去，石面立刻吸住。 <span class="ac">代价：${payHp} 点生命</span>`
          + `<br><span class="ag">收益：本局伤害 +15%</span>`
          + (canHp ? "" : `<br><span class="ac">你的血不够了。</span>`),
        ok: canHp,
      },
      temper: {
        sub: "把学到的东西熔掉",
        body: `火光从台心升起，烧的是你的经验。 <span class="ac">代价：${payXp} 点经验</span>`
          + `<br><span class="ag">收益：${best ? g.upgradeName({ kind: "weapon", id: best.id, lvl: Math.min(5, best.lvl + 1) }) : "一把武器 +1 级"}</span>`,
        ok: true,
      },
      trial: {
        sub: "它在笑",
        body: `石台裂开，土里有东西在往上爬。 <span class="ac">代价：一群守墓者（含一只精英）</span>`
          + `<br><span class="ag">收益：无 —— 就是打</span>`,
        ok: true,
      },
    };
    const t = T[a.id] || T.blood;
    this.el.altarSub.textContent = t.sub;
    this.el.altarBody.innerHTML = t.body;
    const yes = $("#btn-altar-yes");
    yes.disabled = !t.ok;
    yes.textContent = t.ok ? "接受" : "血不够";
  }

  altarAnswer(accept) {
    const g = this.game;
    if (g.state !== "altar") return;
    if (accept && $("#btn-altar-yes").disabled) return;
    g.resolveAltar(accept);
    this.el.altar.classList.add("hidden");
    this.altarShown = false;
    this.showPlay();
  }

}
