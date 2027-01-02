const fs = require("fs");
const file = process.argv[2];
const names = process.argv.slice(3);
const lines = fs.readFileSync(file, "utf8").split("\n");
for (const n of names) {
  const idx = lines.findIndex((l) => l.includes(n + "("));
  if (idx < 0) { console.log(n, "TIDAK ADA"); continue; }
  const indent = lines[idx].match(/^\s*/)[0].length;
  let end = -1;
  for (let i = idx + 1; i < lines.length; i++) {
    if (/^\s*\}\);?\s*$/.test(lines[i]) && lines[i].match(/^\s*/)[0].length <= indent) { end = i; break; }
  }
  console.log(n, "@" + (idx + 1) + ".." + (end + 1), "| awal:", lines[idx].trim().slice(0, 70), "| akhir:", lines[end].trim().slice(0, 40));
}
