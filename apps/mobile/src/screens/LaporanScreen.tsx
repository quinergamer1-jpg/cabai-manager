import React, { useCallback, useEffect, useState } from "react";
import { warna } from "../lib/tema";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { cekStatusDana, hitungKebutuhanTunai, hitungPersentaseTerdampak, ringkasStokProdukSiklus } from "@cabai/core";
import { supabase } from "../lib/supabase";
import { fetchSiklusAktif } from "../lib/siklusAktif";
import { formatPersenBps, formatRupiah } from "../lib/format";
import { getErrMsg, getPenggunaNama, hitungHst, todayIso } from "../lib/utils";
import { useModalTtd, type PihakTtd } from "../components/TtdMultiModal";
import { hitungProyeksiBerjalan } from "../lib/proyeksi";
import { muatDataBiayaBerjalan } from "../lib/biayaBerjalan";
import { muatLaporanPembelian } from "../lib/laporanPembelian";
import { tampilkanError } from "../lib/konfirmasi";
import {
  cetakLaporanAktivitas,
  cetakLaporanArusKasAkun,
  cetakLaporanBiayaAktivitas,
  cetakLaporanBiayaBerjalan,
  cetakLaporanCuaca,
  cetakLaporanKesehatan,
  cetakLaporanModal,
  cetakLaporanPanen,
  cetakLaporanPemakaian,
  cetakLaporanProyeksi,
  cetakLaporanRiwayatLahan,
  cetakLaporanStokPembelian,
  cetakLaporanPembelianRinci,
  cetakLaporanUtangPiutang,
} from "../lib/cetak";

type JenisLaporan =
  | "aktivitas"
  | "panen"
  | "stok"
  | "pembelian_rinci"
  | "modal"
  | "utang"
  | "biaya"
  | "kas"
  | "kesehatan"
  | "proyeksi"
  | "pemakaian"
  | "cuaca"
  | "lahan"
  | "biaya_berjalan";

const JENIS_LABEL: Record<JenisLaporan, string> = {
  aktivitas: "Aktivitas",
  panen: "Panen",
  stok: "Stok & Pembelian",
  pembelian_rinci: "Pembelian Produk Rinci",
  modal: "Penerimaan Modal",
  utang: "Utang & Piutang",
  biaya: "Biaya per Aktivitas",
  kas: "Arus Kas per Akun",
  kesehatan: "Kesehatan Lahan",
  proyeksi: "Proyeksi Siklus",
  pemakaian: "Pemakaian Produk",
  cuaca: "Cuaca",
  lahan: "Riwayat Lahan",
  biaya_berjalan: "Biaya Berjalan",
};

interface SiklusRingkas {
  id: string;
  nama: string;
  tanggal_mulai: string | null;
  kebutuhan_modal: number;
  aset_nilai: number;
  batas_status_dana: string;
  persen_minimum_dana: number;
  target_kg: number | null;
  target_omzet: number | null;
}

