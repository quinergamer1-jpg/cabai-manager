const zonaWib = "Asia/Jakarta";

function parseTanggalWib(tanggal: string | Date): Date | null {
  if (tanggal instanceof Date) return Number.isNaN(tanggal.getTime()) ? null : tanggal;
  if (/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
    const [tahun, bulan, hari] = tanggal.split("-").map(Number);
    const cek = new Date(Date.UTC(tahun, bulan - 1, hari));
    if (cek.getUTCFullYear() !== tahun || cek.getUTCMonth() !== bulan - 1 || cek.getUTCDate() !== hari) return null;
    return new Date(`${tanggal}T12:00:00+07:00`);
  }
  const nilai = new Date(tanggal);
  return Number.isNaN(nilai.getTime()) ? null : nilai;
}

/** Tanggal transaksi untuk layar, nota, PDF, dan laporan: hari + tanggal Masehi WIB. */
export function formatTanggalLengkap(tanggal: string | Date, hijriah = false): string {
  const nilai = parseTanggalWib(tanggal);
  if (!nilai) return typeof tanggal === "string" ? tanggal : "-";
  const masehi = new Intl.DateTimeFormat("id-ID", {
    calendar: "gregory", timeZone: zonaWib, weekday: "long", day: "numeric", month: "long", year: "numeric",
  }).format(nilai);
  if (!hijriah) return masehi;

  for (const calendar of ["islamic-umalqura", "islamic"] as const) {
    try {
      const formatter = new Intl.DateTimeFormat(`id-ID-u-ca-${calendar}-nu-latn`, {
        calendar, timeZone: zonaWib, day: "numeric", month: "long", year: "numeric",
      });
      const hasil = formatter.format(nilai);
      if (formatter.resolvedOptions().calendar === calendar && hasil) return `${masehi} · ${hasil}`;
    } catch {
      // Coba kalender Islam umum jika implementasi runtime tidak menyediakan Umm al-Qura.
    }
  }
  return `${masehi} · Hijriah tidak tersedia di perangkat ini`;
}
