const { execSync } = require("child_process");
const path = require("path");
const fs = require("fs");

const root = path.join(__dirname, "..");
const files = [];
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
  }
}
walk(path.join(root, "src"));
files.push(path.join(root, "App.tsx"));

const map = new Map();
const rgbaMap = new Map();
const reHex = /#([0-9A-Fa-f]{3,8})\b/g;
const reRgba = /rgba?\([^)]*\)/g;
for (const f of files) {
  const txt = fs.readFileSync(f, "utf8");
  for (const m of txt.matchAll(reHex)) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split("").map((c) => c + c).join("");
    if (h.length === 8) h = h.slice(0, 6); // drop alpha, handle separately if needed
    const key = "#" + h.toUpperCase();
    if (!map.has(key)) map.set(key, { count: 0, files: new Set() });
    map.get(key).count++;
    map.get(key).files.add(path.relative(root, f));
  }
  for (const m of txt.matchAll(reRgba)) {
    const key = m[0].replace(/\s+/g, "");
    if (!rgbaMap.has(key)) rgbaMap.set(key, { count: 0, files: new Set() });
    rgbaMap.get(key).count++;
    rgbaMap.get(key).files.add(path.relative(root, f));
  }
}

const arr = [...map.entries()].sort((a, b) => b[1].count - a[1].count);
console.log("=== HEX UNIQUE:", arr.length, "===");
for (const [h, v] of arr) console.log(h, v.count, "|", [...v.files].slice(0, 4).join(", "));
console.log("\n=== RGBA ===");
for (const [h, v] of [...rgbaMap.entries()].sort((a, b) => b[1].count - a[1].count))
  console.log(h, v.count, "|", [...v.files].join(", "));
