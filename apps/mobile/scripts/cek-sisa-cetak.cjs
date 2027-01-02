const fs = require("fs");
const path = require("path");
const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    const s = fs.statSync(p);
    if (s.isDirectory()) walk(p);
    else if (/\.tsx?$/.test(f)) files.push(p);
  }
})("src");
for (const f of files) {
  const t = fs.readFileSync(f, "utf8");
  const im = t.match(/import\s*\{([^}]+)\}\s*from\s*["']\.\.\/lib\/cetak["']/);
  if (!im) continue;
  const names = im[1].split(",").map((s) => s.trim().split(" as ")[0].replace(/type\s+/g, "")).filter(Boolean);
  for (const n of names) {
    if (n === "blokTtdHtml" || n === "PihakTtd") continue;
    const re = new RegExp("(^|[^\\w$.])" + n + "\\s*\\(", "g");
    let m;
    while ((m = re.exec(t))) {
      const idx = m.index + m[1].length;
      const before = t.slice(Math.max(0, idx - 80), idx);
      const ok = /cetakTtd\(|mintaTtd|jalankan|import|from/.test(before);
      if (!ok) console.log(f, "|", n, "|", JSON.stringify(t.slice(idx, idx + 70)));
    }
  }
}
console.log("scan selesai");
