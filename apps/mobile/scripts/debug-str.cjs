const fs = require("fs");
const teks = fs.readFileSync(process.argv[2], "utf8");
console.log("len", teks.length);
function scanString(kutip) {
  let j = kutip + 1;
  while (j < teks.length) {
    const c = teks[j];
    if (c === "\\") { j += 2; continue; }
    if (c === kutip) return j + 1;
    j++;
  }
  return teks.length;
}
const idx = Number(process.argv[3]);
console.log("kutip char:", JSON.stringify(teks[idx]));
console.log("end", scanString(idx));
for (let j = idx; j < idx + 20; j++) console.log(j, JSON.stringify(teks[j]));
