import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { DEFAULT_BATAS_CADANGAN, cekStatusDana, hitungBiayaPerKejadianPetik, cekDuaPetikanDiBawahBiaya, hitungEstimasiKondisiSiklus, hitungSisaUtang, RENCANA_KERJA_SIKLUS, RINGKASAN_TAHAP_RENCANA, TUJUAN_BUDIDAYA, varianUntukLahanBaru } from "@cabai/core";
import { formatHst, formatPersenBps, formatRupiah } from "../lib/format";
import { supabase } from "../lib/supabase";
import { fetchSiklusAktif } from "../lib/siklusAktif";
import { hitungHst } from "../lib/utils";
import { hitungProyeksiBerjalan, type ProyeksiBerjalan } from "../lib/proyeksi";
import { pilihSiklusBeranda } from "../lib/pilihSiklusBeranda";
import { warna } from "../lib/tema";

interface PetikanSingkat {
  tanggal: string;
  kg: number;
  omzet: number;
}

interface RingkasanBeranda {
  siklusNama: string;
  hst: number | null;
  jumlahPetak: number;
  kebutuhanTunai: number;
  terkumpul: number;
  saldoCadangan: number;
  modalKembali: number;
  sisaModal: number;
  petikanTerakhir: PetikanSingkat | null;
  grafikPetikan: PetikanSingkat[];
  danaInvestorStatus: "cukup" | "kurang" | "telat";
  selisihDana: number;
  tanggalBatasDana: string;
  targetKg: number | null;
  targetOmzet: number | null;
  proyeksi: (ProyeksiBerjalan & { roiPersen: number }) | null;
  peringatanBiayaPetikan: ReturnType<typeof cekDuaPetikanDiBawahBiaya> | null;
  estimasiKondisi: ReturnType<typeof hitungEstimasiKondisiSiklus>;
  lahanBaru: boolean | null;
}

