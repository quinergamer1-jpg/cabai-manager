import { assertIntegerRupiah } from "./modal.ts";

export interface BiayaAktivitasInput {
  nama: string;
  jumlah: number;
  metode: "tunai" | "transfer" | "cadangan" | "hutang";
  pihak: string;
}

export interface KonteksUtangAktivitas {
  siklusId: string;
  tanggal: string;
  referensiId: string;
  createdBy: string | null;
  kegiatan?: string;
}

export interface BarisUtangAktivitas {
  siklus_id: string;
  tanggal: string;
  pihak: string;
  jenis: "lainnya";
  barang_jasa: string;
  jumlah: number;
  keterangan: string;
  referensi_tabel: "aplikasi";
  referensi_id: string;
  created_by: string | null;
}

/** Biaya aktivitas yang belum dibayar hanya menjadi utang, bukan arus kas/biaya. */
export function buatUtangBiayaAktivitas(
  biaya: BiayaAktivitasInput[],
  konteks: KonteksUtangAktivitas,
): BarisUtangAktivitas[] {
  return biaya
    .filter((item) => item.metode === "hutang" && item.jumlah > 0)
    .map((item) => {
      assertIntegerRupiah(item.jumlah, "jumlah utang aktivitas");
      const pihak = item.pihak.trim();
      if (!pihak) throw new Error("Nama pihak pemberi hutang wajib diisi.");
      return {
        siklus_id: konteks.siklusId,
        tanggal: konteks.tanggal,
        pihak,
        jenis: "lainnya",
        barang_jasa: `${item.nama.trim()} — ${konteks.kegiatan?.trim() || "Biaya aktivitas lapangan"}`,
        jumlah: item.jumlah,
        keterangan: "Biaya aktivitas lapangan",
        referensi_tabel: "aplikasi",
        referensi_id: konteks.referensiId,
        created_by: konteks.createdBy,
      };
    });
}
