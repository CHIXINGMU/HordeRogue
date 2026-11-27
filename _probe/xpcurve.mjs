const cands = {
  "cur(7+4.2l+0.75l^1.5)": (l) => Math.round(7 + 4.2 * l + 0.75 * Math.pow(l, 1.5)),
  "A(9+5.5l+1.1l^1.5)": (l) => Math.round(9 + 5.5 * l + 1.1 * Math.pow(l, 1.5)),
  "B(10+6l+1.4l^1.55)": (l) => Math.round(10 + 6 * l + 1.4 * Math.pow(l, 1.55)),
  "C(12+7l+1.8l^1.6)": (l) => Math.round(12 + 7 * l + 1.8 * Math.pow(l, 1.6)),
};
for (const [name, f] of Object.entries(cands)) {
  let s = 0; const marks = {};
  for (let l = 1; l <= 45; l++) { s += f(l - 1); marks[l + 1] = s; }
  console.log(name, "lv10=", marks[10], "lv15=", marks[15], "lv20=", marks[20], "lv24=", marks[24], "lv28=", marks[28], "lv32=", marks[32]);
}