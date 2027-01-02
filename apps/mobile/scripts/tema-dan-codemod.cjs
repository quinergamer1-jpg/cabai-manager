/**
 * Generator + codemod tema.
 * Sumber kebenaran pemetaan warna ada di file ini.
 * Menjalankan: node scripts/tema-dan-codemod.cjs
 *  1. Menulis src/lib/tema.ts
 *  2. Mengganti semua literal warna di src/** dan App.tsx dengan warna.NAMA
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const OUT_TEMA = path.join(ROOT, "src", "lib", "tema.ts");

// ---------- Peta warna kanonik: "#RRGGBB" -> nama properti `warna` ----------
const PETA = {
  // netral / taksonomi
  "#FFFFFF": "putih",
  "#000000": "hitam",
  "#212121": "teks",
  "#424242": "teksLembut",
  "#616161": "teksPudar",
  "#757575": "teksPudar2",
  "#E0E0E0": "garis",
  "#F5F7F5": "latar",
  "#EEEEEE": "abuMuda",
  "#9E9E9E": "nonaktif",
  // hijau (merek)
  "#1B5E20": "hijauTua",
  "#2E7D32": "hijau",
  "#1B4332": "hijauGelap",
  "#C8E6C9": "hijauMuda",
  "#E8F5E9": "hijauPucat",
  "#A5D6A7": "hijauTerang",
  // status / aksen umum
  "#C62828": "merah",
  "#B91C1C": "merahTua",
  "#FFEBEE": "merahMuda",
  "#E65100": "oranyeTua",
  "#FFF3E0": "oranyePucat",
  "#1565C0": "biru",
  "#E3F2FD": "biruMuda",
  "#6A1B9A": "ungu",
  "#8D6E63": "cokelat",
  // ---- sisanya: fam_XXXXXX ----
  "#111111": "abu_111111",
  "#111827": "abu_111827",
  "#1F2937": "abu_1F2937",
  "#222222": "abu_222222",
  "#333333": "abu_333333",
  "#374151": "abu_374151",
  "#444444": "abu_444444",
  "#4B5563": "abu_4B5563",
  "#555555": "abu_555555",
  "#666666": "abu_666666",
  "#6B7280": "abu_6B7280",
  "#999999": "abu_999999",
  "#9CA3AF": "abu_9CA3AF",
  "#AAAAAA": "abu_AAAAAA",
  "#BDBDBD": "abu_BDBDBD",
  "#CCCCCC": "abu_CCCCCC",
  "#D1D5DB": "abu_D1D5DB",
  "#DDDDDD": "abu_DDDDDD",
  "#E5E7EB": "abu_E5E7EB",
  "#F0F0F0": "abu_F0F0F0",
  "#F3F4F6": "abu_F3F4F6",
  "#F5F5F5": "abu_F5F5F5",
  "#F9FAFB": "abu_F9FAFB",
  "#FAFAFA": "abu_FAFAFA",
  "#263238": "biruAbu_263238",
  "#37474F": "biruAbu_37474F",
  "#455A64": "biruAbu_455A64",
  "#546E7A": "biruAbu_546E7A",
  "#CFD8DC": "biruAbu_CFD8DC",
  "#ECEFF1": "biruAbu_ECEFF1",
  "#E2E8E6": "biruAbu_E2E8E6",
  "#F5FAF5": "biruAbu_F5FAF5",
  "#164E63": "sian_164E63",
  "#006064": "sian_006064",
  "#00838F": "sian_00838F",
  "#E0F7FA": "sian_E0F7FA",
  "#0F766E": "teal_0F766E",
  "#00695C": "teal_00695C",
  "#128C7E": "teal_128C7E",
  "#173B36": "teal_173B36",
  "#263E38": "teal_263E38",
  "#365E55": "teal_365E55",
  "#425852": "teal_425852",
  "#475D57": "teal_475D57",
  "#0088CC": "biru_0088CC",
  "#0D47A1": "biru_0D47A1",
  "#1976D2": "biru_1976D2",
  "#0277BD": "langit_0277BD",
  "#0369A1": "langit_0369A1",
  "#075985": "langit_075985",
  "#0C4A6E": "langit_0C4A6E",
  "#BBDEFB": "langit_BBDEFB",
  "#E0F2FE": "langit_E0F2FE",
  "#F0F7FF": "langit_F0F7FF",
  "#283593": "nila_283593",
  "#1A237E": "nila_1A237E",
  "#E8EAF6": "nila_E8EAF6",
  "#4A148C": "ungu_4A148C",
  "#F3E5F5": "ungu_F3E5F5",
  "#AD1457": "pink_AD1457",
  "#880E4F": "pink_880E4F",
  "#FCE4EC": "pink_FCE4EC",
  "#EF6C00": "oranye_EF6C00",
  "#FF9800": "oranye_FF9800",
  "#FFB74D": "oranye_FFB74D",
  "#BF360C": "oranye_BF360C",
  "#F9A825": "kuning_F9A825",
  "#FFB300": "kuning_FFB300",
  "#FFF4DE": "kuning_FFF4DE",
  "#FFF8E1": "kuning_FFF8E1",
  "#FEF3C7": "kuning_FEF3C7",
  "#3E2723": "cokelat_3E2723",
  "#4E342E": "cokelat_4E342E",
  "#5D4037": "cokelat_5D4037",
  "#6D4C41": "cokelat_6D4C41",
  "#795548": "cokelat_795548",
  "#A1887F": "cokelat_A1887F",
  "#EFEBE9": "cokelat_EFEBE9",
  "#8A4200": "cokelat_8A4200",
  "#854D0E": "cokelat_854D0E",
  "#166534": "hijau_166534",
  "#17351F": "hijau_17351F",
  "#174B27": "hijau_174B27",
  "#174D2B": "hijau_174D2B",
  "#25D366": "hijau_25D366",
  "#26352B": "hijau_26352B",
  "#2D6A4F": "hijau_2D6A4F",
  "#86EFAC": "hijau_86EFAC",
  "#F0FDF4": "hijau_F0FDF4",
  "#DCFCE7": "hijau_DCFCE7",
  "#14532D": "hijau_14532D",
  "#145A32": "hijau_145A32",
  "#558B2F": "lime_558B2F",
  "#7CB342": "lime_7CB342",
  "#33691E": "lime_33691E",
  "#F1F8E9": "lime_F1F8E9",
  "#F0F7F1": "sage_F0F7F1",
  "#CFDFD0": "sage_CFDFD0",
  "#8AA78E": "sage_8AA78E",
  "#AABAAA": "sage_AABAAA",
  "#DCE8D5": "sage_DCE8D5",
  "#B5CBB8": "sage_B5CBB8",
  "#D9E7DA": "sage_D9E7DA",
  "#D9E2D9": "sage_D9E2D9",
  "#D6E3DC": "sage_D6E3DC",
  "#CBD5D0": "sage_CBD5D0",
  "#F1F5F4": "sage_F1F5F4",
  "#F2F5F2": "sage_F2F5F2",
  "#F8FAF9": "sage_F8FAF9",
  "#A8BDB6": "sage_A8BDB6",
  "#B8C5BA": "sage_B8C5BA",
  "#C8DAD5": "sage_C8DAD5",
  "#AA3333": "merah_AA3333",
  "#B42318": "merah_B42318",
  "#B71C1C": "merah_B71C1C",
};

// ---------- Warna dengan alpha: hanya backdrop modal/dialog & bayangan ----------
const RGBA = {
  "rgba(0,0,0,0.4)": "latarModal",
  "rgba(0,0,0,0.45)": "latarModal",
  "rgba(0,0,0,0.5)": "latarModal",
  "rgba(0,0,0,0.68)": "latarKamera",
  "rgba(12,24,16,0.58)": "latarDialogWeb",
  "rgba(0,0,0,0.28)": "bayangan",
};
const NILAI_RGBA = {
  latarModal: "rgba(0,0,0,0.45)",
  latarKamera: "rgba(0,0,0,0.68)",
  latarDialogWeb: "rgba(12,24,16,0.58)",
  bayangan: "rgba(0,0,0,0.28)",
};

// ---------- Alias semantik (opsional, untuk kode baru) ----------
const ALIAS = {
  primary: "#1B5E20",
  primaryMuda: "#2E7D32",
  aksen: "#C8E6C9",
  aksenPucat: "#E8F5E9",
  teksRedup: "#757575",
  garisInput: "#BDBDBD",
  sukses: "#2E7D32",
  bahaya: "#C62828",
  bahayaMuda: "#FFEBEE",
  peringatan: "#E65100",
  peringatanMuda: "#FFF3E0",
  info: "#1565C0",
  infoMuda: "#E3F2FD",
  unguAksen: "#6A1B9A",
};

// ---------- 1. Tulis tema.ts ----------
function normHex(h) {
  h = h.replace(/^#/, "").toUpperCase();
  if (h.length === 3 || h.length === 4) h = h.split("").map((c) => c + c).join("");
  if (h.length === 8) h = h.slice(0, 6);
  return "#" + h;
}

// Nilai token boleh dialihkan dari hex kanoniknya untuk menajamkan
// hierarki visual (mis. border lebih tegas, latar lebih kontras).
const NILAI_OVERRIDE = {
  garis: "#BDBDBD",
  latar: "#ECEFF1",
};

const entries = Object.entries(PETA).map(([hex, name]) => ({
  hex: NILAI_OVERRIDE[name] ?? normHex(hex),
  name,
}));
// grupkan berdasarkan prefiks nama (fam_) atau nama khusus
const KELUARGA_ORDER = [
  "putih","hitam","teks","teksLembut","teksPudar","teksPudar2","garis","latar","abuMuda","nonaktif",
  "hijauTua","hijau","hijauGelap","hijauMuda","hijauPucat","hijauTerang",
  "merah","merahTua","merahMuda","oranyeTua","oranyePucat","biru","biruMuda","ungu","cokelat",
];
const byFam = new Map();
for (const e of entries) {
  const fam = e.name.includes("_") ? e.name.split("_")[0] : "__inti";
  if (!byFam.has(fam)) byFam.set(fam, []);
  byFam.get(fam).push(e);
}
const famNames = [...byFam.keys()].sort((a, b) => {
  const ia = KELUARGA_ORDER.indexOf(a === "__inti" ? "" : a);
  const ib = KELUARGA_ORDER.indexOf(b === "__inti" ? "" : b);
  if (a === "__inti") return -1;
  if (b === "__inti") return 1;
  if (ia >= 0 && ib >= 0) return ia - ib;
  if (ia >= 0) return -1;
  if (ib >= 0) return 1;
  return a.localeCompare(b);
});

let tema = `/**
 * tema.ts — SATU-SATUNYA sumber warna untuk seluruh aplikasi Cabai Manager.
 *
 * ATURAN KERAS:
 *  - Dilarang menulis literal warna ("#rrggbb", "rgb()", "rgba()") di file lain.
 *    Semua warna wajib lewat \`warna.*\` dari file ini.
 *  - Semua warna tampilan berupa warna solid (opaque).
 *    Pengecualian hanya untuk latar backdrop modal/dialog (latarModal,
 *    latarKamera, latarDialogWeb) dan bayangan (bayangan) — itu bukan
 *    warna elemen, melainkan efek di belakang konten.
 *  - File ini dihasilkan otomatis oleh scripts/tema-dan-codemod.cjs.
 *    Ubah peta warna di script tersebut lalu jalankan ulang codemod.
 */
