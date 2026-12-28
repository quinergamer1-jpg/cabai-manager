// lib/pengingat.ts
// Logika pengingat aktivitas lapangan berbasis jadwal & aktivitas terakhir.

export interface PengingatItem {
  jenis: "kocor" | "semprot_darurat" | "semprot_nutrisi" | "pupuk_susulan" | "penyiraman" | "dana_investor";
  pesan: string;
  tanggalTarget: string;
  sudahDilakukan: boolean;
  petakCount?: number;
  detail?: string;
  saran?: string;
}

export const JADWAL_DEFAULT = {
  kocor: 7,
  semprotDarurat: 3,
  semprotNutrisi: 10,
  pupukSusulan: 7,
};

export interface JadwalPengingat {
  kocor?: number | null;
  semprotDarurat?: number | null;
  semprotNutrisi?: number | null;
  pupukSusulan?: number | null;
  penyiraman?: number | null;
}

export interface AktivitasTerakhir {
  id: string;
  jenis: string;
  tanggal: string;
  petak_id: string | null;
  catatan?: string | null;
  produkNama?: string | null;
}

const SARAN_PER_JENIS: Record<string, string> = {
  kocor: "Cek tanaman & pengamatan hama terakhir. Pakai produk kocor yang biasa dipakai dan catat takarannya.",
  semprot_darurat: "Cek pengamatan hama/penyakit terakhir. Semprot sesuai gejala, lalu catat gejala & hasilnya.",
  semprot_nutrisi: "Semprot nutrisi sesuai takaran produk. Catat cuaca dan kondisi tanaman.",
  pupuk_susulan: "Cek stok pupuk susulan & takaran. Catat jumlah yang dipakai per petak.",
  penyiraman: "Siram sesuai kebutuhan tanaman & cuaca. Catat volume air per petak.",
};

export function hitungPengingatCerdas(params: {
  siklusId: string;
  hst: number | null;
  aplikasiList: AktivitasTerakhir[];
  pengingatLog: Array<{ jenis: string; tanggal: string; petak_id: string | null }>;
  petakCount: number;
  jadwal?: JadwalPengingat;
}): PengingatItem[] {
  const { hst, aplikasiList, pengingatLog, petakCount, jadwal } = params;
  const pengingat: PengingatItem[] = [];
  const today = new Date().toISOString().slice(0, 10);

  if (hst === null || hst <= 0) {
    return pengingat;
  }

  const jenisList: Array<{ jenis: string; kunci: keyof JadwalPengingat; label: string }> = [
    { jenis: "kocor", kunci: "kocor", label: "🌱 Kocor" },
    { jenis: "semprot_darurat", kunci: "semprotDarurat", label: "⚠️ Semprot Darurat" },
    { jenis: "semprot_nutrisi", kunci: "semprotNutrisi", label: "🌿 Semprot Nutrisi" },
    { jenis: "pupuk_susulan", kunci: "pupukSusulan", label: "💊 Pupuk Susulan" },
    // Penyiraman opt-in: hanya diingat bila interval diatur (>0), tanpa default.
    { jenis: "penyiraman", kunci: "penyiraman", label: "💧 Penyiraman" },
  ];

  for (const item of jenisList) {
    const interval = Number(jadwal?.[item.kunci]) > 0 ? Number(jadwal?.[item.kunci]) : null;
    const defaultHari = JADWAL_DEFAULT[item.kunci as keyof typeof JADWAL_DEFAULT];
    // Aktivitas tanpa default (mis. penyiraman) nonaktif bila interval kosong.
    if (interval == null && defaultHari == null) continue;
    const jadwalHari = interval ?? defaultHari;
    const jenisAktivitas = (j: string) =>
      j === "semprot_darurat" || j === "semprot_nutrisi" ? "semprot" : j;
    const aktivitasTerakhir = aplikasiList.find((a) => jenisAktivitas(a.jenis) === jenisAktivitas(item.jenis));
    let hariSejakTerakhir = hst;

    if (aktivitasTerakhir) {
      const tanggalTerakhir = new Date(aktivitasTerakhir.tanggal);
      const hariSejak = Math.floor((new Date(today).getTime() - tanggalTerakhir.getTime()) / 86400000);
      hariSejakTerakhir = hariSejak;
    }

    if (hariSejakTerakhir >= jadwalHari) {
      const tanggalTarget = new Date(new Date(today).getTime() + (jadwalHari - hariSejakTerakhir) * 86400000)
        .toISOString()
        .slice(0, 10);

      const sudahDilakukanHariIni = pengingatLog.some(
        (log) => jenisAktivitas(log.jenis) === jenisAktivitas(item.jenis) && log.tanggal === today,
      );
      const petakDilakukanHariIni = pengingatLog.filter(
        (log) => jenisAktivitas(log.jenis) === jenisAktivitas(item.jenis) && log.tanggal === today,
      ).length;

      const detailParts: string[] = [];
      if (aktivitasTerakhir) {
        detailParts.push(`Terakhir ${aktivitasTerakhir.tanggal}`);
        if (aktivitasTerakhir.produkNama) detailParts.push(aktivitasTerakhir.produkNama);
        if (aktivitasTerakhir.catatan) detailParts.push(aktivitasTerakhir.catatan);
      } else {
        detailParts.push("Belum pernah dilakukan");
      }

      pengingat.push({
        jenis: item.jenis as PengingatItem["jenis"],
        pesan: `${item.label} - ${petakCount > 0 ? `Perlu ${petakCount} petak` : "Perlu dilakukan"}`,
        tanggalTarget,
        sudahDilakukan: sudahDilakukanHariIni,
        petakCount: petakDilakukanHariIni,
        detail: detailParts.join(" · "),
        saran: SARAN_PER_JENIS[item.jenis],
      });
    }
  }

  return pengingat;
}
