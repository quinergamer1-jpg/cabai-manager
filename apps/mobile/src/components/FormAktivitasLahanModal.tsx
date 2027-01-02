import React, { useEffect, useMemo, useState } from "react";
import { warna } from "../lib/tema";
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { formatInputRibuan, formatRupiah } from "../lib/format";
import { supabase } from "../lib/supabase";
import { validasiSaldoAkun, type SaldoAkun } from "../lib/akun";
import RincianSaldoSiklus from "./RincianSaldoSiklus";
import { getErrMsg, getPenggunaId, makeUuid, todayIso } from "../lib/utils";

export type JenisAktivitasLahan =
  | "penyiraman"
  | "pemangkasan"
  | "penyiangan"
  | "penanaman"
  | "pembersihan"
  | "pascapanen";

const LABEL_JENIS: Record<JenisAktivitasLahan, string> = {
  penyiraman: "Penyiraman / Irigasi",
  pemangkasan: "Pemangkasan / Penjarangan",
  penyiangan: "Penyiangan / Cabut Rumput",
  penanaman: "Penanaman / Bibit",
  pembersihan: "Pembersihan Lahan",
  pascapanen: "Pascapanen / Sortir",
};

function hstPadaTanggal(
  tanggalMulai: string | null | undefined,
  tanggal: string,
): number | null {
  if (!tanggalMulai || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return null;
  const a = Date.parse(tanggalMulai.slice(0, 10) + "T00:00:00Z");
  const b = Date.parse(tanggal.slice(0, 10) + "T00:00:00Z");
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  const h = Math.floor((b - a) / 86400000);
  return h >= 0 ? h : null;
}

type Cuaca = "cerah" | "mendung" | "hujan" | "angin_kencang";

interface CuacaTerakhirInfo {
  tanggal: string;
  cuaca: string | null;
  curah_hujan_mm: number | null;
  keterangan_cuaca: string | null;
}

interface Props {
  akunList?: SaldoAkun[];
  visible: boolean;
  siklusId: string;
  jenis: JenisAktivitasLahan;
  petakList: Array<{ id: string; nama: string }>;
  pekerjaList: Array<{ id: string; nama: string; upah_default?: number }>;
  produkList?: Array<{ id: string; nama: string; satuan_default: string; jenis: string }>;
  stokMap?: Record<string, number>;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  cuacaTerakhir?: CuacaTerakhirInfo | null;
  tanggalMulai?: string | null;
  hst?: number | null;
}

export function FormAktivitasLahanModal({
  akunList = [],
  visible,
  siklusId,
  jenis,
  petakList,
  pekerjaList,
  produkList = [],
  stokMap = {},
  onClose,
  onSaved,
  cuacaTerakhir = null,
  tanggalMulai = null,
  hst = null,
}: Props) {
  const [petakId, setPetakId] = useState<string | null>(null); // null = Semua Petak
  const [pekerjaIds, setPekerjaIds] = useState<string[]>([]);
  const [cariPekerja, setCariPekerja] = useState("");
  const [cuaca, setCuaca] = useState<Cuaca | null>(null);
  const [tanggal, setTanggal] = useState(todayIso());
  const [waktu, setWaktu] = useState("");
  const [keterangan, setKeterangan] = useState("");
  const [volumeAir, setVolumeAir] = useState("");
  const [jumlah, setJumlah] = useState("");
  const [varietas, setVarietas] = useState("");
  const [cariProduk, setCariProduk] = useState("");
  const [herbiId, setHerbiId] = useState("");
  const [herbiDosis, setHerbiDosis] = useState("");
  const [metodeUpah, setMetodeUpah] = useState<"hutang" | "tunai" | "transfer" | "cadangan">("hutang");
  const [akunUpahId, setAkunUpahId] = useState("");
  const [upahMap, setUpahMap] = useState<Record<string, string>>({});
  const [campuran, setCampuran] = useState<
    Array<{ produkId: string; nama: string; satuan: string; dosis: number }>
  >([]);
  const [saving, setSaving] = useState(false);

  const label = LABEL_JENIS[jenis];
  const hstTampil = hstPadaTanggal(tanggalMulai, tanggal) ?? hst;

  // Sinkron cuaca dari pengamatan cuaca terakhir (bila ada)
  useEffect(() => {
    if (!visible) return;
    if (!cuacaTerakhir) return;
    const c = cuacaTerakhir.cuaca;
    if (c === "cerah" || c === "mendung" || c === "hujan" || c === "angin_kencang") {
      setCuaca(c);
    } else if (cuacaTerakhir.curah_hujan_mm != null && cuacaTerakhir.curah_hujan_mm > 0) {
      setCuaca("hujan");
    }
  }, [visible, cuacaTerakhir]);
  const perluJumlah = jenis === "pemangkasan" || jenis === "penanaman";
  const perluVolume = jenis === "penyiraman" || jenis === "pembersihan";
  const perluVarietas = jenis === "penanaman";
  const tampilJumlahOpsional = jenis === "pascapanen";
  const bisaHerbisida = jenis === "pembersihan";

  const produkTerfilter = useMemo(() => {
    const q = cariProduk.trim().toLowerCase();
    const terpakai = new Set(campuran.map((c) => c.produkId));
    const list = produkList.filter(
      (p) => (p.jenis === "semprot" || p.jenis === "lain") && !terpakai.has(p.id),
    );
    if (!q) return list;
    return list.filter((p) => p.nama.toLowerCase().includes(q));
  }, [produkList, cariProduk, campuran]);

  const pekerjaTerfilter = useMemo(() => {
    const q = cariPekerja.trim().toLowerCase();
    if (!q) return pekerjaList;
    return pekerjaList.filter((p) => p.nama.toLowerCase().includes(q));
  }, [pekerjaList, cariPekerja]);

  function togglePekerja(id: string) {
    setPekerjaIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function tambahCampuran() {
    const p = produkList.find((x) => x.id === herbiId);
    const d = Number(herbiDosis.replace(",", "."));
    if (!p) {
      Alert.alert("Validasi", "Pilih produk herbisida terlebih dahulu.");
      return;
    }
    if (!Number.isFinite(d) || d <= 0) {
      Alert.alert("Validasi", "Isi dosis per liter (> 0).");
      return;
    }
    setCampuran((prev) => [
      ...prev,
      { produkId: p.id, nama: p.nama, satuan: p.satuan_default, dosis: d },
    ]);
    setHerbiId("");
    setHerbiDosis("");
  }

  async function simpan() {
    if (!petakId && petakList.length > 0 && petakList.length > 1) {
      // petakId null berarti "Semua Petak" — diizinkan
    }
    if (pekerjaIds.length === 0) {
      Alert.alert("Wajib pilih pekerja", "Setiap aktivitas harus ada minimal 1 pekerja yang mengerjakan.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || Number.isNaN(Date.parse(tanggal))) {
      Alert.alert("Validasi", "Tanggal tidak valid (format YYYY-MM-DD).");
      return;
    }
    if (waktu.trim() && !/^([01]\d|2[0-3]):[0-5]\d$/.test(waktu.trim())) {
      Alert.alert("Validasi", "Jam tidak valid (format HH:MM, contoh 07:30).");
      return;
    }
    const jml = jumlah.trim() ? Number(jumlah.replace(/\D/g, "")) : 0;
    const volAir = volumeAir.trim() ? Number(volumeAir.replace(/\D/g, "")) : null;
    if (bisaHerbisida && (herbiId || herbiDosis.trim()) && campuran.length === 0) {
      Alert.alert("Validasi", "Produk herbisida belum masuk campuran — tekan '+ Campuran' atau kosongkan pilihan.");
      return;
    }
    if (campuran.length > 0) {
      if (volAir == null || volAir <= 0) {
        Alert.alert("Validasi", "Volume larutan (liter) wajib diisi untuk campuran herbisida.");
        return;
      }
      for (const c of campuran) {
        const jh = Number((volAir * c.dosis).toFixed(3));
        const stok = stokMap[c.produkId] ?? 0;
        if (jh > stok) {
          Alert.alert(
            "Stok Kurang",
            `${c.nama}: butuh ${jh} ${c.satuan}, sisa stok hanya ${stok} ${c.satuan}.`,
          );
          return;
        }
      }
    }
    if (perluJumlah && jml <= 0) {
      Alert.alert("Validasi", `Jumlah ${jenis === "penanaman" ? "bibit" : "tanaman"} wajib diisi.`);
      return;
    }
    if (perluVolume && jenis !== "pembersihan" && (volAir == null || volAir <= 0)) {
      Alert.alert("Validasi", "Volume air (liter) wajib diisi untuk penyiraman.");
      return;
    }

    const upahTotal = pekerjaIds.reduce((sum, id) => {
      const manual = upahMap[id]?.trim();
      return sum + (manual ? Number(manual.replace(/\D/g, "") || "0") : Number(pekerjaList.find((p) => p.id === id)?.upah_default ?? 0));
    }, 0);
    const kandidat = akunList.filter((a) => a.aktif && (metodeUpah === "tunai" ? a.jenis === "kas" : metodeUpah === "transfer" ? a.jenis !== "kas" : metodeUpah === "cadangan"));
    const akunBayar = kandidat.find((a) => a.id === akunUpahId) ?? (kandidat.length === 1 ? kandidat[0] : undefined);
    if (metodeUpah !== "hutang" && upahTotal > 0 && !akunBayar) {
      Alert.alert("Akun belum dipilih", "Pilih akun sumber untuk pembayaran upah.");
      return;
    }
    if ((metodeUpah === "tunai" || metodeUpah === "transfer") && upahTotal > 0) {
      const cek = validasiSaldoAkun(akunBayar, upahTotal);
      if (!cek.ok) {
        Alert.alert("Validasi saldo", cek.pesan);
        return;
      }
    }
    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const petakNama = petakId
        ? petakList.find((p) => p.id === petakId)?.nama ?? "-"
        : "Semua Petak";
      const catatanDasar =
        [
          keterangan.trim(),
          perluVarietas && varietas.trim() ? `Varietas: ${varietas.trim()}` : "",
          perluJumlah || tampilJumlahOpsional ? `Jumlah: ${jml}` : "",
        ]
          .filter(Boolean)
          .join(" · ") || null;

      const baseRow = {
        siklus_id: siklusId,
        tanggal,
        jenis,
        petak_id: petakId,
        waktu: waktu.trim() ? `${waktu.trim()}:00` : null,
        pekerja_ids: pekerjaIds,
        volume_air_liter: perluVolume ? volAir : null,
        cuaca: cuaca,
        created_by: penggunaId,
      };
      type AppRow = typeof baseRow & {
        id: string;
        produk_id: string | null;
        dosis: number | null;
        satuan_dosis: string | null;
        jumlah_habis: number;
        catatan: string | null;
      };
      const appRows: AppRow[] =
        campuran.length > 0
          ? campuran.map((c) => ({
              ...baseRow,
              id: makeUuid(),
              produk_id: c.produkId,
              dosis: c.dosis,
              satuan_dosis: "per L",
              jumlah_habis: Number(((volAir ?? 0) * c.dosis).toFixed(3)),
              catatan:
                [catatanDasar, `Herbisida: ${c.nama} ${c.dosis}/L`].filter(Boolean).join(" · ") ||
                null,
            }))
          : [
              {
                ...baseRow,
                id: makeUuid(),
                produk_id: null,
                dosis: null,
                satuan_dosis: null,
                jumlah_habis: perluJumlah || tampilJumlahOpsional ? jml : 0,
                catatan: catatanDasar,
              },
            ];
      // Absensi per pekerja — upah masuk kewajiban (status belum), dibayar via alur upah biasa
      // Upah per pekerja: input manual menang atas upah_default
      const upahPerPekerja = (pid: string) => {
        const custom = upahMap[pid];
        if (custom && custom.trim()) return Number(custom.replace(/\D/g, "") || "0");
        return Number(pekerjaList.find((x) => x.id === pid)?.upah_default ?? 0);
      };
      const totalUpah = pekerjaIds.reduce((s, pid) => s + upahPerPekerja(pid), 0);
      const absRows = pekerjaIds.map((pid) => {
        const p = pekerjaList.find((x) => x.id === pid);
        return {
          id: makeUuid(),
          siklus_id: siklusId,
          pekerja_id: pid,
          petak_id: petakId,
          tanggal,
          jenis_kegiatan: jenis,
          kegiatan: `${label} ${petakNama}`.trim(),
          jumlah_hari: 1,
          upah: upahPerPekerja(pid),
          terbayar: metodeUpah === "hutang" ? 0 : upahPerPekerja(pid),
          status_bayar: metodeUpah === "hutang" ? "belum" : "lunas",
          created_by: penggunaId,
        };
      });
      const pengeluaranRows = metodeUpah !== "hutang" && totalUpah > 0 ? [{
          id: makeUuid(),
          siklus_id: siklusId,
          tanggal,
          kategori: "tenaga_kerja",
          barang_jasa: `Upah ${label} (${pekerjaIds.length} org, ${metodeUpah})`,
          kegiatan: `${label} — ${petakNama}`,
          total: totalUpah,
          sumber_dana: metodeUpah === "cadangan" ? "cadangan" : "kas",
          akun_id: akunBayar?.id ?? null,
          metode: metodeUpah === "cadangan" ? null : metodeUpah,
          status_anggaran: "dalam_pagu",
          created_by: penggunaId,
        }] : [];
      const { error: errSimpan } = await supabase.rpc("simpan_aktivitas_lapangan_terpadu", {
        p_aplikasi: appRows,
        p_absensi: absRows,
        p_pengeluaran: pengeluaranRows,
        p_utang: [],
      });
      if (errSimpan) throw errSimpan;

      setPetakId(null);
      setPekerjaIds([]);
      setCariPekerja("");
      setCuaca(null);
      setTanggal(todayIso());
      setWaktu("");
      setKeterangan("");
      setVolumeAir("");
      setJumlah("");
      setVarietas("");
      setCariProduk("");
      setHerbiId("");
      setHerbiDosis("");
      setCampuran([]);
      setMetodeUpah("hutang");
      setUpahMap({});
      onClose();
      await onSaved();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan aktivitas."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Catat {label}</Text>
          {hstTampil !== null ? <Text style={styles.muted}>HST {hstTampil} hari</Text> : null}
          <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll} nestedScrollEnabled>
            <Text style={styles.label}>Petak / Lahan</Text>
            <View style={styles.chipRow}>
              {petakList.length > 1 ? (
                <TouchableOpacity
                  style={[styles.chip, petakId === null && styles.chipActive]}
                  onPress={() => setPetakId(null)}
                >
                  <Text style={[styles.chipText, petakId === null && styles.chipTextActive]}>
                    Semua Petak
                  </Text>
                </TouchableOpacity>
              ) : null}
              {petakList.map((pt) => (
                <TouchableOpacity
                  key={pt.id}
                  style={[styles.chip, petakId === pt.id && styles.chipActive]}
                  onPress={() => setPetakId(pt.id)}
                >
                  <Text style={[styles.chipText, petakId === pt.id && styles.chipTextActive]}>
                    {pt.nama}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Pekerja yang mengerjakan (wajib, minimal 1)</Text>
            {pekerjaList.length > 5 ? (
              <TextInput
                style={styles.input}
                value={cariPekerja}
                onChangeText={setCariPekerja}
                placeholder="Cari nama pekerja..."
              />
            ) : null}
            <ScrollView style={{ maxHeight: 140 }} nestedScrollEnabled>
              <View style={styles.chipRow}>
                {pekerjaTerfilter.map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.chip, pekerjaIds.includes(p.id) && styles.chipActive]}
                    onPress={() => togglePekerja(p.id)}
                  >
                    <Text style={[styles.chipText, pekerjaIds.includes(p.id) && styles.chipTextActive]}>
                      {p.nama}
                    </Text>
                  </TouchableOpacity>
                ))}
                {pekerjaTerfilter.length === 0 ? (
                  <Text style={styles.muted}>Tidak ada pekerja cocok / belum ada pekerja.</Text>
                ) : null}
              </View>
            </ScrollView>
            {pekerjaIds.length > 0 ? (
              <Text style={styles.muted}>{pekerjaIds.length} pekerja dipilih</Text>
            ) : null}
            {pekerjaIds.length > 0 ? (
              <>
                <Text style={styles.label}>Upah per pekerja (kosongkan = pakai upah default)</Text>
                {pekerjaIds.map((pid) => {
                  const p = pekerjaList.find((x) => x.id === pid);
                  return (
                    <View key={pid} style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <Text style={{ flex: 1, fontSize: 13, color: warna.abu_333333 }} numberOfLines={1}>
                        {p?.nama ?? "Pekerja"} · default {formatRupiah(Number(p?.upah_default ?? 0))}
                      </Text>
                      <TextInput
                        style={[styles.input, { width: 130 }]}
                        value={upahMap[pid] ?? ""}
                        onChangeText={(t) => setUpahMap((prev) => ({ ...prev, [pid]: formatInputRibuan(t) }))}
                        placeholder={formatRupiah(Number(p?.upah_default ?? 0))}
                        keyboardType="numeric"
                      />
                    </View>
                  );
                })}
              </>
            ) : null}
            {pekerjaIds.length > 0 ? (
              <>
                <Text style={styles.label}>Status upah pekerja</Text>
                <View style={styles.chipRow}>
                  {(
                    [
                      { key: "hutang", label: "Belum dibayar" },
                      { key: "tunai", label: "Tunai" },
                      { key: "transfer", label: "Transfer" },
                      { key: "cadangan", label: "Cadangan" },
                    ] as const
                  ).map((m) => (
                    <TouchableOpacity
                      key={m.key}
                      style={[styles.chip, metodeUpah === m.key && styles.chipActive]}
                      onPress={() => setMetodeUpah(m.key)}
                    >
                      <Text style={[styles.chipText, metodeUpah === m.key && styles.chipTextActive]}>
                        {m.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {metodeUpah !== "hutang" && (
                  <View>
                    <RincianSaldoSiklus siklusId={siklusId} akunList={akunList} />
                    <View style={styles.chipRow}>
                    {akunList.filter((a) => a.aktif && (metodeUpah === "tunai" ? a.jenis === "kas" : metodeUpah === "transfer" ? a.jenis !== "kas" : true)).map((a) => (
                      <TouchableOpacity key={a.id} style={[styles.chip, (akunUpahId === a.id || (!akunUpahId && akunList.filter((x) => x.aktif && (metodeUpah === "tunai" ? x.jenis === "kas" : metodeUpah === "transfer" ? x.jenis !== "kas" : true)).length === 1)) && styles.chipActive]} onPress={() => setAkunUpahId(a.id)}>
                        <Text style={[styles.chipText, (akunUpahId === a.id || (!akunUpahId && akunList.filter((x) => x.aktif && (metodeUpah === "tunai" ? x.jenis === "kas" : metodeUpah === "transfer" ? x.jenis !== "kas" : true)).length === 1)) && styles.chipTextActive]}>{a.nama} · saldo fisik {formatRupiah(a.saldo)}</Text>
                      </TouchableOpacity>
                    ))}
                    </View>
                  </View>
                )}
              </>
            ) : null}

            {perluVolume ? (
              <>
                <Text style={styles.label}>
                  {jenis === "pembersihan" ? "Volume larutan (liter)" : "Volume air (liter)"}
                </Text>
                <TextInput
                  style={styles.input}
                  value={volumeAir}
                  onChangeText={setVolumeAir}
                  placeholder="Contoh: 200"
                  keyboardType="numeric"
                />
                {jenis === "pembersihan" ? (
                  <Text style={styles.muted}>
                    Isi jika memakai herbisida; kosongkan untuk pembersihan manual.
                  </Text>
                ) : null}
              </>
            ) : null}
            {bisaHerbisida ? (
              <>
                <Text style={styles.label}>Produk herbisida (opsional, bisa campuran)</Text>
                {produkList.length > 4 ? (
                  <TextInput
                    style={styles.input}
                    value={cariProduk}
                    onChangeText={setCariProduk}
                    placeholder="Cari nama produk..."
                  />
                ) : null}
                <ScrollView style={{ maxHeight: 120 }} nestedScrollEnabled>
                  <View style={styles.chipRow}>
                    {produkTerfilter.map((p) => (
                      <TouchableOpacity
                        key={p.id}
                        style={[styles.chip, herbiId === p.id && styles.chipActive]}
                        onPress={() => setHerbiId(herbiId === p.id ? "" : p.id)}
                      >
                        <Text style={[styles.chipText, herbiId === p.id && styles.chipTextActive]}>
                          {p.nama}
                        </Text>
                      </TouchableOpacity>
                    ))}
                    {produkTerfilter.length === 0 ? (
                      <Text style={styles.muted}>
                        {campuran.length > 0
                          ? "Semua produk sudah masuk campuran."
                          : "Tidak ada produk semprot/lain — daftarkan dulu di menu Beli."}
                      </Text>
                    ) : null}
                  </View>
                </ScrollView>
                {herbiId ? (
                  <View style={{ marginTop: 8 }}>
                    <Text style={styles.label}>
                      Dosis per liter — sisa stok:{" "}
                      {stokMap[herbiId] ?? 0}{" "}
                      {produkList.find((p) => p.id === herbiId)?.satuan_default ?? ""}
                    </Text>
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        value={herbiDosis}
                        onChangeText={setHerbiDosis}
                        placeholder="Contoh: 2 (ml atau gr per liter)"
                        keyboardType="decimal-pad"
                      />
                      <TouchableOpacity style={styles.primaryBtn} onPress={tambahCampuran}>
                        <Text style={styles.primaryBtnText}>+ Campuran</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : null}
                {campuran.length > 0 ? (
                  <View style={{ marginTop: 8 }}>
                    <Text style={styles.label}>Campuran herbisida:</Text>
                    {campuran.map((c, i) => (
                      <View
                        key={c.produkId}
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "center",
                          paddingVertical: 4,
                        }}
                      >
                        <Text style={{ fontSize: 13, color: warna.abu_333333 }}>
                          {c.nama} — {c.dosis}/{c.satuan} per L
                        </Text>
                        <TouchableOpacity
                          onPress={() =>
                            setCampuran((prev) => prev.filter((_, idx) => idx !== i))
                          }
                        >
                          <Text style={{ color: warna.merah, fontWeight: "700", fontSize: 13 }}>
                            Hapus
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                ) : null}
              </>
            ) : null}
            {perluJumlah || tampilJumlahOpsional ? (
              <>
                <Text style={styles.label}>
                  {jenis === "penanaman"
                    ? "Jumlah bibit"
                    : jenis === "pascapanen"
                      ? "Jumlah kg disortir (opsional)"
                      : "Jumlah tanaman"}
                </Text>
                <TextInput
                  style={styles.input}
                  value={jumlah}
                  onChangeText={setJumlah}
                  placeholder={
                    jenis === "penanaman"
                      ? "Contoh: 1200"
                      : jenis === "pascapanen"
                        ? "Contoh: 50"
                        : "Contoh: 300"
                  }
                  keyboardType="numeric"
                />
              </>
            ) : null}
            {perluVarietas ? (
              <>
                <Text style={styles.label}>Varietas (opsional)</Text>
                <TextInput
                  style={styles.input}
                  value={varietas}
                  onChangeText={setVarietas}
                  placeholder="Contoh: Cabai Rawit, Cabai Keriting"
                />
              </>
            ) : null}
            <Text style={styles.label}>Tanggal aktivitas</Text>
            <View style={styles.chipRow}>
              {[
                { key: "hari_ini", label: "Hari ini" },
                { key: "kemarin", label: "Kemarin" },
              ].map((t) => {
                const val =
                  t.key === "hari_ini"
                    ? todayIso()
                    : new Date(Date.now() - 86400000).toISOString().slice(0, 10);
                return (
                  <TouchableOpacity
                    key={t.key}
                    style={[styles.chip, tanggal === val && styles.chipActive]}
                    onPress={() => setTanggal(val)}
                  >
                    <Text style={[styles.chipText, tanggal === val && styles.chipTextActive]}>
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              style={styles.input}
              value={tanggal}
              onChangeText={setTanggal}
              placeholder="YYYY-MM-DD"
            />
            <Text style={styles.label}>Jam (opsional)</Text>
            <TextInput
              style={styles.input}
              value={waktu}
              onChangeText={setWaktu}
              placeholder="07:30"
              keyboardType="numbers-and-punctuation"
            />
            <Text style={styles.label}>Cuaca saat aktivitas</Text>
            {cuacaTerakhir ? (
              <Text style={styles.muted}>
                Mengikuti pengamatan cuaca {cuacaTerakhir.tanggal}
                {cuacaTerakhir.curah_hujan_mm != null ? ` · ${cuacaTerakhir.curah_hujan_mm} mm` : ""}
                {cuacaTerakhir.cuaca ? ` · ${cuacaTerakhir.cuaca.replace("_", " ")}` : ""}
              </Text>
            ) : null}
            <View style={styles.chipRow}>
              {(["cerah", "mendung", "hujan", "angin_kencang"] as Cuaca[]).map((c) => (
                <TouchableOpacity
                  key={c}
                  style={[styles.chip, cuaca === c && styles.chipActive]}
                  onPress={() => setCuaca(cuaca === c ? null : c)}
                >
                  <Text style={[styles.chipText, cuaca === c && styles.chipTextActive]}>{c}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Keterangan (opsional)</Text>
            <TextInput
              style={styles.input}
              value={keterangan}
              onChangeText={setKeterangan}
              placeholder="Catatan singkat"
              multiline
            />
          </ScrollView>
          <View style={styles.rowBtns}>
            <TouchableOpacity style={[styles.cancelBtn, styles.flexBtn]} onPress={onClose}>
              <Text style={styles.cancelBtnText}>Batal</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.primaryBtn, styles.flexBtn]}
              onPress={simpan}
              disabled={saving}
            >
              <Text style={styles.primaryBtnText}>{saving ? "Menyimpan..." : "Simpan"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: warna.latarModal,
    justifyContent: "flex-end",
  },
  card: {
    backgroundColor: warna.putih,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
    maxHeight: "88%",
  },
  title: { fontSize: 17, fontWeight: "700", color: warna.hijauTua, marginBottom: 8 },
  scroll: { flexGrow: 0 },
  label: { fontWeight: "700", fontSize: 13, color: warna.abu_333333, marginTop: 10, marginBottom: 6 },
  muted: { color: warna.abu_666666, fontSize: 12, marginTop: 4 },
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
  input: {
    borderWidth: 1,
    borderColor: warna.abu_CCCCCC,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  rowBtns: { flexDirection: "row", gap: 10, marginTop: 14 },
  flexBtn: { flex: 1 },
  primaryBtn: {
    backgroundColor: warna.hijauTua,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  primaryBtnText: { color: warna.putih, fontWeight: "700" },
  cancelBtn: {
    borderWidth: 1,
    borderColor: warna.abu_999999,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  cancelBtnText: { color: warna.abu_555555, fontWeight: "700" },
});