export default function BerandaScreen({
  onCatat,
  onBukaPetak,
  onBukaModal,
  onBukaSimulasi,
  onBukaBiayaBerjalan,
  siklusId,
}: {
  onCatat: () => void;
  onBukaPetak: () => void;
  onBukaModal: () => void;
  onBukaSimulasi: () => void;
  onBukaBiayaBerjalan: () => void;
  siklusId: string | null;
}) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<RingkasanBeranda | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const requestId = useRef(0);
  const [pengingatJadwal, setPengingatJadwal] = useState<string[]>([]);
  const [rencanaTerbuka, setRencanaTerbuka] = useState(false);

  const muat = useCallback(async () => {
    const thisRequest = ++requestId.current;
    setLoading(true);
    setLoadError(null);
    setData(null);
    try {
      let s: {
        id: string;
        nama: string;
        tanggal_mulai: string;
        kebutuhan_modal: number;
        aset_nilai: number;
        batas_status_dana: string;
        persen_minimum_dana: number;
        target_kg: number | null;
        target_omzet: number | null;
      } | null = null;

      const kolomSiklus = "id, nama, tanggal_mulai, kebutuhan_modal, aset_nilai, batas_status_dana, persen_minimum_dana, target_kg, target_omzet";
      if (siklusId) {
        const { data: siklusList, error } = await supabase
          .from("siklus")
          .select(kolomSiklus)
          .eq("id", siklusId)
          .is("ditutup_at", null)
          .limit(1);
        if (error) throw error;
        s = pilihSiklusBeranda(siklusId, siklusList ?? []);
        // Siklus yang dipilih harus tetap menjadi konteks. Jangan diam-diam
        // menampilkan siklus default lain saat query pilihan gagal/tidak ada.
      } else {
        s = await fetchSiklusAktif(kolomSiklus);
      }
      if (!s) {
        if (thisRequest === requestId.current) setData(null);
        return;
      }

      const [{ data: invList }, { data: cadList }, { data: perList }, { data: petList }, { data: ptkList }, { data: appList }, { data: jadSiklus }, expenseResult, { data: buyRows }, { data: absRows }, utangResult, utangPelunasanResult] =
        await Promise.all([
          supabase.from("investor").select("id").eq("siklus_id", s.id).is("deleted_at", null),
          supabase
            .from("cadangan_mutasi")
            .select("saldo_sesudah")
            .eq("siklus_id", s.id)
            .order("created_at", { ascending: false })
            .limit(1),
          supabase
            .from("periode")
            .select("nomor, pengembalian_modal, pengeluaran_cadangan, status")
            .eq("siklus_id", s.id),
          supabase
            .from("petikan")
            .select("id, tanggal, kg, omzet, created_at")
            .eq("siklus_id", s.id)
            .order("tanggal", { ascending: false })
            .limit(3000),
          supabase.from("petak").select("id, nama").eq("siklus_id", s.id),
          supabase
            .from("aplikasi")
            .select("jenis, tanggal, produk_id, jumlah_habis, created_at")
            .eq("siklus_id", s.id)
            .order("tanggal", { ascending: false })
            .limit(2000),
          supabase
            .from("siklus")
            .select("jadwal_kocor_hari, jadwal_pupuk_susulan_hari, jadwal_semprot_nutrisi_hari, jadwal_semprot_darurat_hari, jadwal_penyiraman_hari")
            .eq("id", s.id)
            .limit(1),
          supabase.from("pengeluaran").select("id, tanggal, total, petikan_id").eq("siklus_id", s.id).limit(3000),
          supabase.from("pembelian").select("produk_id, tanggal, jumlah, total").eq("siklus_id", s.id).limit(3000),
          supabase.from("v_absensi_aktif").select("id, tanggal, upah, terbayar, status_bayar, petikan_id").eq("siklus_id", s.id).eq("status_bayar", "belum").limit(3000),
          supabase.from("utang").select("id, tanggal, jumlah, referensi_tabel, referensi_id, jenis").eq("siklus_id", s.id).is("deleted_at", null).limit(3000),
          supabase.from("utang_pelunasan").select("utang_id, jumlah").eq("siklus_id", s.id).is("deleted_at", null).limit(3000),
        ]);
      const utangRows = utangResult.data;
      const utangPelunasanRows = utangPelunasanResult.data;
      const pelunasanUtangPerId = new Map<string, number>();
      for (const pelunasan of utangPelunasanRows ?? []) {
        pelunasanUtangPerId.set(
          pelunasan.utang_id,
          (pelunasanUtangPerId.get(pelunasan.utang_id) ?? 0) + Number(pelunasan.jumlah ?? 0),
        );
      }
      const expenseRows = expenseResult.data;
      const biayaBelumTersedia = !!expenseResult.error || !!utangResult.error || !!utangPelunasanResult.error;

      // Deteksi lahan baru vs bekas: ada petak bernama sama di siklus lain = lahan bekas.
      const namaPetak = (ptkList ?? []).map((p) => (p as { nama?: string }).nama).filter(Boolean) as string[];
      let lahanBaru: boolean | null = null;
      if (namaPetak.length > 0) {
        const { data: petakLama } = await supabase
          .from("petak")
          .select("id")
          .in("nama", namaPetak)
          .neq("siklus_id", s.id)
          .limit(1);
        lahanBaru = (petakLama ?? []).length === 0;
      }

      let terkumpul = 0;
      const invIds = (invList ?? []).map((i) => i.id);
      if (invIds.length > 0) {
        const { data: setList } = await supabase
          .from("setoran")
          .select("jumlah")
          .in("investor_id", invIds);
        terkumpul = (setList ?? []).reduce((acc, r) => acc + Number(r.jumlah), 0);
      }

      const modalKembali = (perList ?? []).reduce(
        (acc, r) => acc + (r.status === "dikunci" ? Number(r.pengembalian_modal) : 0),
        0,
      );
      const rekapTerkunci = (perList ?? []).filter((r) => r.status === "dikunci").sort((a, b) => Number(a.nomor) - Number(b.nomor));
      const estimasiKondisi = hitungEstimasiKondisiSiklus({
        sisaModal: Math.max(0, Number(s.kebutuhan_modal) - modalKembali),
        pengembalianPeriode: rekapTerkunci.map((r) => Number(r.pengembalian_modal ?? 0)),
        saldoCadangan: Number(cadList?.[0]?.saldo_sesudah ?? 0),
        pengeluaranCadanganPeriode: rekapTerkunci.map((r) => Number(r.pengeluaran_cadangan ?? 0)),
      });

      const grafikPetikan = (petList ?? [])
        .slice(0, 7)
        .map((p) => ({
          tanggal: p.tanggal,
          kg: Number(p.kg),
          omzet: Number(p.omzet),
        }))
        .reverse();

      const j = jadSiklus?.[0];
      const nowMs = Date.now();
      const hariSejak = (tglIso: string | null | undefined) => {
        if (!tglIso) return null;
        const ms = Date.parse(tglIso.slice(0, 10) + "T00:00:00Z");
        return Number.isNaN(ms) ? null : Math.floor((nowMs - ms) / 86_400_000);
      };
      const pengingatList: string[] = [];
      const cekJadwal = (label: string, jenis: string, intervalHari: number | null | undefined) => {
        if (!intervalHari || intervalHari <= 0) return;
        const terakhir = (appList ?? []).find((a) => a.jenis === jenis)?.tanggal ?? s.tanggal_mulai;
        const selisihHari = hariSejak(terakhir);
        if (selisihHari !== null && selisihHari >= intervalHari) {
          pengingatList.push(`${label} (${selisihHari}h lalu, jadwal ${intervalHari}h)`);
        }
      };
      cekJadwal("Kocor", "kocor", j?.jadwal_kocor_hari);
      cekJadwal("Pupuk susulan", "pupuk_susulan", j?.jadwal_pupuk_susulan_hari);
      cekJadwal("Semprot", "semprot", j?.jadwal_semprot_nutrisi_hari);
      cekJadwal("Penyiraman", "penyiraman", j?.jadwal_penyiraman_hari);

      if (thisRequest !== requestId.current) return;
      setPengingatJadwal(pengingatList);

      // Hitung HST
      const hst = hitungHst(s.tanggal_mulai);
      const petakCount = (ptkList ?? []).length;

      // Status dana investor
      const kebutuhanTunai = Number(s.kebutuhan_modal) - Number(s.aset_nilai);
      const targetMinimal = Math.round((kebutuhanTunai * Number(s.persen_minimum_dana)) / 10000);
      const selisihDana = targetMinimal - terkumpul;
      const tanggalBatas = s.batas_status_dana.slice(0, 10);
      const todayStr = new Date().toISOString().slice(0, 10);

      let danaInvestorStatus: "cukup" | "kurang" | "telat" = "cukup";
      if (terkumpul >= targetMinimal) {
        danaInvestorStatus = "cukup";
      } else if (todayStr > tanggalBatas) {
        danaInvestorStatus = "telat";
      } else {
        danaInvestorStatus = "kurang";
      }

      const proj = await hitungProyeksiBerjalan(s.id).catch(() => null);
      const modalProyek = Number(s.kebutuhan_modal ?? 0);

      setData({
        siklusNama: s.nama,
        hst,
        jumlahPetak: petakCount,
        kebutuhanTunai,
        terkumpul,
        saldoCadangan: Number(cadList?.[0]?.saldo_sesudah ?? 0),
        modalKembali,
        sisaModal: Math.max(0, Number(s.kebutuhan_modal) - modalKembali),
        estimasiKondisi,
        lahanBaru,
        petikanTerakhir: petList?.[0]
          ? {
              tanggal: petList[0].tanggal,
              kg: Number(petList[0].kg),
              omzet: Number(petList[0].omzet),
            }
          : null,
        grafikPetikan,
        danaInvestorStatus,
        selisihDana,
        tanggalBatasDana: tanggalBatas,
        targetKg: s.target_kg != null ? Number(s.target_kg) : null,
        targetOmzet: s.target_omzet != null ? Number(s.target_omzet) : null,
        proyeksi: proj
          ? { ...proj, roiPersen: modalProyek > 0 ? Math.round((proj.labaEstimasi / modalProyek) * 1000) / 10 : 0 }
          : null,
        peringatanBiayaPetikan: biayaBelumTersedia
          ? { ...cekDuaPetikanDiBawahBiaya([]), pesan: "Data biaya petikan gagal dimuat. Pastikan migrasi 0071 terpasang, lalu muat ulang." }
          : (petList ?? []).length >= 2
          ? cekDuaPetikanDiBawahBiaya(hitungBiayaPerKejadianPetik({
              petikan: (petList ?? []).map((p: any) => ({ id: p.id, tanggal: p.tanggal,
                omzet: Number(p.omzet ?? 0), biayaPanen: 0, biayaPerawatanTerpakai: 0, created_at: p.created_at })),
              pengeluaran: (expenseRows ?? []).map((r: any) => ({ id: r.id, tanggal: r.tanggal,
                total: Number(r.total ?? 0), petikan_id: r.petikan_id })),
              upahBelum: [
                ...(absRows ?? []).filter((r: any) => r.petikan_id).map((r: any) => ({ id: r.id, tanggal: r.tanggal,
                  total: Math.max(0, Number(r.upah ?? 0) - Number(r.terbayar ?? 0)), petikan_id: r.petikan_id })),
                ...(utangRows ?? []).filter((r: any) => r.jenis !== "pembelian").map((r: any) => {
                  return { id: r.id, tanggal: r.tanggal,
                    total: hitungSisaUtang(Number(r.jumlah ?? 0), pelunasanUtangPerId.get(r.id) ?? 0),
                    petikan_id: r.referensi_tabel === "petikan" ? r.referensi_id : null };
                }).filter((r: any) => r.total > 0),
              ],
              pembelian: (buyRows ?? []).map((r: any) => ({ produk_id: r.produk_id, tanggal: r.tanggal,
                jumlah: Number(r.jumlah ?? 0), total: Number(r.total ?? 0) })),
              aplikasi: (appList ?? []).map((r: any) => ({ produk_id: r.produk_id, tanggal: r.tanggal,
                jumlah_habis: Number(r.jumlah_habis ?? 0), created_at: r.created_at })),
            }))
          : null,
      });
    } catch (error) {
      if (thisRequest === requestId.current) {
        const detail = error instanceof Error ? error.message : "Kesalahan tidak diketahui.";
        setLoadError(`Data siklus gagal dimuat: ${detail}`);
      }
    } finally {
      if (thisRequest === requestId.current) setLoading(false);
    }
  }, [siklusId]);

  useEffect(() => {
    muat();
  }, [muat]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={warna.primary} />
        <Text style={styles.muted}>Memuat ringkasan...</Text>
      </View>
    );
  }

  if (!data) {
    if (loadError) {
      return (
        <View style={[styles.card, styles.cardError]}>
          <Text style={styles.value}>Data siklus tidak dapat ditampilkan</Text>
          <Text style={styles.muted}>{loadError}</Text>
          <Text style={styles.muted}>
            Siklus lain tidak akan ditampilkan sebagai pengganti. Periksa koneksi atau coba muat ulang.
          </Text>
          <TouchableOpacity style={[styles.primaryBtn, { marginTop: 12 }]} onPress={() => void muat()}>
            <Text style={styles.primaryBtnText}>Muat ulang siklus ini</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <View style={styles.card}>
        <Text style={styles.value}>Belum ada siklus aktif.</Text>
        <Text style={styles.muted}>Buat siklus pertama untuk mulai mencatat.</Text>
        <TouchableOpacity
          style={[styles.primaryBtn, { marginTop: 12 }]}
          onPress={onBukaModal}
        >
          <Text style={styles.primaryBtnText}>+ Buat Siklus Baru</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const statusDana = cekStatusDana(data.kebutuhanTunai, data.terkumpul);

  // Tampilkan status dana investor dari data
  const danaStatus = data.danaInvestorStatus;
  const selisih = data.selisihDana;
  const tanggalBatas = data.tanggalBatasDana;

  return (
    <View style={styles.stack}>
      {/* Pengingat Dana Investor */}
      {danaStatus !== "cukup" && (
        <View
          style={[
            styles.card,
            danaStatus === "telat" ? styles.cardError : styles.cardWarning,
          ]}
        >
          <Text style={styles.label}>💰 Status Dana Investor</Text>
          <Text style={styles.value}>
            {danaStatus === "telat" ? "❌ TELAT" : "⚠️ KURANG"}
          </Text>
          <Text style={styles.muted}>
            {danaStatus === "telat"
              ? `Sudah lewat batas ${tanggalBatas}. Selisih: ${formatRupiah(Math.abs(selisih))}`
              : `Target: ${formatRupiah(Math.abs(selisih) + data.terkumpul)}. Kurang: ${formatRupiah(Math.abs(selisih))}. Batas: ${tanggalBatas}`}
          </Text>
        </View>
      )}

      {/* Pengingat Jadwal Aktivitas (ringkas, hanya muncul saat jatuh tempo) */}
      {pengingatJadwal.length > 0 && (
        <TouchableOpacity
          style={[styles.card, styles.cardWarning, { paddingVertical: 10 }]}
          onPress={onCatat}
        >
          <Text style={[styles.muted, { color: warna.oranyeTua, fontWeight: "700" }]}>
            ⏰ Jadwal jatuh tempo: {pengingatJadwal.join(" · ")} — Ketuk untuk Catat →
          </Text>
        </TouchableOpacity>
      )}

      <View style={styles.card}>
        <Text style={styles.label}>Siklus aktif</Text>
        <Text style={styles.value}>
          {data.siklusNama}
          {data.hst !== null ? ` · ${formatHst(data.hst)}` : ""}
        </Text>
        <Text style={[styles.muted, data.jumlahPetak === 0 ? { color: warna.merah, fontWeight: "600" } : {}]}>
          {data.jumlahPetak > 0
            ? `Lahan/Petak terdaftar: ${data.jumlahPetak} petak`
            : "Belum ada lahan/petak."}
        </Text>
        {data.jumlahPetak === 0 ? (
          <TouchableOpacity
            style={[styles.primaryBtn, { marginTop: 10, minHeight: 44 }]}
            onPress={onBukaPetak}
          >
            <Text style={styles.primaryBtnText}>+ Tambah Petak / Lahan</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <TouchableOpacity style={styles.card} onPress={() => setRencanaTerbuka(!rencanaTerbuka)} activeOpacity={0.7}>
        <Text style={styles.label}>🗂 Rencana Kerja Siklus {rencanaTerbuka ? "▲" : "▼"}</Text>
        <Text style={styles.muted}>{RINGKASAN_TAHAP_RENCANA}</Text>
        {rencanaTerbuka ? (
          <View style={{ marginTop: 6 }}>
            <Text style={[styles.muted, { fontSize: 12 }]}>{TUJUAN_BUDIDAYA}</Text>
            {RENCANA_KERJA_SIKLUS.map((t) => (
              <View key={t.judul} style={{ marginTop: 6 }}>
                <Text style={[styles.muted, { fontSize: 12, fontWeight: "700" }]}>
                  {t.judul} — {t.deskripsi}
                </Text>
                {varianUntukLahanBaru(t.varian, data.lahanBaru).map((v) => (
                  <View key={v.label}>
                    <Text style={[styles.muted, { fontSize: 11, fontWeight: "700" }]}>{v.label}:</Text>
                    {v.kegiatan.map((k, i) => (
                      <Text key={i} style={[styles.muted, { fontSize: 11 }]}>• {k}</Text>
                    ))}
                  </View>
                ))}
                {(t.kegiatan ?? []).map((k, i) => (
                  <Text key={i} style={[styles.muted, { fontSize: 11 }]}>• {k}</Text>
                ))}
              </View>
            ))}
          </View>
        ) : null}
      </TouchableOpacity>
      <View style={styles.card}>
        <Text style={styles.label}>
          Dana pemeliharaan (maks. {formatRupiah(DEFAULT_BATAS_CADANGAN)})
        </Text>
        <Text style={styles.valueBig}>{formatRupiah(data.saldoCadangan)}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.label}>Modal kembali</Text>
        <Text style={styles.valueBig}>{formatRupiah(data.modalKembali)}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.label}>Perkiraan dari rekap terkunci</Text>
        {data.estimasiKondisi.periodeModalEstimasi !== null ? (
          <Text style={styles.muted}>Sisa modal {formatRupiah(data.sisaModal)} · sekitar {data.estimasiKondisi.periodeModalEstimasi} periode lagi</Text>
        ) : <Text style={styles.muted}>Belum cukup data pengembalian modal untuk membuat perkiraan.</Text>}
        {data.estimasiKondisi.periodeCadanganEstimasi !== null ? (
          <Text style={styles.muted}>Cadangan saat ini diperkirakan menutup sekitar {data.estimasiKondisi.periodeCadanganEstimasi} periode berdasarkan pengeluaran cadangan terakhir.</Text>
        ) : <Text style={styles.muted}>Belum ada pola pengeluaran cadangan yang cukup untuk memperkirakan daya tahannya.</Text>}
        <Text style={styles.muted}>Perkiraan memakai maksimal 3 rekap terkunci terakhir; ini bukan tanggal pasti dan akan berubah mengikuti transaksi.</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.label}>Setoran dana tunai terkumpul</Text>
        <Text style={styles.valueBig}>{formatRupiah(data.terkumpul)}</Text>
        <Text style={styles.muted}>
          {formatPersenBps(statusDana.persenTerkumpulBps)} dari target{" "}
          {formatRupiah(data.kebutuhanTunai)}
        </Text>
      </View>
      {data.proyeksi ? (
        <TouchableOpacity style={styles.card} onPress={onBukaBiayaBerjalan} activeOpacity={0.7}>
          <Text style={styles.label}>Proyeksi berjalan (estimasi) — ketuk untuk detail biaya →</Text>
          <Text style={styles.muted}>
            Omzet: {formatRupiah(data.proyeksi.omzet)} ({data.proyeksi.kgPanen} kg)
            {data.targetKg && data.targetKg > 0
              ? ` · ${Math.round((data.proyeksi.kgPanen / data.targetKg) * 100)}% target`
              : ""}
          </Text>
          <Text style={styles.muted}>
            Biaya berjalan: {formatRupiah(data.proyeksi.biayaTotal)} = op{" "}
            {formatRupiah(data.proyeksi.biayaOperasional)} + upah belum{" "}
            {formatRupiah(data.proyeksi.upahBelum)} + utang belum{" "}
            {formatRupiah(data.proyeksi.utangBelum)} + produk{" "}
            {formatRupiah(data.proyeksi.biayaProdukTerpakai)}
            {data.proyeksi.totalBeliProduk > 0
              ? ` (beli ${formatRupiah(data.proyeksi.totalBeliProduk)}, sisa stok ±${formatRupiah(data.proyeksi.nilaiStokEstimasi)})`
              : ""}
          </Text>
          <Text style={styles.valueBig}>
            Estimasi laba {formatRupiah(data.proyeksi.labaEstimasi)} · ROI {data.proyeksi.roiPersen}%
          </Text>
        </TouchableOpacity>
      ) : null}
      {data.peringatanBiayaPetikan ? (
        <View style={[styles.card,
          data.peringatanBiayaPetikan.status === "perlu_keputusan" ? styles.cardError :
            data.peringatanBiayaPetikan.status === "pantau" ? styles.cardWarning : null,
        ]}>
          <Text style={[styles.label, { fontWeight: "700" }]}>Kondisi hasil dan biaya petikan</Text>
          <Text style={styles.muted}>{data.peringatanBiayaPetikan.pesan}</Text>
          {data.peringatanBiayaPetikan.petikanDiperiksa >= 2 ? (
            <Text style={styles.muted}>
              Dua petikan terakhir: omzet {formatRupiah(data.peringatanBiayaPetikan.totalOmzet)} · biaya tercatat/estimasi {formatRupiah(data.peringatanBiayaPetikan.totalBiaya)}
            </Text>
          ) : null}
          <Text style={styles.muted}>Biaya produk terpakai memakai estimasi FIFO; stok tanpa harga dapat membuat hasil belum lengkap.</Text>
        </View>
      ) : null}
      <TouchableOpacity
        style={[styles.card, { borderLeftWidth: 5, borderLeftColor: warna.ungu, backgroundColor: warna.ungu_F3E5F5 }]}
        onPress={onBukaSimulasi}
        activeOpacity={0.7}
      >
        <Text style={[styles.label, { color: warna.ungu_4A148C }]}>🧮 Simulasi Panen</Text>
        <Text style={styles.muted}>
          What-if harga jual, kg per petikan & jumlah pekerja — lihat laba & titik impas.
        </Text>
      </TouchableOpacity>
      <View style={styles.card}>
        <Text style={styles.label}>Petikan terakhir</Text>
        {data.petikanTerakhir ? (
          <Text style={styles.value}>
            {data.petikanTerakhir.kg} kg · {formatRupiah(data.petikanTerakhir.omzet)} (
            {data.petikanTerakhir.tanggal})
          </Text>
        ) : (
          <Text style={styles.muted}>Belum ada petikan tercatat.</Text>
        )}
      </View>
      {data.grafikPetikan.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.label}>Grafik {data.grafikPetikan.length} Petikan Terakhir (kg)</Text>
          <View style={{ gap: 8, marginTop: 6 }}>
            {(() => {
              const maxKg = Math.max(...data.grafikPetikan.map((g) => g.kg), 1);
              return data.grafikPetikan.map((g, idx) => {
                const lebarPct = Math.max(8, Math.round((g.kg / maxKg) * 100));
                return (
                  <View key={idx} style={{ gap: 2 }}>
                    <Text style={styles.barLabel}>
                      {g.tanggal.slice(5)} · {g.kg} kg ({formatRupiah(g.omzet)})
                    </Text>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { width: `${lebarPct}%` }]} />
                    </View>
                  </View>
                );
              });
            })()}
          </View>
        </View>
      ) : null}
      <TouchableOpacity style={styles.primaryBtn} onPress={onCatat}>
        <Text style={styles.primaryBtnText}>Catat Aktivitas</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  center: { padding: 32, alignItems: "center", gap: 8 },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: warna.garis,
  },
  cardWarning: { borderColor: warna.oranye_FF9800, backgroundColor: warna.oranyePucat },
  cardError: { borderColor: warna.merah, backgroundColor: warna.merahMuda },
  label: { fontSize: 14, color: warna.teksPudar, marginBottom: 4 },
  valueBig: { fontSize: 24, fontWeight: "700", color: warna.teks },
  value: { fontSize: 18, fontWeight: "600", color: warna.teks },
  muted: { fontSize: 14, color: warna.teksPudar2, marginTop: 4 },
  barLabel: { fontSize: 13, color: warna.teksLembut, fontWeight: "500" },
  barTrack: {
    height: 12,
    backgroundColor: warna.hijauPucat,
    borderRadius: 6,
    overflow: "hidden",
  },
  barFill: {
    height: 12,
    backgroundColor: warna.hijau,
    borderRadius: 6,
  },
  primaryBtn: {
    minHeight: 52,
    backgroundColor: warna.hijauTua,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  primaryBtnText: { color: warna.putih, fontSize: 16, fontWeight: "700" },
});
