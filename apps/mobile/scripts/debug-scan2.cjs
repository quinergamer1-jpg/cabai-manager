const fs = require("fs");
const path = require("path");
const src = fs.readFileSync(path.join(__dirname, "bungkus-ttd.cjs"), "utf8");
const awal = src.indexOf("function buatScanner");
const akhir = src.indexOf("// spec:");
eval(src.slice(awal, akhir));

const [file, cari] = process.argv.slice(2);
const teks = fs.readFileSync(file, "utf8");
const pos = teks.indexOf(cari + "(");
const bukaIdx = pos + cari.length;

// scanner manual dengan tracing
let i = bukaIdx + 1;
let depth = 1;
let mode = "code", exprDepth = 0;
const exprStack = [];
let lastSig = "", lastWord = "";
const REGEX_AFTER = new Set("=(:,[!&|?{};+-*%^~<>\n".split(""));
const KEYWORDS = new Set(["return","typeof","case","in","of","new","delete","void","throw","else","do","yield","await","instanceof"]);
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
let langkah = 0;
while (i < teks.length && depth > 0 && langkah < 3000) {
  langkah++;
  const c = teks[i], c2 = teks[i + 1];
  const sebelum = `${i}:${JSON.stringify(teks.slice(i, i + 12))} mode=${mode} d=${depth}`;
  if (mode === "line") { if (c === "\n") { mode = "code"; lastSig = "\n"; lastWord = ""; } i++; continue; }
  if (mode === "block") { if (c === "*" && c2 === "/") { mode = "code"; i += 2; continue; } i++; continue; }
  if (mode === "str") { if (c === "\\") { i += 2; continue; } if (c === q) { mode = "code"; } i++; continue; }
  if (mode === "regex") {
    if (c === "\\") { i += 2; continue; }
    if (c === "[") { mode = "regexClass"; i++; continue; }
    if (c === "/") { mode = "code"; while (i + 1 < teks.length && /[a-z]/i.test(teks[i + 1])) i++; i++; continue; }
    i++; continue;
  }
  if (mode === "regexClass") { if (c === "\\") { i += 2; continue; } if (c === "]") mode = "regex"; i++; continue; }
  if (mode === "tpl") {
    if (c === "\\") { i += 2; continue; }
    if (c === "`") { mode = "code"; i++; continue; }
    if (c === "$" && c2 === "{") { exprStack.push({ ret: "tpl", depth: exprDepth }); mode = "code"; exprDepth = 0; i += 2; continue; }
    i++; continue;
  }
  if (c === "/") {
    if (c2 === "/") { mode = "line"; i += 2; continue; }
    if (c2 === "*") { mode = "block"; i += 2; continue; }
    const mulaiRegex = lastSig === "" || REGEX_AFTER.has(lastSig) || KEYWORDS.has(lastWord);
    if (mulaiRegex) { mode = "regex"; lastSig = "/"; lastWord = ""; i++; continue; }
    lastSig = "/"; lastWord = ""; i++; continue;
  }
  if (c === "'" || c === '"') { const end = scanString(i); i = end; lastSig = teks[i - 1]; lastWord = ""; continue; }
  if (c === "`") { mode = "tpl"; i++; continue; }
  if (c === "{") { exprDepth++; i++; continue; }
  if (c === "}") {
    if (exprDepth > 0) { exprDepth--; i++; continue; }
    const top = exprStack[exprStack.length - 1];
    if (top && top.ret === "tpl") { exprStack.pop(); mode = "tpl"; exprDepth = top.depth; i++; continue; }
    i++; continue;
  }
  if (c === "(") { depth++; console.log("BUKA", sebelum); i++; continue; }
  if (c === ")") { depth--; console.log("TUTUP", sebelum, "-> sisa", depth); if (depth === 0) { console.log("SELESAI di", i); break; } i++; continue; }
  if (/[A-Za-z0-9_$]/.test(c)) { lastWord = (lastWord + c).slice(-24); lastSig = c; } else { lastSig = c; lastWord = ""; }
  i++;
}
console.log("akhir i=", i, "mode=", mode, "depth=", depth, "langkah=", langkah);
