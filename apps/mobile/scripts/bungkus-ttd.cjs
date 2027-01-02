// Bungkus pemanggilan cetakX({...}) menjadi cetakTtd("judul", pihak, {...}, cetakX)
// Scanner string/template/regex-aware untuk menemukan ')' penutup yang benar.
const fs = require("fs");

function buatScanner(teks) {
  let i = 0;
  let mode = "code";
  let q = "";
  let exprDepth = 0;
  const exprStack = [];
  let lastSig = "";
  let lastWord = "";
  const REGEX_AFTER = new Set("=(:,[!&|?{};+-*%^~<>\n".split(""));
  const KEYWORDS = new Set(["return","typeof","case","in","of","new","delete","void","throw","else","do","yield","await","instanceof"]);

  function scanString(idx) {
    const kutip = teks[idx];
    let j = idx + 1;
    while (j < teks.length) {
      const c = teks[j];
      if (c === "\\") { j += 2; continue; }
      if (c === kutip) return j + 1;
      j++;
    }
    return teks.length;
  }

  return {
    // dipanggil saat mode code dan teks[i] === '(' ; kembalikan index ')' penutup
    cariTutupKurung(bukaIdx) {
      let depth = 1;
      i = bukaIdx + 1;
      while (i < teks.length) {
        const c = teks[i];
        const c2 = teks[i + 1];
        if (mode === "line") {
          if (c === "\n") { mode = "code"; lastSig = "\n"; lastWord = ""; }
          i++; continue;
        }
        if (mode === "block") {
          if (c === "*" && c2 === "/") { mode = "code"; i += 2; continue; }
          i++; continue;
        }
        if (mode === "str") {
          if (c === "\\") { i += 2; continue; }
          if (c === q) { mode = "code"; lastSig = q; lastWord = ""; }
          i++; continue;
        }
        if (mode === "regex") {
          if (c === "\\") { i += 2; continue; }
          if (c === "[") { mode = "regexClass"; i++; continue; }
          if (c === "/") {
            mode = "code"; lastSig = "/"; lastWord = "";
            // flag regex
            while (i + 1 < teks.length && /[a-z]/i.test(teks[i + 1])) i++;
            i++; continue;
          }
          i++; continue;
        }
        if (mode === "regexClass") {
          if (c === "\\") { i += 2; continue; }
          if (c === "]") mode = "regex";
          i++; continue;
        }
        if (mode === "tpl") {
          if (c === "\\") { i += 2; continue; }
          if (c === "`") { mode = "code"; lastSig = "`"; lastWord = ""; i++; continue; }
          if (c === "$" && c2 === "{") {
            exprStack.push({ ret: "tpl", depth: exprDepth });
            mode = "code"; exprDepth = 0; lastSig = "{"; lastWord = ""; i += 2; continue;
          }
          i++; continue;
        }
        // mode === "code"
        if (c === "/") {
          if (c2 === "/") { mode = "line"; i += 2; continue; }
          if (c2 === "*") { mode = "block"; i += 2; continue; }
          const mulaiRegex = lastSig === "" || REGEX_AFTER.has(lastSig) || KEYWORDS.has(lastWord);
          if (mulaiRegex) { mode = "regex"; lastSig = "/"; lastWord = ""; i++; continue; }
          lastSig = "/"; lastWord = ""; i++; continue;
        }
        if (c === "'" || c === '"') {
          const end = scanString(i);
          i = end; lastSig = teks[i - 1]; lastWord = ""; continue;
        }
        if (c === "`") { mode = "tpl"; lastSig = "`"; lastWord = ""; i++; continue; }
        if (c === "{") { exprDepth++; lastSig = "{"; lastWord = ""; i++; continue; }
        if (c === "}") {
          if (exprDepth > 0) { exprDepth--; lastSig = "}"; lastWord = ""; i++; continue; }
          const top = exprStack[exprStack.length - 1];
          if (top && top.ret === "tpl") {
            exprStack.pop(); mode = "tpl"; exprDepth = top.depth; i++; continue;
          }
          lastSig = "}"; lastWord = ""; i++; continue;
        }
        if (c === "(") { depth++; lastSig = "("; lastWord = ""; i++; continue; }
        if (c === ")") {
          depth--;
          if (depth === 0) return i;
          lastSig = ")"; lastWord = ""; i++; continue;
        }
        if (/[A-Za-z0-9_$]/.test(c)) { lastWord = (lastWord + c).slice(-24); lastSig = c; }
        else { lastSig = c; lastWord = ""; }
        i++;
      }
      return -1;
    },
  };
}

// spec: [{ cari, judul, pihak }]
const [file, specJson] = process.argv.slice(2);
const spec = JSON.parse(specJson);
let teks = fs.readFileSync(file, "utf8");
const edits = [];

for (const s of spec) {
  const cari = s.cari + "(";
  const ke = s.ke ?? 1;
  let pos = -1;
  let dari = s.dari ?? 0;
  for (let k = 0; k < ke; k++) {
    pos = teks.indexOf(cari, dari);
    if (pos < 0) break;
    dari = pos + 1;
  }
  if (pos < 0) { console.log("TIDAK KETEMU:", s.cari); continue; }
  const bukaIdx = pos + s.cari.length; // index '('
  const scanner = buatScanner(teks);
  const tutupIdx = scanner.cariTutupKurung(bukaIdx);
  if (tutupIdx < 0) { console.log("GAGAL cari tutup:", s.cari); continue; }
  edits.push({ pos, hapus: s.cari.length + 1, ganti: `cetakTtd(${JSON.stringify(s.judul)}, ${s.pihak}, ` });
  edits.push({ pos: tutupIdx, hapus: 1, ganti: `, ${s.cari})` });
  console.log("OK", s.cari, "@", pos, "->", tutupIdx);
}

edits.sort((a, b) => b.pos - a.pos);
for (const e of edits) teks = teks.slice(0, e.pos) + e.ganti + teks.slice(e.pos + e.hapus);
fs.writeFileSync(file, teks);
console.log("selesai");
