import fs from "node:fs";
const src = fs.readFileSync("src/ui.js", "utf8");
let depth = 0, line = 1, inTpl = false, inStr = null, esc = false, prev = "";
const stack = [];
for (let i = 0; i < src.length; i++) {
  const c = src[i];
  if (c === "\n") { line++; }
  if (esc) { esc = false; prev = c; continue; }
  if (c === "\\") { esc = true; prev = c; continue; }
  if (inStr) { if (c === inStr) inStr = null; prev = c; continue; }
  if (inTpl) {
    if (c === "`") inTpl = false;
    else if (c === "$" && src[i + 1] === "{") { depth++; stack.push({ line, kind: "tpl" }); i++; }
    prev = c; continue;
  }
  if (c === "`") { inTpl = true; prev = c; continue; }
  if (c === '"' || c === "'") { inStr = c; prev = c; continue; }
  if (c === "{") { depth++; stack.push({ line, kind: "{" }); }
  if (c === "}") { depth--; stack.pop(); }
  prev = c;
}
console.log("final depth", depth, "stack tail", JSON.stringify(stack.slice(-4)));