export const warna = {
`;
for (const fam of famNames) {
  const list = byFam.get(fam).sort((a, b) => a.name.localeCompare(b.name));
  const judul = fam === "__inti"
    ? "  // ---------- Warna inti ----------"
    : `  // ---------- Keluarga: ${fam} ----------`;
  tema += judul + "\n";
  for (const e of list) tema += `  ${e.name}: "${e.hex}",\n`;
}
tema += `  // ---------- Backdrop & bayangan (satu-satunya alpha yang diizinkan) ----------\n`;
for (const [name, val] of Object.entries(NILAI_RGBA)) tema += `  ${name}: "${val}",\n`;
tema += `  // ---------- Alias semantik ----------\n`;
for (const [name, hex] of Object.entries(ALIAS)) tema += `  ${name}: "${normHex(hex)}",\n`;
tema += `} as const;

export type NamaWarna = keyof typeof warna;
`;
fs.mkdirSync(path.dirname(OUT_TEMA), { recursive: true });
fs.writeFileSync(OUT_TEMA, tema, "utf8");
console.log("tema.ts ditulis:", entries.length, "warna +", Object.keys(NILAI_RGBA).length, "alpha +", Object.keys(ALIAS).length, "alias");

// ---------- 2. Codemod ----------
const LOOKUP = new Map();
for (const [hex, name] of Object.entries(PETA)) LOOKUP.set(normHex(hex), name);
for (const [src, name] of Object.entries(RGBA)) LOOKUP.set(src, name);

