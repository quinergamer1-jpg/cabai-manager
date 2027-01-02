// Samakan backgroundColor semua style `primaryBtn` menjadi warna.hijauTua.
const fs = require("fs");
const path = require("path");
const files = process.argv.slice(2);
let total = 0;
for (const f of files) {
  let t = fs.readFileSync(f, "utf8");
  // blok primaryBtn: {...} datar (tanpa nested object)
  const re = /(primaryBtn\s*:\s*\{[^{}]*?backgroundColor:\s*)warna\.\w+/g;
  const sebelum = (t.match(re) || []).length;
  t = t.replace(re, "$1warna.hijauTua");
  const n = sebelum;
  if (n) { fs.writeFileSync(f, t); total += n; console.log(path.basename(f), n); }
}
console.log("total", total);
