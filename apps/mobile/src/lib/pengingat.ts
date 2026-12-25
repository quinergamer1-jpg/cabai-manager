// lib/pengingat.ts
// Logika pengingat aktivitas lapangan berbasis jadwal & aktivitas terakhir.

export interface PengingatItem {
  jenis: "kocor" | "semprot_darurat" | "semprot_nutrisi" | "pupuk_susulan" | "dana_investor";
  pesan: string;
  tanggalTarget: string;
  sudahDilakukan: boolean;
  petakCount?: number;
}

export const JADWAL_DEFAULT = {
  kocor: 7,
  semprotDarurat: 3,
  semprotNutrisi: 10,
  pupukSusulan: 7,
};

export function hitungPengingatCerdas(params: {
  siklusId: string;
  hst: number | null;
  aplikasiList: Array<{ id: string; jenis: string; tanggal: string; petak_id: string | null }>;
  pengingatLog: Array<{ jenis: string; tanggal: string; petak_id: string | null }>;
  petakCount: number;
}): PengingatItem[] {
  const { hst, aplikasiList, pengingatLog, petakCount } = params;
  const pengingat: PengingatItem[] = [];
  const today = new Date().toISOString().slice(0, 10);

  if (hst === null || hst <= 0) {
    return pengingat;
  }

  const jenisList: Array<{ jenis: string; jadwal: number; label: string }> = [
    { jenis: "kocor", jadwal: JADWAL_DEFAULT.kocor, label: "🌱 Kocor" },
    { jenis: "semprot_darurat", jadwal: JADWAL_DEFAULT.semprotDarurat, label: "⚠️ Semprot Darurat" },
    { jenis: "semprot_nutrisi", jadwal: JADWAL_DEFAULT.semprotNutrisi, label: "🌿 Semprot Nutrisi" },
    { jenis: "pupuk_susulan", jadwal: JADWAL_DEFAULT.pupukSusulan, label: "💊 Pupuk Susulan" },
  ];

  for (const item of jenisList) {
    const aktivitasTerakhir = aplikasiList.find((a) => a.jenis === item.jenis);
    let hariSejakTerakhir = hst;

    if (aktivitasTerakhir) {
      const tanggalTerakhir = new Date(aktivitasTerakhir.tanggal);
      const hariSejak = Math.floor((new Date(today).getTime() - tanggalTerakhir.getTime()) / 86400000);
      hariSejakTerakhir = hariSejak;
    }

    if (hariSejakTerakhir >= item.jadwal) {
      const tanggalTarget = new Date(new Date(today).getTime() + (item.jadwal - hariSejakTerakhir) * 86400000)
        .toISOString()
        .slice(0, 10);

      const sudahDilakukanHariIni = pengingatLog.some(
        (log) => log.jenis === item.jenis && log.tanggal === today,
      );
      const petakDilakukanHariIni = pengingatLog.filter(
        (log) => log.jenis === item.jenis && log.tanggal === today,
      ).length;

      pengingat.push({
        jenis: item.jenis as PengingatItem["jenis"],
        pesan: `${item.label} - ${petakCount > 0 ? `Perlu ${petakCount} petak` : "Perlu dilakukan"}`,
        tanggalTarget,
        sudahDilakukan: sudahDilakukanHariIni,
        petakCount: petakDilakukanHariIni,
      });
    }
  }

  return pengingat;
}
