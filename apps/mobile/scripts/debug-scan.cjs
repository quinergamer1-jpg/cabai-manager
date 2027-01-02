const fs = require("fs");
const path = require("path");
// muat buatScanner dari bungkus-ttd.cjs tanpa mengeksekusi bagian utama
const src = fs.readFileSync(path.join(__dirname, "bungkus-ttd.cjs"), "utf8");
const awal = src.indexOf("function buatScanner");
const akhir = src.indexOf("// spec:");
eval(src.slice(awal, akhir));

const [file, cari] = process.argv.slice(2);
const teks = fs.readFileSync(file, "utf8");
const pos = teks.indexOf(cari + "(");
console.log("pos", pos);
const sc = buatScanner(teks);
const tutup = sc.cariTutupKurung(pos + cari.length);
console.log("tutup=", tutup);
if (tutup > 0) console.log(JSON.stringify(teks.slice(Math.max(0, tutup - 80), tutup + 10)));
else console.log("konteks akhir scan:", JSON.stringify(teks.slice(teks.length - 200)));
