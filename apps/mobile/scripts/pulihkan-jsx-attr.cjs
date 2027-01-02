// Pulihkan atribut JSX yang rusak `={warna.}` menjadi `attr={warna.nama}`
// dengan membaca nilai warna asli dari git HEAD.
const fs = require("fs");
const path = require("path");
const cp = require("child_process");

const ROOT = path.join(__dirname, "..");
const REPO = path.join(ROOT, "..", "..");

function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)],
  );
}

const tema = fs.readFileSync(path.join(ROOT, "src/lib/tema.ts"), "utf8");
const hex2nama = {};
for (const m of tema.matchAll(/(\w+):\s*"(#[0-9a-fA-F]{6})"/g)) {
  hex2nama[m[2].toUpperCase()] = m[1];
}
function normHex(h) {
  h = h.replace("#", "").toUpperCase();
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return "#" + h;
}

const files = walk(path.join(ROOT, "src"))
  .concat([path.join(ROOT, "App.tsx")])
  .filter((f) => f.endsWith(".tsx"));

let totalFix = 0;
const gagal = [];

for (const f of files) {
  const cur = fs.readFileSync(f, "utf8");
  const rusak = (cur.match(/=\{warna\.\}/g) || []).length;
  if (!rusak) continue;
  const rel = path.relative(REPO, f).replace(/\\/g, "/");
  let orig;
  try {
    orig = cp.execSync(`git show HEAD:${rel}`, { cwd: REPO, encoding: "utf8" });
  } catch {
    gagal.push(rel + " (tidak ada di git)");
    continue;
  }
  // literal warna sebagai nilai atribut di file asli, berurutan
  const semua = [
    ...[...orig.matchAll(/([A-Za-z_][\w-]*)=(["'])(#[0-9a-fA-F]{3,8})\2/g)].map((m) => ({
      attr: m[1],
      hex: normHex(m[3]),
    })),
    ...[...orig.matchAll(/([A-Za-z_][\w-]*)=(["'])(rgba?\([^)]*\))\2/g)].map((m) => ({
      attr: m[1],
      hex: m[3],
    })),
  ];
  if (semua.length !== rusak) {
    gagal.push(`${rel}: literal asli=${semua.length} rusak=${rusak}`);
    continue;
  }
  let idx = 0;
  const out = cur.replace(/=\{warna\.\}/g, () => {
    const a = semua[idx++];
    const nama = hex2nama[a.hex.toUpperCase()] || hex2nama[normHex(a.hex).toUpperCase()];
    if (!nama) {
      gagal.push(`${rel}: tak ada nama utk ${a.hex}`);
      return `=${a.attr}={warna.SALAH}`;
    }
    return `${a.attr}={warna.${nama}}`;
  });
  fs.writeFileSync(f, out);
  totalFix += rusak;
  console.log(rel, rusak);
}
console.log("total", totalFix);
console.log("gagal:", gagal);
