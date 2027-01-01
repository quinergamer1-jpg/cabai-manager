// Teks informatif rencana kerja siklus untuk investor & pengelola.
// Konten statis (bukan data ledger) — sumber tunggal agar layar investor
// dan Beranda pengelola menampilkan kata yang sama. Ubah di sini bila SOP berubah.

export interface VarianKegiatan {
  label: string;
  kegiatan: string[];
  // true = hanya untuk lahan baru (siklus pertama), false = lahan bekas.
  // undefined = selalu tampil.
  untukLahanBaru?: boolean;
}

export interface TahapKerja {
  judul: string;
  deskripsi: string;
  kegiatan?: string[];
  varian?: VarianKegiatan[];
  catatan?: string;
}

export const TUJUAN_BUDIDAYA =
  "Siklus ini adalah budidaya cabai dengan sistem patungan. Dana investor dipakai untuk operasional lahan dari persiapan hingga panen. Bagian Anda dihitung dari kontribusi aktual terhadap modal yang tercatat. Berikut gambaran pekerjaan yang akan dilakukan selama siklus berjalan.";

export const CATATAN_RENCANA =
  "Jadwal dan rincian kegiatan dapat berubah mengikuti kondisi lapangan dan cuaca. Semua aktivitas yang benar-benar dilakukan tercatat dan dapat dilihat pada tab Aktivitas/Laporan.";

export const PRA_TANAM_SIKLUS_PERTAMA: VarianKegiatan = {
  label: "Siklus pertama di lahan",
  untukLahanBaru: true,
  kegiatan: [
    "Olah tanah dan pembentukan bedengan/lubang tanam",
    "Pengapuran dan pemupukan dasar",
    "Pemasangan mulsa",
    "Semai bibit dan penanaman",
    "Pemasangan ajir/penopang tanaman",
  ],
};

export const PRA_TANAM_SIKLUS_LANJUTAN: VarianKegiatan = {
  label: "Siklus berikutnya di lahan yang sama",
  untukLahanBaru: false,
  kegiatan: [
    "Pembelian bibit siap tanam",
    "Penanaman langsung — ajir dan media tanam sudah tersedia",
    "Tanpa olah tanah dan tanpa pemasangan mulsa ulang",
  ],
};

export const RENCANA_KERJA_SIKLUS: TahapKerja[] = [
  {
    judul: "1. Persiapan & Pra-tanam",
    deskripsi: "Pekerjaan sebelum bibit ditanam.",
    varian: [PRA_TANAM_SIKLUS_PERTAMA, PRA_TANAM_SIKLUS_LANJUTAN],
  },
  {
    judul: "2. Pertumbuhan Tanaman",
    deskripsi: "Perawatan rutin selama tanaman tumbuh.",
    kegiatan: [
      "Kocor pupuk sejak awal tanam",
      "Penyiraman saat kondisi kemarau",
      "Penyiangan gulma",
      "Pemupukan susulan berkala",
      "Pruning tanaman",
      "Semprot nutrisi mulai sejak fase vegetatif",
      "Pengamatan kesehatan tanaman mulai sejak fase vegetatif",
      "Pengendalian hama sejak 7 hari setelah tanam",
    ],
  },
  {
    judul: "3. Perawatan Generatif",
    deskripsi: "Masa pembentukan bunga dan buah.",
    kegiatan: [
      "Kocor pupuk untuk memacu bunga dan pembentukan buah (berlanjut dari tahap sebelumnya)",
      "Semprot pestisida/fungisida sesuai pengamatan",
      "Pengamatan kesehatan tanaman dan pemantauan cuaca",
    ],
    catatan: "Beberapa kegiatan dari tahap sebelumnya tetap berjalan.",
  },
  {
    judul: "4. Panen & Penjualan",
    deskripsi: "Pemetikan dilakukan berkala sesuai jadwal panen.",
    kegiatan: [
      "Petik berkala sesuai jadwal selama musim panen",
      "Sortir grade, penimbangan, dan packing",
      "Penjualan harian ke pembeli",
      "Semprot dan pemupukan susulan tetap berjalan selama panen",
    ],
  },
  {
    judul: "5. Pascapanen & Penutupan",
    deskripsi: "Setelah panen hingga siklus ditutup.",
    kegiatan: [
      "Perawatan tanaman lanjutan agar siap panen berikutnya",
      "Rekap total hasil panen dan omzet realisasi",
      "Perhitungan pengembalian modal investor",
      "Setelah modal kembali: pembagian laba untuk investor dan pengelola",
      "Penutupan siklus dan laporan akhir",
    ],
  },
];

// Ringkasan satu baris untuk Beranda pengelola.
export const RINGKASAN_TAHAP_RENCANA = RENCANA_KERJA_SIKLUS.map((t) => t.judul).join(" → ");

// Pilih varian kegiatan yang relevan: lahanBaru null/kosong = tampilkan semua.
export function varianUntukLahanBaru(
  varian: VarianKegiatan[] | undefined,
  lahanBaru: boolean | null | undefined,
): VarianKegiatan[] {
  const daftar = varian ?? [];
  if (lahanBaru == null) return daftar;
  return daftar.filter((v) => v.untukLahanBaru == null || v.untukLahanBaru === lahanBaru);
}