export default function LaporanScreen({
  onBack,
  onBukaBiayaBerjalan,
}: {
  onBack: () => void;
  onBukaBiayaBerjalan?: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [siklus, setSiklus] = useState<SiklusRingkas | null>(null);
  const [daftarSiklus, setDaftarSiklus] = useState<SiklusRingkas[]>([]);
  const [jenis, setJenis] = useState<JenisLaporan>("aktivitas");
  const [rentang, setRentang] = useState<"minggu" | "bulan" | "siklus">("bulan");
  const [generating, setGenerating] = useState(false);
  const [filterBeli, setFilterBeli] = useState({ toko: "", produk: "", merek: "", sumber: "", dari: "", sampai: "" });

  // Blok TTD bersama untuk semua laporan cetak
  const { mintaTtd, modalTtd } = useModalTtd();
  const [pengelolaNama, setPengelolaNama] = useState("");
  useEffect(() => {
    void getPenggunaNama().then((n) => {
      if (n) setPengelolaNama(n);
    });
  }, []);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const kolom = "id, nama, tanggal_mulai, kebutuhan_modal, aset_nilai, batas_status_dana, persen_minimum_dana, target_kg, target_omzet";
      const { data, error } = await supabase
        .from("siklus")
        .select(kolom)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const semua = (data ?? []) as unknown as SiklusRingkas[];
      setDaftarSiklus(semua);
      const aktif = await fetchSiklusAktif<SiklusRingkas>(kolom);
      setSiklus(aktif ?? semua[0] ?? null);
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal memuat siklus."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  function rentangTanggal(): { dari: string; sampai: string } {
    const sekarang = new Date();
    const sampai = todayIso();
    if (rentang === "minggu") {
      return {
        dari: new Date(sekarang.getTime() - 7 * 86400000).toISOString().slice(0, 10),
        sampai,
      };
    }
    if (rentang === "bulan") {
      return { dari: `${sampai.slice(0, 7)}-01`, sampai };
    }
    return { dari: "2000-01-01", sampai };
  }

  async function namaPetakMap(): Promise<Map<string, string>> {
    const { data } = await supabase
      .from("petak")
      .select("id, nama")
      .eq("siklus_id", siklus!.id);
    return new Map((data ?? []).map((p: any) => [p.id, p.nama]));
  }

  async function namaProdukMap(): Promise<Map<string, { nama: string; satuan: string }>> {
    const { data } = await supabase
      .from("produk")
      .select("id, nama, satuan_default")
      .is("deleted_at", null);
    return new Map(
      (data ?? []).map((p: any) => [p.id, { nama: p.nama, satuan: p.satuan_default }]),
    );
  }

  async function generatePdf() {
    if (!siklus) return;
    let { dari, sampai } = rentangTanggal();
    let jendela: Window | null = null;
    if (jenis === "pembelian_rinci") {
      if (filterBeli.dari || filterBeli.sampai) {
        const tanggalValid = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
        if (!tanggalValid(filterBeli.dari) || !tanggalValid(filterBeli.sampai) || filterBeli.dari > filterBeli.sampai) {
          tampilkanError("Periksa tanggal", "Isi tanggal awal dan akhir dengan format YYYY-MM-DD."); return;
        }
        dari = filterBeli.dari; sampai = filterBeli.sampai;
      }
      if (Platform.OS === "web" && typeof window !== "undefined") {
        jendela = window.open("", "_blank");
        if (!jendela) { tampilkanError("Cetak belum terbuka", "Izinkan jendela cetak pada peramban."); return; }
      }
    }
    // Pembungkus TTD: tiap cabang laporan mengisi `pihak` yang sesuai kolom TTD dokumennya.
    const pengelola = { peran: "Pengelola", nama: pengelolaNama || undefined };
    const saksi = { peran: "Saksi" };
    const saksiInvestor = { peran: "Saksi Investor" };
    const pihakPetugas = [{ peran: "Petugas Lapangan" }, pengelola];
    const pihakPetugasPanel = [{ peran: "Petugas" }, pengelola];
    const pihakSaksi = [pengelola, saksi];
    const pihakSaksiInvestor = [pengelola, saksiInvestor];
    const cetakTtd = (judul: string, pihak: PihakTtd[], params: object, cetak: (p: any) => void) =>
      mintaTtd({
        judul,
        ringkasan: [`Siklus: ${siklus.nama}`, `Periode: ${dari} s/d ${sampai}`],
        pihak,
        jalankan: (ttd) => cetak({ ...params, ttd }),
      });
    setGenerating(true);
    try {
      if (jenis === "pembelian_rinci") {
        const { rows, ringkasan } = await muatLaporanPembelian(siklus.id, dari, sampai, filterBeli);
        cetakTtd("Laporan Pembelian Produk", pihakPetugasPanel, { siklus: siklus.nama, dari, sampai, rows, ringkasan, jendela,
          filter: [filterBeli.toko && `Toko ${filterBeli.toko}`, filterBeli.produk && `Produk ${filterBeli.produk}`, filterBeli.merek && `Merek ${filterBeli.merek}`, filterBeli.sumber && `Sumber ${filterBeli.sumber}`].filter(Boolean).join(' · ') }, cetakLaporanPembelianRinci);
      } else if (jenis === "aktivitas") {
        const [{ data: app }, petakMap, produkMap, { data: ops }, { data: pk }] = await Promise.all([
          supabase
            .from("aplikasi")
            .select("tanggal, jenis, petak_id, produk_id, jumlah_habis, dosis, satuan_dosis, volume_air_liter, cuaca, suhu_c, target_serangan, operator_id, pekerja_ids, waktu, catatan")
            .eq("siklus_id", siklus.id)
            .gte("tanggal", dari)
            .lte("tanggal", sampai)
            .order("tanggal", { ascending: true }),
          namaPetakMap(),
          namaProdukMap(),
          supabase.from("pengguna").select("id, nama"),
          supabase.from("pekerja").select("id, nama").is("deleted_at", null),
        ]);
        const opMap = new Map((ops ?? []).map((o: any) => [o.id, o.nama]));
        const pkMap = new Map((pk ?? []).map((p: any) => [p.id, p.nama]));
        cetakTtd("Laporan Aktivitas Lapangan", pihakPetugas, {
          siklusNama: siklus.nama,
          dari,
          sampai,
          baris: (app ?? []).map((a: any) => ({
            tanggal: a.tanggal,
            waktu: a.waktu ? String(a.waktu).slice(0, 5) : null,
            hst: hitungHst(siklus.tanggal_mulai, a.tanggal),
            petak: a.petak_id ? petakMap.get(a.petak_id) ?? "-" : "Semua Petak",
            jenis: a.jenis,
            produk: produkMap.get(a.produk_id)?.nama ?? "-",
            jumlah: Number(a.jumlah_habis),
            satuan: produkMap.get(a.produk_id)?.satuan ?? a.satuan_dosis ?? "",
            dosis: a.dosis != null ? Number(a.dosis) : null,
            volumeAir: a.volume_air_liter != null ? Number(a.volume_air_liter) : null,
            cuaca: a.cuaca,
            suhu: a.suhu_c != null ? Number(a.suhu_c) : null,
            catatan: a.catatan ?? null,
            operator:
              Array.isArray(a.pekerja_ids) && a.pekerja_ids.length > 0
                ? a.pekerja_ids.map((id: string) => pkMap.get(id) ?? "?").join(", ")
                : a.operator_id
                  ? opMap.get(a.operator_id)
                  : undefined,
          })),
        }, cetakLaporanAktivitas);
      } else if (jenis === "panen") {
        const [petakMap] = await Promise.all([namaPetakMap()]);
        const { data: petik } = await supabase
          .from("petikan")
          .select("tanggal, kg, grade, harga_per_kg, omzet, pembeli, petak_id")
          .eq("siklus_id", siklus.id)
          .gte("tanggal", dari)
          .lte("tanggal", sampai)
          .order("tanggal", { ascending: true });
        cetakTtd("Laporan Panen", pihakPetugas, {
          siklusNama: siklus.nama,
          dari,
          sampai,
          targetKg: siklus.target_kg,
          targetOmzet: siklus.target_omzet,
          baris: (petik ?? []).map((p: any) => ({
            tanggal: p.tanggal,
            hst: hitungHst(siklus.tanggal_mulai, p.tanggal),
            petak: p.petak_id ? petakMap.get(p.petak_id) ?? "-" : "-",
            kg: Number(p.kg),
            grade: p.grade ?? "",
            harga_per_kg: Number(p.harga_per_kg),
            omzet: Number(p.omzet),
            pembeli: p.pembeli ?? "",
          })),
        }, cetakLaporanPanen);
      } else if (jenis === "stok") {
        const [produkMap, { data: beli }, { data: appSemua }, { data: beliSemua }] =
          await Promise.all([
            namaProdukMap(),
            supabase
              .from("pembelian")
              .select("tanggal, supplier, produk_id, jumlah, satuan, total, sumber_dana")
              .eq("siklus_id", siklus.id)
              .gte("tanggal", dari)
              .lte("tanggal", sampai)
              .order("tanggal", { ascending: true }),
            supabase
              .from("aplikasi")
              .select("produk_id, tanggal, jumlah_habis, created_at")
              .eq("siklus_id", siklus.id),
            supabase
              .from("pembelian")
              .select("produk_id, tanggal, jumlah, total, supplier, sumber_dana")
              .eq("siklus_id", siklus.id),
          ]);
        const stokSummary = ringkasStokProdukSiklus(
          (beliSemua ?? []).map((b) => ({ produk_id: b.produk_id, tanggal: b.tanggal, jumlah: Number(b.jumlah), total: Number(b.total) })),
          (appSemua ?? []).map((a) => ({ produk_id: a.produk_id, tanggal: a.tanggal, jumlah_habis: Number(a.jumlah_habis), created_at: a.created_at })),
        );
        const sumberPerProduk = new Map<string, { toko: Set<string>; dana: Set<string> }>();
        for (const b of beliSemua ?? []) {
          const s = sumberPerProduk.get(b.produk_id) ?? { toko: new Set<string>(), dana: new Set<string>() };
          if (b.supplier) s.toko.add(b.supplier);
          if (b.sumber_dana) s.dana.add(b.sumber_dana);
          sumberPerProduk.set(b.produk_id, s);
        }
        const stokRows = stokSummary.map((stok) => {
          const pid = stok.produk_id;
          const prod = produkMap.get(pid);
          const sumber = sumberPerProduk.get(pid);
          return {
            produk: prod?.nama ?? "-",
            satuan: prod?.satuan ?? "",
            masuk: stok.masuk,
            keluar: stok.terpakai,
            sisa: stok.sisa,
            toko: [...(sumber?.toko ?? [])].join(", ") || "-",
            sumberDana: [...(sumber?.dana ?? [])].join(", ") || "-",
            nilaiSisa: stok.estimasiNilaiSisa,
            nilaiSisaPasti: stok.nilaiSisaPasti,
          };
        });
        cetakTtd("Laporan Pembelian & Stok", pihakPetugas, {
          siklusNama: siklus.nama,
          dari,
          sampai,
          pembelian: (beli ?? []).map((b: any) => ({
            tanggal: b.tanggal,
            supplier: b.supplier ?? "",
            produk: produkMap.get(b.produk_id)?.nama ?? "-",
            jumlah: Number(b.jumlah),
            satuan: b.satuan ?? produkMap.get(b.produk_id)?.satuan ?? "",
            total: Number(b.total),
            sumber_dana: b.sumber_dana,
          })),
          stok: stokRows,
        }, cetakLaporanStokPembelian);
      } else if (jenis === "utang") {
        const [{ data: piu }, { data: piuPel }, { data: ut }, { data: utPel }, { data: piuKas }, { data: utKas }, { data: akunDana }] =
          await Promise.all([
            supabase
              .from("penjualan_piutang")
              .select("id, pembeli, jumlah, jatuh_tempo, status, created_at")
              .eq("siklus_id", siklus.id),
            supabase
              .from("penjualan_piutang_pelunasan")
              .select("id, piutang_id, tanggal, jumlah, metode, keterangan")
              .is("deleted_at", null),
            supabase
              .from("utang")
              .select("id, tanggal, pihak, jenis, barang_jasa, jumlah, status")
              .eq("siklus_id", siklus.id)
              .gte("tanggal", dari)
              .lte("tanggal", sampai)
              .is("deleted_at", null),
            supabase
              .from("utang_pelunasan")
              .select("id, utang_id, tanggal, jumlah, metode, akun_id, keterangan")
              .eq("siklus_id", siklus.id)
              .is("deleted_at", null),
            supabase.from("kas_masuk").select("referensi_id, akun_id").eq("sumber", "piutang").is("deleted_at", null),
            supabase.from("kas_keluar").select("referensi_id, akun_id").eq("tujuan", "pelunasan_utang").is("deleted_at", null),
            supabase.from("akun_dana").select("id, nama").is("deleted_at", null),
          ]);
        const pelPiu = new Map<string, number>();
        const idPiuSiklus = new Set((piu ?? []).map((p: any) => p.id));
        const piuAkun = new Map((piuKas ?? []).map((p: any) => [p.referensi_id, p.akun_id]));
        const utangAkunCadangan = new Map((utKas ?? []).map((p: any) => [p.referensi_id, p.akun_id]));
        const akunNama = new Map((akunDana ?? []).map((a: any) => [a.id, a.nama]));
        const riwayatPiu = new Map<string, any[]>();
        for (const p of piuPel ?? []) {
          if (!idPiuSiklus.has(p.piutang_id) || p.tanggal > sampai) continue;
          pelPiu.set(p.piutang_id, (pelPiu.get(p.piutang_id) ?? 0) + Number(p.jumlah));
          const arr = riwayatPiu.get(p.piutang_id) ?? [];
          const akunId = piuAkun.get(p.id);
          arr.push({ tanggal: p.tanggal, jumlah: Number(p.jumlah), metode: p.metode ?? "", sumber: "Uang masuk", akun: akunId ? akunNama.get(akunId) ?? "Akun tidak dikenal" : "", keterangan: p.keterangan ?? "" });
          riwayatPiu.set(p.piutang_id, arr);
        }
        const pelUt = new Map<string, number>();
        const riwayatUtang = new Map<string, any[]>();
        for (const p of utPel ?? []) {
          if (p.tanggal > sampai) continue;
          pelUt.set(p.utang_id, (pelUt.get(p.utang_id) ?? 0) + Number(p.jumlah));
          const arr = riwayatUtang.get(p.utang_id) ?? [];
          const akunId = p.akun_id ?? utangAkunCadangan.get(p.id);
          arr.push({ tanggal: p.tanggal, jumlah: Number(p.jumlah), metode: p.metode ?? "", sumber: p.akun_id ? "Kas / rekening" : "Cadangan", akun: akunId ? akunNama.get(akunId) ?? "Akun tidak dikenal" : "", keterangan: p.keterangan ?? "" });
          riwayatUtang.set(p.utang_id, arr);
        }
        cetakTtd("Laporan Utang & Piutang", pihakSaksi, {
          siklusNama: siklus.nama,
          dari,
          sampai,
          piutang: (piu ?? [])
            .filter((p: any) => (p.created_at ?? "").slice(0, 10) >= dari && (p.created_at ?? "").slice(0, 10) <= sampai)
            .map((p: any) => ({
              pembeli: p.pembeli,
              jumlah: Number(p.jumlah),
              terbayar: pelPiu.get(p.id) ?? 0,
              jatuh_tempo: p.jatuh_tempo ?? "",
              status: p.status,
              riwayat: (riwayatPiu.get(p.id) ?? []).sort((a, b) => a.tanggal.localeCompare(b.tanggal)),
            })),
          utang: (ut ?? []).map((u: any) => ({
            tanggal: u.tanggal,
            pihak: u.pihak,
            jenis: u.jenis,
            barang_jasa: u.barang_jasa ?? "",
            jumlah: Number(u.jumlah),
            terbayar: pelUt.get(u.id) ?? 0,
            status: u.status,
            riwayat: (riwayatUtang.get(u.id) ?? []).sort((a, b) => a.tanggal.localeCompare(b.tanggal)),
          })),
        }, cetakLaporanUtangPiutang);
      } else if (jenis === "biaya") {
        const { data: abs } = await supabase
          .from("v_absensi_aktif")
          .select("tanggal, kegiatan, jumlah_hari, upah")
          .eq("siklus_id", siklus.id)
          .gte("tanggal", dari)
          .lte("tanggal", sampai);
        const { data: keluar } = await supabase
          .from("pengeluaran")
          .select("tanggal, kategori, barang_jasa, kegiatan, total, sumber_dana")
          .eq("siklus_id", siklus.id)
          .gte("tanggal", dari)
          .lte("tanggal", sampai)
          .order("tanggal", { ascending: true });
        const perKeg = new Map<string, { upah: number; hari: number }>();
        for (const a of abs ?? []) {
          const k = (a.kegiatan ?? "").trim() || "Lainnya";
          const cur = perKeg.get(k) ?? { upah: 0, hari: 0 };
          cur.upah += Number(a.upah);
          cur.hari += Number(a.jumlah_hari);
          perKeg.set(k, cur);
        }
        cetakTtd("Laporan Biaya per Aktivitas", pihakSaksi, {
          siklusNama: siklus.nama,
          dari,
          sampai,
          upahPerKegiatan: [...perKeg.entries()]
            .map(([kegiatan, v]) => ({ kegiatan, upah: v.upah, hari: v.hari }))
            .sort((a, b) => b.upah - a.upah),
          pengeluaran: (keluar ?? []).map((k: any) => ({
            tanggal: k.tanggal,
            kategori: k.kategori,
            barang_jasa: k.barang_jasa,
            kegiatan: k.kegiatan ?? null,
            total: Number(k.total),
            sumber_dana: k.sumber_dana ?? "kas",
          })),
        }, cetakLaporanBiayaAktivitas);
      } else if (jenis === "biaya_berjalan") {
        const data = await muatDataBiayaBerjalan(siklus.id, sampai);
        if (!data) {
          Alert.alert("Kosong", "Tidak ada data siklus.");
          return;
        }
        cetakTtd("Biaya Berjalan", pihakSaksi, { data }, cetakLaporanBiayaBerjalan);
      } else if (jenis === "kas") {
        const { data: akun } = await supabase
          .from("akun_dana")
          .select("id, nama, jenis, saldo_awal, aktif");
        const akunIds = (akun ?? []).map((a: any) => a.id);
        const hariIni = todayIso();
        const invIds = await (async () => {
          const { data: invs } = await supabase
            .from("investor")
            .select("id")
            .eq("siklus_id", siklus.id)
            .is("deleted_at", null);
          return (invs ?? []).map((i: any) => i.id);
        })();
        const [km, kk, set, tal, kel, pb, pby, alokasi, saldoSiklus] = await Promise.all([
          supabase.from("kas_masuk").select("tanggal, sumber, keterangan, jumlah, akun_id").eq("siklus_id", siklus.id).in("akun_id", akunIds).gte("tanggal", dari).lte("tanggal", hariIni).is("deleted_at", null),
          supabase.from("kas_keluar").select("tanggal, tujuan, keterangan, jumlah, akun_id").eq("siklus_id", siklus.id).in("akun_id", akunIds).gte("tanggal", dari).lte("tanggal", hariIni).is("deleted_at", null),
          invIds.length
            ? supabase.from("setoran").select("tanggal, jumlah, akun_id").in("investor_id", invIds).gte("tanggal", dari).lte("tanggal", hariIni)
            : Promise.resolve({ data: [], error: null }),
          supabase.from("talangan").select("tanggal, jumlah, tujuan, akun_id").eq("siklus_id", siklus.id).gte("tanggal", dari).lte("tanggal", hariIni),
          supabase.from("pengeluaran").select("tanggal, barang_jasa, total, akun_id, sumber_dana").eq("siklus_id", siklus.id).eq("sumber_dana", "kas").gte("tanggal", dari).lte("tanggal", hariIni).is("deleted_at", null),
          supabase.from("pembelian").select("tanggal, total, akun_id, sumber_dana").eq("siklus_id", siklus.id).eq("sumber_dana", "kas").gte("tanggal", dari).lte("tanggal", hariIni).is("deleted_at", null),
          supabase.from("pembelian_bayar").select("tanggal, jumlah, akun_id, sumber_dana").eq("siklus_id", siklus.id).eq("sumber_dana", "kas").gte("tanggal", dari).lte("tanggal", hariIni).is("deleted_at", null),
          supabase.from("alokasi_dana_siklus").select("created_at, jumlah, akun_id, keterangan").eq("siklus_id", siklus.id).gte("created_at", `${dari}T00:00:00.000Z`).lte("created_at", `${hariIni}T23:59:59.999Z`),
          supabase.from("saldo_dana_siklus").select("akun_id, saldo").eq("siklus_id", siklus.id),
        ]);
        for (const hasil of [km, kk, set, tal, kel, pb, pby, alokasi, saldoSiklus]) if (hasil.error) throw hasil.error;
        const perAkun = new Map<string, { netSejakAwalRentang: number; masuk: number; keluar: number; mutasi: { tanggal: string; keterangan: string; jumlah: number; arah: "masuk" | "keluar" }[] }>();
        const acc = (id: string | null) => {
          if (!id) return null;
          if (!perAkun.has(id)) perAkun.set(id, { netSejakAwalRentang: 0, masuk: 0, keluar: 0, mutasi: [] });
          return perAkun.get(id)!;
        };
        const push = (id: string | null, tanggal: string, ket: string, jumlah: number, arah: "masuk" | "keluar") => {
          const a = acc(id);
          if (!a) return;
          a.netSejakAwalRentang += arah === "masuk" ? jumlah : -jumlah;
          if (tanggal > sampai) return;
          if (arah === "masuk") a.masuk += jumlah; else a.keluar += jumlah;
          a.mutasi.push({ tanggal, keterangan: ket, jumlah, arah });
        };
        for (const m of km.data ?? []) push(m.akun_id, m.tanggal, `Kas masuk · ${m.sumber}${m.keterangan ? ` · ${m.keterangan}` : ""}`, Number(m.jumlah), "masuk");
        for (const s of (set as any).data ?? []) push(s.akun_id, s.tanggal, "Setoran investor", Number(s.jumlah), "masuk");
        for (const t of tal.data ?? []) push(t.akun_id, t.tanggal, `Talangan masuk${t.tujuan ? ` · ${t.tujuan}` : ""}`, Number(t.jumlah), "masuk");
        for (const k of kk.data ?? []) push(k.akun_id, k.tanggal, `Kas keluar · ${k.tujuan}${k.keterangan ? ` · ${k.keterangan}` : ""}`, Number(k.jumlah), "keluar");
        for (const k of kel.data ?? []) push(k.akun_id, k.tanggal, `Pengeluaran · ${k.barang_jasa}`, Number(k.total), "keluar");
        for (const p of pb.data ?? []) push(p.akun_id, p.tanggal, `Pembelian produk`, Number(p.total), "keluar");
        for (const p of pby.data ?? []) push(p.akun_id, p.tanggal, "Pelunasan pembelian", Number(p.jumlah), "keluar");
        for (const a of alokasi.data ?? []) push(a.akun_id, String(a.created_at).slice(0, 10), `Alokasi siklus · ${a.keterangan}`, Math.abs(Number(a.jumlah)), Number(a.jumlah) < 0 ? "keluar" : "masuk");
        const saldoSekarang = new Map((saldoSiklus.data ?? []).map((r: any) => [r.akun_id, Number(r.saldo)]));
        cetakTtd("Laporan Arus Kas per Akun", pihakSaksi, {
          siklusNama: siklus.nama,
          dari,
          sampai,
          akun: (akun ?? []).map((a: any) => {
            const m = perAkun.get(a.id);
            const mutasi = (m?.mutasi ?? []).sort((x, y) => x.tanggal.localeCompare(y.tanggal));
            const saldoAkhirRentang = (saldoSekarang.get(a.id) ?? 0) - (m?.netSejakAwalRentang ?? 0) + (m?.masuk ?? 0) - (m?.keluar ?? 0);
            return {
              nama: a.nama,
              jenis: a.jenis,
              saldoAwal: saldoAkhirRentang - (m?.masuk ?? 0) + (m?.keluar ?? 0),
              masuk: m?.masuk ?? 0,
              keluar: m?.keluar ?? 0,
              mutasi,
            };
          }),
        }, cetakLaporanArusKasAkun);
      } else if (jenis === "kesehatan") {
        const [petakMap, obsResult] = await Promise.all([
          namaPetakMap(),
          supabase
            .from("pengamatan")
            .select("tanggal, petak_id, jenis, tingkat, jumlah_mati, jumlah_diperiksa, jumlah_terdampak, tindakan")
            .eq("siklus_id", siklus.id)
            .neq("jenis", "cuaca")
            .gte("tanggal", dari)
            .lte("tanggal", sampai)
            .order("tanggal", { ascending: true }),
        ]);
        let obs = obsResult.data;
        let kolomSampelAktif = true;
        if (obsResult.error?.code === "42703" && /jumlah_diperiksa|jumlah_terdampak/.test(obsResult.error.message)) {
          kolomSampelAktif = false;
          const lama = await supabase.from("pengamatan")
            .select("tanggal, petak_id, jenis, tingkat, jumlah_mati, tindakan")
            .eq("siklus_id", siklus.id).neq("jenis", "cuaca")
            .gte("tanggal", dari).lte("tanggal", sampai)
            .order("tanggal", { ascending: true });
          if (lama.error) throw lama.error;
          obs = (lama.data ?? []).map((o) => ({ ...o, jumlah_diperiksa: null, jumlah_terdampak: null }));
          Alert.alert("Migrasi sampel belum terpasang", "Laporan tetap dibuat, tetapi persentase hama/penyakit baru tampil setelah migrasi 0072 dijalankan.");
        } else if (obsResult.error) throw obsResult.error;
        const perPetak = new Map<string, { totalMati: number; pengamatan: number; jumlahDiperiksa: number; jumlahTerdampak: number }>();
        for (const o of obs ?? []) {
          const nama = o.petak_id ? petakMap.get(o.petak_id) ?? "-" : "Umum";
          const cur = perPetak.get(nama) ?? { totalMati: 0, pengamatan: 0, jumlahDiperiksa: 0, jumlahTerdampak: 0 };
          cur.totalMati += Number(o.jumlah_mati ?? 0);
          cur.pengamatan += 1;
          cur.jumlahDiperiksa += Number(o.jumlah_diperiksa ?? 0);
          cur.jumlahTerdampak += Number(o.jumlah_terdampak ?? 0);
          perPetak.set(nama, cur);
        }
        cetakTtd("Laporan Kesehatan & Mortalitas Lahan", pihakPetugas, {
          siklusNama: siklus.nama,
          dari,
          sampai,
          baris: (obs ?? []).map((o: any) => ({
            tanggal: o.tanggal,
            petak: o.petak_id ? petakMap.get(o.petak_id) ?? "-" : "Umum",
            jenis: o.jenis,
            tingkat: o.tingkat ?? "",
            jumlah_mati: o.jumlah_mati != null ? Number(o.jumlah_mati) : null,
            jumlah_diperiksa: kolomSampelAktif && o.jumlah_diperiksa != null ? Number(o.jumlah_diperiksa) : null,
            jumlah_terdampak: kolomSampelAktif && o.jumlah_terdampak != null ? Number(o.jumlah_terdampak) : null,
            persentase_terdampak_bps: kolomSampelAktif && o.jumlah_diperiksa != null && o.jumlah_terdampak != null
              ? hitungPersentaseTerdampak(Number(o.jumlah_terdampak), Number(o.jumlah_diperiksa)) : null,
            tindakan: o.tindakan ?? "",
          })),
          perPetak: [...perPetak.entries()]
            .map(([petak, v]) => ({
              petak, ...v,
              persentaseTerdampakBps: v.jumlahDiperiksa > 0
                ? hitungPersentaseTerdampak(v.jumlahTerdampak, v.jumlahDiperiksa) : null,
            }))
            .sort((a, b) => b.totalMati - a.totalMati),
        }, cetakLaporanKesehatan);
      } else if (jenis === "pemakaian") {
        const [{ data: app }, petakMap, produkMap, { data: ops }] = await Promise.all([
          supabase
            .from("aplikasi")
            .select("tanggal, jenis, petak_id, produk_id, jumlah_habis, dosis, satuan_dosis, volume_air_liter, target_serangan, operator_id, catatan")
            .eq("siklus_id", siklus.id)
            .gte("tanggal", dari)
            .lte("tanggal", sampai)
            .order("tanggal", { ascending: true }),
          namaPetakMap(),
          namaProdukMap(),
          supabase.from("pengguna").select("id, nama"),
        ]);
        const opMap = new Map((ops ?? []).map((o: any) => [o.id, o.nama]));
        const perProduk = new Map<
          string,
          { produk: string; satuan: string; totalPakai: number; jml: number; dosis: number[]; satuanDosis: string }
        >();
        const detailRows = (app ?? []).map((a: any) => {
          const prod = produkMap.get(a.produk_id);
          const nama = prod?.nama ?? "-";
          const cur = perProduk.get(a.produk_id) ?? {
            produk: nama,
            satuan: prod?.satuan ?? "",
            totalPakai: 0,
            jml: 0,
            dosis: [] as number[],
            satuanDosis: a.satuan_dosis ?? "",
          };
          cur.totalPakai += Number(a.jumlah_habis);
          cur.jml += 1;
          if (a.dosis != null) cur.dosis.push(Number(a.dosis));
          if (a.satuan_dosis) cur.satuanDosis = a.satuan_dosis;
          perProduk.set(a.produk_id, cur);
          return {
            tanggal: a.tanggal,
            petak: a.petak_id ? petakMap.get(a.petak_id) ?? "-" : "Semua Petak",
            jenis: a.jenis,
            produk: nama,
            jumlah: Number(a.jumlah_habis),
            satuan: prod?.satuan ?? "",
            dosis: a.dosis != null ? Number(a.dosis) : null,
            satuanDosis: a.satuan_dosis ?? "",
            volumeAir: a.volume_air_liter != null ? Number(a.volume_air_liter) : null,
            targetSerangan: a.target_serangan ?? null,
            operator: a.operator_id ? opMap.get(a.operator_id) ?? "-" : "-",
          };
        });
        cetakTtd("Laporan Pemakaian Produk", pihakPetugas, {
          siklusNama: siklus.nama,
          dari,
          sampai,
          ringkasan: [...perProduk.values()]
            .map((r) => ({
              produk: r.produk,
              satuan: r.satuan,
              totalPakai: Math.round(r.totalPakai * 1000) / 1000,
              jmlAplikasi: r.jml,
              dosisMin: r.dosis.length ? Math.min(...r.dosis) : null,
              dosisMax: r.dosis.length ? Math.max(...r.dosis) : null,
              dosisRata: r.dosis.length
                ? Math.round((r.dosis.reduce((a, b) => a + b, 0) / r.dosis.length) * 100) / 100
                : null,
            }))
            .sort((a, b) => b.totalPakai - a.totalPakai),
          detail: detailRows,
        }, cetakLaporanPemakaian);
      } else if (jenis === "cuaca") {
        const [petakMap, { data: obs }] = await Promise.all([
          namaPetakMap(),
          supabase
            .from("pengamatan")
            .select("tanggal, petak_id, cuaca, curah_hujan_mm, tindakan, keterangan_cuaca")
            .eq("siklus_id", siklus.id)
            .eq("jenis", "cuaca")
            .gte("tanggal", dari)
            .lte("tanggal", sampai)
            .order("tanggal", { ascending: true }),
        ]);
        const rows = (obs ?? []).map((o: any) => ({
          tanggal: o.tanggal,
          petak: o.petak_id ? petakMap.get(o.petak_id) ?? "-" : "Umum",
          kondisi: o.cuaca ?? null,
          keterangan: o.keterangan_cuaca ?? o.tindakan ?? "",
          curah: o.curah_hujan_mm != null ? Number(o.curah_hujan_mm) : null,
        }));
        // Analisis hujan: total, hari hujan, rata2/minggu & /bulan, kemarau terpanjang
        const totalHujan = rows.reduce((a, r) => a + (r.curah ?? 0), 0);
        const hariHujan = rows.filter((r) => (r.curah ?? 0) > 0).length;
        const hariPeriode = Math.max(
          1,
          Math.round((new Date(sampai).getTime() - new Date(dari).getTime()) / 86400000) + 1,
        );
        const minggu = hariPeriode / 7;
        const bulan = hariPeriode / 30.44;
        const rataPerMinggu = Math.round((totalHujan / minggu) * 10) / 10;
        const rataPerBulan = Math.round((totalHujan / bulan) * 10) / 10;
        // Kemarau terpanjang: rentetan tanggal tanpa catatan hujan >0
        const tglHujan = new Set(
          rows.filter((r) => (r.curah ?? 0) > 0).map((r) => r.tanggal),
        );
        let kemarauMax = 0;
        let run = 0;
        const cur = new Date(dari);
        const end = new Date(sampai);
        while (cur <= end) {
          const iso = cur.toISOString().slice(0, 10);
          if (tglHujan.has(iso)) {
            run = 0;
          } else {
            run += 1;
            kemarauMax = Math.max(kemarauMax, run);
          }
          cur.setDate(cur.getDate() + 1);
        }
        const klasifikasi =
          kemarauMax >= 14
            ? "Kemarau (tanpa hujan ≥14 hari)"
            : rataPerMinggu < 50
              ? "Curah hujan rendah"
              : rataPerMinggu <= 150
                ? "Curah hujan sedang"
                : "Curah hujan tinggi";
        cetakTtd("Laporan Cuaca", pihakPetugas, {
          siklusNama: siklus.nama,
          dari,
          sampai,
          baris: rows,
          analisis: {
            totalHujan: Math.round(totalHujan * 10) / 10,
            hariHujan,
            totalCatatan: rows.length,
            rataPerMinggu,
            rataPerBulan,
            kemarauTerpanjang: kemarauMax,
            klasifikasi,
          },
        }, cetakLaporanCuaca);
      } else if (jenis === "proyeksi") {
        const invIds = await (async () => {
          const { data: invs } = await supabase
            .from("investor")
            .select("id")
            .eq("siklus_id", siklus.id)
            .is("deleted_at", null);
          return (invs ?? []).map((i: any) => i.id);
        })();
        const [proj, petakRows, setoranRows] = await Promise.all([
          hitungProyeksiBerjalan(siklus.id, sampai),
          supabase.from("petak").select("jumlah_tanaman").eq("siklus_id", siklus.id),
          invIds.length
            ? supabase.from("setoran").select("jumlah").in("investor_id", invIds)
            : Promise.resolve({ data: [] as any[] }),
        ]);
        const danaTerkumpul = (setoranRows.data ?? []).reduce((a, s: any) => a + Number(s.jumlah), 0);
        const kebutuhanTunai = hitungKebutuhanTunai(siklus.kebutuhan_modal, siklus.aset_nilai);
        const statusDana = cekStatusDana(
          kebutuhanTunai,
          danaTerkumpul,
          Number(siklus.persen_minimum_dana),
        );
        const totalTanaman = (petakRows.data ?? []).reduce(
          (a, p: any) => a + (p.jumlah_tanaman != null ? Number(p.jumlah_tanaman) : 0),
          0,
        );
        cetakTtd("Ringkasan Proyek Berjalan", pihakSaksiInvestor, {
          siklusNama: siklus.nama,
          sampai,
          modalProyek: siklus.kebutuhan_modal,
          asetNilai: siklus.aset_nilai,
          danaTerkumpul,
          persenTerkumpul: formatPersenBps(statusDana.persenTerkumpulBps),
          omzet: proj.omzet,
          kgPanen: proj.kgPanen,
          targetKg: siklus.target_kg,
          targetOmzet: siklus.target_omzet,
          biayaOperasional: proj.biayaOperasional,
          upahBelum: proj.upahBelum,
          utangBelum: proj.utangBelum,
          utangPembelian: proj.utangPembelian,
          totalBeliProduk: proj.totalBeliProduk,
          biayaProdukTerpakai: proj.biayaProdukTerpakai,
          nilaiStokEstimasi: proj.nilaiStokEstimasi,
          biayaTotal: proj.biayaTotal,
          labaEstimasi: proj.labaEstimasi,
          roiPersen: siklus.kebutuhan_modal > 0 ? `${((proj.labaEstimasi / siklus.kebutuhan_modal) * 100).toFixed(1)}%` : "-",
          totalTanaman,
          biayaPerTanaman: totalTanaman > 0 ? Math.round(proj.biayaTotal / totalTanaman) : 0,
        }, cetakLaporanProyeksi);
      } else if (jenis === "lahan") {
        // Lintas siklus: cocokkan petak berdasarkan nama lahan
        const [{ data: semuaSiklus }, { data: semuaPetak }, { data: semuaPetik }, { data: semuaObs }] =
          await Promise.all([
            supabase
              .from("siklus")
              .select("id, nama, tanggal_mulai, varietas")
              .order("tanggal_mulai", { ascending: true }),
            supabase.from("petak").select("id, siklus_id, nama"),
            supabase.from("petikan").select("siklus_id, petak_id, kg, omzet"),
            supabase.from("pengamatan").select("siklus_id, petak_id, jumlah_mati").neq("jenis", "cuaca"),
          ]);
        const siklusMap = new Map((semuaSiklus ?? []).map((s: any) => [s.id, s]));
        const petakMap = new Map((semuaPetak ?? []).map((p: any) => [p.id, p]));
        const rows: {
          siklus: string;
          petak: string;
          mulai: string;
          varietas: string;
          totalKg: number;
          totalOmzet: number;
          totalMati: number;
          pengamatan: number;
        }[] = [];
        const perKunci = new Map<string, (typeof rows)[number]>();
        const pushRow = (siklusId: string | null, petakId: string | null) => {
          if (!siklusId) return;
          const s = siklusMap.get(siklusId);
          const pt = petakId ? petakMap.get(petakId) : null;
          const kunci = `${siklusId}|${pt?.nama ?? "-"}`;
          if (!perKunci.has(kunci)) {
            perKunci.set(kunci, {
              siklus: s?.nama ?? "-",
              petak: pt?.nama ?? "-",
              mulai: s?.tanggal_mulai ?? "-",
              varietas: s?.varietas ?? "",
              totalKg: 0,
              totalOmzet: 0,
              totalMati: 0,
              pengamatan: 0,
            });
          }
          return perKunci.get(kunci)!;
        };
        for (const p of semuaPetik ?? []) {
          const r = pushRow(p.siklus_id, p.petak_id);
          if (r) {
            r.totalKg += Number(p.kg ?? 0);
            r.totalOmzet += Number(p.omzet ?? 0);
          }
        }
        for (const o of semuaObs ?? []) {
          const r = pushRow(o.siklus_id, o.petak_id);
          if (r) {
            r.totalMati += Number(o.jumlah_mati ?? 0);
            r.pengamatan += 1;
          }
        }
        cetakTtd("Riwayat Lahan", pihakSaksi, { baris: [...perKunci.values()] }, cetakLaporanRiwayatLahan);
      } else {
        // modal: setoran tidak punya siklus_id — lewat investor
        const { data: invs } = await supabase
          .from("investor")
          .select("id, nama")
          .eq("siklus_id", siklus.id)
          .is("deleted_at", null);
        const invIds = (invs ?? []).map((i: any) => i.id);
        const invMap = new Map((invs ?? []).map((i: any) => [i.id, i.nama ?? "Investor"]));
        let setoran: any[] = [];
        if (invIds.length > 0) {
          const { data } = await supabase
            .from("setoran")
            .select("investor_id, tahap, tanggal, jumlah, cara_bayar")
            .in("investor_id", invIds)
            .gte("tanggal", dari)
            .lte("tanggal", sampai)
            .order("tanggal", { ascending: true });
          setoran = data ?? [];
        }
        cetakTtd("Laporan Penerimaan Modal", pihakSaksiInvestor, {
          siklusNama: siklus.nama,
          dari,
          sampai,
          baris: setoran.map((s: any) => ({
            tanggal: s.tanggal,
            investor: invMap.get(s.investor_id) ?? "Investor",
            tahap: Number(s.tahap),
            jumlah: Number(s.jumlah),
            cara_bayar: s.cara_bayar,
          })),
        }, cetakLaporanModal);
      }
    } catch (e) {
      jendela?.close();
      Alert.alert("Gagal", getErrMsg(e, "Gagal membuat laporan."));
    } finally {
      setGenerating(false);
    }
  }

  async function kirimTelegram() {
    if (!siklus) return;
    const { dari, sampai } = rentangTanggal();
    try {
      const { data, error } = await supabase.functions.invoke("laporan-ringan", {
        body: { jenis, siklus_id: siklus.id, dari, sampai },
      });
      if (error) throw error;
      if (data?.ok === false) throw new Error(data?.error ?? "Gagal");
      Alert.alert("Terkirim", `Laporan ${JENIS_LABEL[jenis]} dikirim ke ${data?.terkirim ?? 0} chat Telegram pengelola.`);
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal mengirim ke Telegram."));
    }
  }

  return (
    <View style={styles.stack}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>
      <Text style={styles.sectionTitle}>Laporan</Text>
      {onBukaBiayaBerjalan ? (
        <TouchableOpacity
          style={[styles.card, { borderLeftWidth: 5, borderLeftColor: warna.hijau, backgroundColor: warna.hijauPucat }]}
          onPress={onBukaBiayaBerjalan}
        >
          <Text style={[styles.label, { color: warna.hijauTua }]}>📊 Biaya Berjalan & Konversi ke kg →</Text>
          <Text style={styles.muted}>
            Rincian biaya siklus berjalan, konversi rupiah ke kg cabai, dan riwayat pengeluaran.
          </Text>
        </TouchableOpacity>
      ) : null}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={warna.primary} />
        </View>
      ) : !siklus ? (
        <View style={styles.card}>
          <Text style={styles.muted}>Belum ada siklus aktif.</Text>
        </View>
      ) : (
        <>
          <Text style={styles.label}>Siklus laporan</Text>
          <View style={[styles.chipRow, { marginBottom: 10 }]}>
            {daftarSiklus.map((s) => (
              <TouchableOpacity
                key={s.id}
                style={[styles.chip, siklus?.id === s.id && styles.chipActive]}
                onPress={() => setSiklus(s)}
              >
                <Text style={[styles.chipText, siklus?.id === s.id && styles.chipTextActive]}>{s.nama}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.label}>Jenis laporan</Text>
          <View style={[styles.chipRow, { marginBottom: 10 }]}>
            {(Object.keys(JENIS_LABEL) as JenisLaporan[]).map((j) => (
              <TouchableOpacity
                key={j}
                style={[styles.chip, jenis === j && styles.chipActive]}
                onPress={() => setJenis(j)}
              >
                <Text style={[styles.chipText, jenis === j && styles.chipTextActive]}>
                  {JENIS_LABEL[j]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.label}>Periode</Text>
          <View style={styles.chipRow}>
            {(
              [
                { key: "minggu", label: "7 Hari" },
                { key: "bulan", label: "Bulan Ini" },
                { key: "siklus", label: "Semua" },
              ] as const
            ).map((r) => (
              <TouchableOpacity
                key={r.key}
                style={[styles.chip, rentang === r.key && styles.chipActive]}
                onPress={() => setRentang(r.key)}
              >
                <Text style={[styles.chipText, rentang === r.key && styles.chipTextActive]}>
                  {r.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {jenis === "pembelian_rinci" ? <View style={styles.card}>
            <Text style={styles.label}>Filter laporan pembelian</Text>
            <Text style={styles.muted}>Kosongkan tanggal untuk memakai periode di atas. Filter nama dapat dikosongkan untuk semua data.</Text>
            {([
              ["dari", "Tanggal awal YYYY-MM-DD"], ["sampai", "Tanggal akhir YYYY-MM-DD"],
              ["toko", "Nama toko"], ["produk", "Nama produk"], ["merek", "Merek produk"],
            ] as const).map(([k, label]) => <TextInput key={k} style={styles.input} placeholder={label} value={filterBeli[k]}
              onChangeText={(v) => setFilterBeli((p) => ({ ...p, [k]: v.trimStart() }))} />)}
            <Text style={styles.label}>Sumber dana</Text>
            <View style={styles.chipRow}>{["", "kas", "cadangan", "hutang", "pengelola", "pribadi", "campuran"].map((s) => <TouchableOpacity key={s}
              style={[styles.chip, filterBeli.sumber === s && styles.chipActive]} onPress={() => setFilterBeli((p) => ({ ...p, sumber: s }))}>
              <Text style={[styles.chipText, filterBeli.sumber === s && styles.chipTextActive]}>{s || "Semua sumber"}</Text>
            </TouchableOpacity>)}</View>
            <TouchableOpacity style={styles.secondaryBtn} onPress={() => setFilterBeli({ toko: "", produk: "", merek: "", sumber: "", dari: "", sampai: "" })}>
              <Text style={styles.secondaryBtnText}>Atur ulang filter</Text>
            </TouchableOpacity>
          </View> : null}
          <Text style={[styles.muted, { fontSize: 12, marginTop: 8 }]}>
            PDF berisi rincian transaksi dan blok tanda tangan. Untuk laporan yang menyediakan Telegram, tombol tersebut mengirim ringkasan ke pengelola.
          </Text>
          <View style={styles.rowBtns}>
            {jenis !== "pembelian_rinci" ? <TouchableOpacity
              style={[styles.secondaryBtn, styles.flexBtn]}
              onPress={kirimTelegram}
              disabled={generating}
            >
              <Text style={styles.secondaryBtnText}>Telegram</Text>
            </TouchableOpacity> : null}
            <TouchableOpacity
              style={[styles.primaryBtn, styles.flexBtn]}
              onPress={generatePdf}
              disabled={generating}
            >
              <Text style={styles.primaryBtnText}>
                {generating ? "Menyiapkan..." : jenis === "pembelian_rinci" ? "Buat PDF Pembelian" : "Buat PDF"}
              </Text>
            </TouchableOpacity>
          </View>
        </>
      )}
      {modalTtd}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  backBtn: { paddingVertical: 6 },
  backBtnText: { color: warna.hijauTua, fontWeight: "700" },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: warna.hijauTua },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: warna.garis,
  },
  center: { padding: 40, alignItems: "center" },
  muted: { color: warna.abu_666666, fontSize: 13 },
  input: { borderWidth: 1, borderColor: warna.sage_CBD5D0, borderRadius: 8, padding: 10, marginTop: 6, backgroundColor: warna.putih },
  label: { fontWeight: "700", fontSize: 13, color: warna.abu_333333, marginBottom: 6 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: warna.hijauTua,
    backgroundColor: warna.putih,
  },
  chipActive: { backgroundColor: warna.hijauTua },
  chipText: { color: warna.hijauTua, fontWeight: "700", fontSize: 12 },
  chipTextActive: { color: warna.putih },
  rowBtns: { flexDirection: "row", gap: 10, marginTop: 10 },
  flexBtn: { flex: 1 },
  primaryBtn: {
    backgroundColor: warna.hijauTua,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  primaryBtnText: { color: warna.putih, fontWeight: "700" },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: warna.hijauTua,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  secondaryBtnText: { color: warna.hijauTua, fontWeight: "700" },
});
