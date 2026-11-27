const names = ["impacts/hit-spark","impacts/crit-hit","spawn/poof","nature/quake","lightning/lightning-strike","lightning/chain-lightning","arcane/magic-circle-cast","holy/smite","pickups/collect-burst","pickups/chest-open","shadow/dark-explosion","spawn/spawn-portal","fire/brazier","fire/candle"];
for (const n of names) {
  const m = await import(`../vendor/pixelfx/src/fx/${n}.js`);
  let hasBack = !!m.drawBack;
  if (!hasBack && typeof m.create === "function") {
    const o = { ...(m.meta && m.meta.options) };
    try { hasBack = !!m.create(o).drawBack; } catch { hasBack = "?"; }
  }
  console.log(n.padEnd(34), "drawBack:", hasBack);
}