const RE_WHOLE_COLOR = /^#[0-9A-Fa-f]{3,8}$|^rgba?\([^)]*\)$/;
const RE_HAS_COLOR = /#[0-9A-Fa-f]{3,8}\b|rgba?\([^)]*\)/;

function normColorToken(tok) {
  tok = tok.trim();
  if (tok.startsWith("#")) return normHex(tok);
  return "rgba(" + tok.slice(tok.indexOf("(") + 1).replace(/\s+/g, "");
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name) && e.name !== "tema.ts") out.push(p);
  }
  return out;
}

const files = [...walk(path.join(ROOT, "src")), path.join(ROOT, "App.tsx")];
const laporan = [];
let totalGanti = 0;

for (const file of files) {
  const teks = fs.readFileSync(file, "utf8");
  const sisa = [];
  let ganti = 0;
  let i = 0;
  const n = teks.length;
  const out = [];
  // mode: code | tpl | line | block | regex
  // stack untuk ${} di template: {exprDepth}
  const exprStack = [];
  let mode = "code";
  let exprDepth = 0;
  let lastSig = "";   // char non-spasi terakhir di mode code
  let lastWord = "";  // identifier terakhir (untuk keyword)

  function scanString(q) {
    // i menunjuk quote pembuka; kembalikan index setelah quote penutup
    let j = i + 1;
    while (j < n) {
      if (teks[j] === "\\") { j += 2; continue; }
      if (teks[j] === q) return j + 1;
      j++;
    }
    return n;
  }

  while (i < n) {
    const c = teks[i];
    const c2 = teks[i + 1];

    if (mode === "line") {
      out.push(c);
      if (c === "\n") { mode = "code"; lastSig = "\n"; lastWord = ""; }
      i++;
      continue;
    }
    if (mode === "block") {
      out.push(c);
      if (c === "*" && c2 === "/") { out.push("/"); i += 2; mode = "code"; continue; }
      i++;
      continue;
    }
    if (mode === "regex") {
      out.push(c);
      if (c === "\\") { if (i + 1 < n) { out.push(teks[i + 1]); i += 2; continue; } i++; continue; }
      if (c === "[") { mode = "regexClass"; i++; continue; }
      if (c === "/") {
        // flag regex
        i++;
        while (i < n && /[a-z]/i.test(teks[i])) { out.push(teks[i]); i++; }
        mode = "code"; lastSig = "/"; lastWord = "";
        continue;
      }
      i++; continue;
    }
    if (mode === "regexClass") {
      out.push(c);
      if (c === "\\") { if (i + 1 < n) { out.push(teks[i + 1]); i += 2; continue; } i++; continue; }
      if (c === "]") mode = "regex";
      i++; continue;
    }
    if (mode === "tpl") {
      if (c === "\\") { out.push(c, teks[i + 1] ?? ""); i += 2; continue; }
      if (c === "`") { out.push(c); i++; mode = "code"; lastSig = "`"; lastWord = ""; continue; }
      if (c === "$" && c2 === "{") {
        out.push(c, c2); i += 2;
        exprStack.push({ ret: "tpl", depth: exprDepth });
        mode = "code"; exprDepth = 0; lastSig = "{"; lastWord = "";
        continue;
      }
      // coba token warna di teks mentah template
      const rest = teks.slice(i);
      const mRgba = /^rgba?\([^)]*\)/.exec(rest);
      const mHex = /^#[0-9A-Fa-f]{3,8}\b/.exec(rest);
      const m = mRgba ?? mHex;
      if (m) {
        const key = normColorToken(m[0]);
        const name = LOOKUP.get(key);
        if (name) { out.push("${warna." + name + "}"); ganti++; i += m[0].length; continue; }
        sisa.push(m[0]);
      }
      out.push(c); i++; continue;
    }

    // mode === "code"
    if (c === "/") {
      if (c2 === "/") { out.push(c, c2); i += 2; mode = "line"; continue; }
      if (c2 === "*") { out.push(c, c2); i += 2; mode = "block"; continue; }
      const REGEX_AFTER = new Set("=(:,[!&|?{};+-*%^~<>\n".split(""));
      const KEYWORDS = new Set(["return","typeof","case","in","of","new","delete","void","throw","else","do","yield","await","instanceof"]);
      const mulaiRegex = lastSig === "" || REGEX_AFTER.has(lastSig) || KEYWORDS.has(lastWord);
      if (mulaiRegex) { mode = "regex"; out.push(c); i++; lastSig = "/"; lastWord = ""; continue; }
      out.push(c); i++; lastSig = "/"; lastWord = ""; continue;
    }
    if (c === "'" || c === '"') {
      const q = c;
      const end = scanString(q);
      const raw = teks.slice(i, end);
      const inner = raw.slice(1, -1);
      if (RE_WHOLE_COLOR.test(inner)) {
        const key = normColorToken(inner);
        const name = LOOKUP.get(key);
        if (name) { out.push("warna." + name); ganti++; i = end; lastSig = "a"; lastWord = "warna"; continue; }
        sisa.push(inner);
      } else if (RE_HAS_COLOR.test(inner)) {
        sisa.push(raw.slice(0, 80));
      }
      out.push(raw); i = end; lastSig = q; lastWord = ""; continue;
    }
    if (c === "`") { out.push(c); i++; mode = "tpl"; lastSig = "`"; lastWord = ""; continue; }
    if (c === "{") { exprDepth++; out.push(c); i++; lastSig = "{"; lastWord = ""; continue; }
    if (c === "}") {
      if (exprDepth > 0) { exprDepth--; out.push(c); i++; lastSig = "}"; lastWord = ""; continue; }
      const top = exprStack[exprStack.length - 1];
      if (top && top.ret === "tpl") {
        exprStack.pop();
        mode = "tpl"; exprDepth = top.depth;
        out.push(c); i++; continue;
      }
      out.push(c); i++; lastSig = "}"; lastWord = ""; continue;
    }
    out.push(c); i++;
    if (/[A-Za-z0-9_$]/.test(c)) { lastWord = (lastWord + c).slice(-24); lastSig = c; }
    else { lastSig = c; lastWord = ""; }
  }

  if (ganti === 0) continue;

  let hasil = out.join("");
  // tambahkan import bila belum ada
  if (!/from\s+["'][^"']*tema["']/.test(hasil)) {
    let rel = path.relative(path.dirname(file), path.join(ROOT, "src", "lib", "tema")).replace(/\\/g, "/");
    if (!rel.startsWith(".")) rel = "./" + rel;
    const imp = `import { warna } from "${rel}";`;
    // sisipkan setelah baris yang menutup statement import terakhir
    const lines = hasil.split("\n");
    let lastImport = -1;
    for (let k = 0; k < Math.min(lines.length, 120); k++) {
      const t = lines[k].trim();
      if (/from\s+["'][^"']+["'];?\s*$/.test(t) || /^import\s+["'][^"']+["'];?\s*$/.test(t) || /^import\s+type\b/.test(t)) {
        lastImport = k;
      } else if (lastImport >= 0 && t !== "") {
        break;
      }
    }
    if (lastImport >= 0) lines.splice(lastImport + 1, 0, imp);
    else lines.unshift(imp);
    hasil = lines.join("\n");
  }
  fs.writeFileSync(file, hasil, "utf8");
  totalGanti += ganti;
  laporan.push(`${path.relative(ROOT, file)}: ${ganti} ganti${sisa.length ? " | SISA: " + [...new Set(sisa)].slice(0, 8).join(" ; ") : ""}`);
}

console.log("Total penggantian:", totalGanti);
for (const l of laporan) console.log(l);
