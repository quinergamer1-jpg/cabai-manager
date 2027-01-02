import React, { useCallback, useEffect, useState } from "react";
import { warna } from "../lib/tema";
import {
  ActivityIndicator,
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
import { fetchRincianAkun, hitungSemuaSaldoAkun, type RincianTransaksi, type SaldoAkun } from "../lib/akun";
import { supabase } from "../lib/supabase";
import { getErrMsg, getPenggunaId, makeUuid, todayIso } from "../lib/utils";
import { konfirmasiSimpan, tampilkanError } from "../lib/konfirmasi";
import { hitungBiayaAdmin, hitungSelisihSaldo } from "@cabai/core";
import LokasiCadangan from "../components/LokasiCadangan";
import { muatLokasiCadangan } from "../lib/cadangan";
import BukuDanaSiklus from "../components/BukuDanaSiklus";

const JENIS_LABEL: Record<"kas" | "bank" | "ewallet", string> = {
  kas: "Kas Tunai",
  bank: "Rekening Bank",
  ewallet: "E-Wallet",
};
const JENIS_LIST = ["kas", "bank", "ewallet"] as const;

export default function AkunDanaScreen({ onBack, siklusId }: { onBack: () => void; siklusId?: string | null }) {
  const [loading, setLoading] = useState(true);
  const [daftar, setDaftar] = useState<SaldoAkun[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [nama, setNama] = useState("");
  const [jenis, setJenis] = useState<"kas" | "bank" | "ewallet">("kas");
  const [saldoAwalStr, setSaldoAwalStr] = useState("");
  const [aktif, setAktif] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rincianAkunId, setRincianAkunId] = useState<string | null>(null);
  const [rincian, setRincian] = useState<RincianTransaksi[] | null>(null);
  const [rincianLoading, setRincianLoading] = useState(false);
  const [cadangan, setCadangan] = useState<{ saldo: number; masuk: number; keluar: number } | null>(null);
  const [showSetor, setShowSetor] = useState(false);
  const [setorAkunId, setSetorAkunId] = useState<string | null>(null);
  const [setorJumlahStr, setSetorJumlahStr] = useState("");
  const [setorKet, setSetorKet] = useState("");
  const [showTransfer, setShowTransfer] = useState(false);
  const [transferDariId, setTransferDariId] = useState<string | null>(null);
  const [transferKeId, setTransferKeId] = useState<string | null>(null);
  const [transferJumlahStr, setTransferJumlahStr] = useState("");
  const [transferAdminStr, setTransferAdminStr] = useState("");
  const [transferKet, setTransferKet] = useState("");
  const [cekAkunId, setCekAkunId] = useState<string | null>(null);
  const [saldoAktualStr, setSaldoAktualStr] = useState("");
  const [catatanCek, setCatatanCek] = useState("");
  const [riwayatCek, setRiwayatCek] = useState<Array<{ tanggal: string; saldo_catatan: number; saldo_aktual: number }>>([]);

  async function bukaCekSaldo(id: string) {
    setCekAkunId(id);
    setSaldoAktualStr("");
    setCatatanCek("");
    setRiwayatCek([]);
    const { data, error } = await supabase.from("rekonsiliasi_akun")
      .select("tanggal, saldo_catatan, saldo_aktual").eq("akun_id", id)
      .order("created_at", { ascending: false }).limit(10);
    if (error) Alert.alert("Riwayat belum tersedia", error.message);
    else setRiwayatCek(data ?? []);
  }

  async function simpanCekSaldo() {
    if (!cekAkunId || !saldoAktualStr.trim()) return;
    setSaving(true);
    try {
      const akun = (await hitungSemuaSaldoAkun()).find((a) => a.id === cekAkunId);
      if (!akun) throw new Error("Akun tidak ditemukan.");
      const aktual = Number(saldoAktualStr.replace(/\D/g, "") || "0");
      hitungSelisihSaldo(akun.saldo, aktual);
      const { error } = await supabase.from("rekonsiliasi_akun").insert({
        id: makeUuid(), akun_id: akun.id, tanggal: todayIso(),
        saldo_catatan: akun.saldo, saldo_aktual: aktual,
        catatan: catatanCek.trim() || null, created_by: await getPenggunaId(),
      });
      if (error) throw error;
      await bukaCekSaldo(akun.id);
    } catch (e) { Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan pencocokan saldo.")); }
    finally { setSaving(false); }
  }

  async function toggleRincian(akunId: string) {
    if (rincianAkunId === akunId) {
      setRincianAkunId(null);
      setRincian(null);
      return;
    }
    setRincianAkunId(akunId);
    setRincian(null);
    setRincianLoading(true);
    try {
      setRincian(await fetchRincianAkun(akunId));
    } catch {
      setRincian([]);
    } finally {
      setRincianLoading(false);
    }
  }

  const muatData = useCallback(async () => {
    setLoading(true);
    try {
      setDaftar(await hitungSemuaSaldoAkun());
      if (siklusId) {
        const { data: mut } = await supabase
          .from("cadangan_mutasi")
          .select("jenis, jumlah, saldo_sesudah")
          .eq("siklus_id", siklusId)
          .order("created_at", { ascending: false })
          .limit(500);
        const rows = mut ?? [];
        setCadangan({
          saldo: rows.length > 0 ? Number(rows[0].saldo_sesudah) : 0,
          masuk: rows.filter((r) => r.jenis === "masuk").reduce((a, r) => a + Number(r.jumlah), 0),
          keluar: rows.filter((r) => r.jenis === "keluar").reduce((a, r) => a + Number(r.jumlah), 0),
        });
      } else {
        setCadangan(null);
      }
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal memuat akun dana."));
    } finally {
      setLoading(false);
    }
  }, [siklusId]);

  useEffect(() => {
    muatData();
  }, [muatData]);

  function bukaForm(a?: SaldoAkun) {
    setEditId(a?.id ?? null);
    setNama(a?.nama ?? "");
    setJenis(a?.jenis ?? "kas");
    setSaldoAwalStr(a ? formatInputRibuan(String(a.saldo_awal)) : "");
    setAktif(a?.aktif ?? true);
    setShowForm(true);
  }

  async function simpan() {
    if (!nama.trim()) {
      Alert.alert("Validasi", "Nama akun wajib diisi.");
      return;
    }
    const saldoAwal = Number(saldoAwalStr.replace(/\D/g, "") || "0");
    konfirmasiSimpan(
      editId ? "Simpan Perubahan Akun" : "Tambah Akun Dana",
      `Nama: ${nama.trim()}\nJenis: ${jenis === "bank" ? "Bank" : jenis === "ewallet" ? "E-Wallet" : "Kas Tunai"}\nSaldo awal: ${formatRupiah(saldoAwal)}\nStatus: ${aktif ? "Aktif" : "Nonaktif"}`,
      async () => {
        setSaving(true);
        try {
          const penggunaId = await getPenggunaId();
          const basePayload = {
            nama: nama.trim(),
            jenis,
            saldo_awal: saldoAwal,
            aktif,
          };
          const { error } = editId
            ? await supabase.from("akun_dana").update(basePayload).eq("id", editId)
            : await supabase.from("akun_dana").insert({ ...basePayload, created_by: penggunaId });
          if (error) throw error;
          setShowForm(false);
          await muatData();
        } catch (e) {
          tampilkanError("Gagal Simpan Akun", getErrMsg(e, "Gagal menyimpan akun."));
        } finally {
          setSaving(false);
        }
      },
    );
  }

  async function simpanSetor() {
    if (!siklusId || !cadangan) return;
    const jumlah = Number(setorJumlahStr.replace(/\D/g, "") || "0");
    if (!setorAkunId) {
      Alert.alert("Validasi", "Pilih akun sumber dana terlebih dahulu.");
      return;
    }
    if (jumlah <= 0) {
      Alert.alert("Validasi", "Nominal setoran harus lebih dari 0.");
      return;
    }
    const akun = daftar.find((a) => a.id === setorAkunId);
    if (!akun || jumlah > akun.saldo) {
      Alert.alert("Saldo tidak cukup", "Nominal melebihi saldo akun yang dipilih.");
      return;
    }
    try {
      const { ringkasan } = await muatLokasiCadangan(siklusId);
      if (!ringkasan.lengkap || (ringkasan.perAkun[akun.id] ?? 0) + jumlah > akun.saldo) {
        Alert.alert("Periksa lokasi", "Lengkapi lokasi cadangan dan pilih akun dengan saldo fisik yang cukup.");
        return;
      }
    } catch (e) {
      Alert.alert("Gagal memeriksa lokasi", getErrMsg(e, "Muat ulang lokasi cadangan."));
      return;
    }
    konfirmasiSimpan(
      "Setor ke Dana Cadangan",
      `Nominal: ${formatRupiah(jumlah)}\nDari akun: ${akun?.nama ?? "-"}\nSaldo cadangan: ${formatRupiah(cadangan.saldo)} → ${formatRupiah(cadangan.saldo + jumlah)}\n${setorKet.trim() ? `Catatan: ${setorKet.trim()}` : ""}`,
      async () => {
        setSaving(true);
        try {
          const penggunaId = await getPenggunaId();
          const { error: errC } = await supabase.from("cadangan_mutasi").insert({
            id: makeUuid(),
            siklus_id: siklusId,
            tanggal: todayIso(),
            jenis: "masuk",
            jumlah,
            akun_id: setorAkunId,
            saldo_sesudah: cadangan.saldo + jumlah,
            keterangan: `Setoran manual dari ${akun?.nama ?? "akun"}`,
            created_by: penggunaId,
          });
          if (errC) throw errC;
          setShowSetor(false);
          await muatData();
        } catch (e) {
          Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan setoran cadangan."));
        } finally {
          setSaving(false);
        }
      },
    );
  }

  async function simpanTransfer() {
    const jumlah = Number(transferJumlahStr.replace(/\D/g, "") || "0");
    const admin = Number(transferAdminStr.replace(/\D/g, "") || "0");
    const dari = daftar.find((a) => a.id === transferDariId);
    const ke = daftar.find((a) => a.id === transferKeId);
    if (!dari || !ke || dari.id === ke.id || jumlah <= 0) {
      Alert.alert("Validasi", "Pilih akun sumber, akun tujuan yang berbeda, dan nominal lebih dari 0.");
      return;
    }
    const rincian = hitungBiayaAdmin(jumlah, admin, "sumber");
    if (rincian.keluarSumber > dari.saldo) {
      Alert.alert("Saldo tidak cukup", `${dari.nama} hanya memiliki saldo ${formatRupiah(dari.saldo)}.`);
      return;
    }
    konfirmasiSimpan("Transfer Antar-Akun", `Dari: ${dari.nama}\nKe: ${ke.nama}\nNominal: ${formatRupiah(jumlah)}\nAdmin: ${formatRupiah(admin)}\nTotal keluar: ${formatRupiah(rincian.keluarSumber)}\n${transferKet.trim() ? `Catatan: ${transferKet.trim()}` : ""}`, async () => {
      setSaving(true);
      try {
        const terbaru = await hitungSemuaSaldoAkun();
        const sumberTerbaru = terbaru.find((a) => a.id === dari.id && a.aktif);
        if (!sumberTerbaru || rincian.keluarSumber > sumberTerbaru.saldo) {
          Alert.alert("Saldo berubah", "Saldo akun sumber tidak mencukupi. Muat ulang dan periksa transaksi.");
          await muatData();
          return;
        }
        const penggunaId = await getPenggunaId();
        const { error } = await supabase.rpc("catat_transfer_antar_akun", {
          p_dari: dari.id, p_ke: ke.id, p_jumlah: jumlah, p_siklus: siklusId ?? null,
          p_tanggal: todayIso(), p_pengguna: penggunaId, p_catatan: transferKet.trim(),
          p_admin: admin,
        });
        if (error) throw error;
        setShowTransfer(false); setTransferJumlahStr(""); setTransferAdminStr(""); setTransferKet(""); await muatData();
      } catch (e) { Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan transfer antar-akun.")); }
      finally { setSaving(false); }
    });
  }

  async function hapus(a: SaldoAkun) {
    Alert.alert("Hapus akun?", `${a.nama} akan dinonaktifkan (data transaksi tetap tersimpan).`, [
      { text: "Batal", style: "cancel" },
      {
        text: "Nonaktifkan",
        style: "destructive",
        onPress: async () => {
          try {
            const { error } = await supabase
              .from("akun_dana")
              .update({ aktif: false, deleted_at: new Date().toISOString() })
              .eq("id", a.id);
            if (error) throw error;
            await muatData();
          } catch (e) {
            Alert.alert("Gagal", getErrMsg(e, "Gagal menonaktifkan akun."));
          }
        },
      },
    ]);
  }

  const totalKas = daftar.filter((a) => a.aktif).reduce((acc, a) => acc + a.saldo, 0);

  return (
    <View style={styles.stack}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Akun Dana</Text>
      <Text style={styles.muted}>
        Saldo berjalan = saldo awal + kas masuk − pengeluaran. Nomor rekening tidak disimpan — cukup nama
        akun (mis. "Kas Kecil", "BCA Usaha").
      </Text>

      {loading ? (
        <ActivityIndicator size="large" color={warna.primary} />
      ) : (
        <>
          <View style={styles.card}>
            <Text style={styles.muted}>Total Saldo Semua Akun Aktif</Text>
            <Text style={styles.totalSaldo}>{formatRupiah(totalKas)}</Text>
          </View>
          <BukuDanaSiklus key={daftar.map((a) => `${a.id}:${a.saldo}`).join("|")} siklusId={siklusId} />
          <TouchableOpacity style={[styles.secondaryBtn, { marginBottom: 10 }]} onPress={() => { setTransferDariId(daftar.find((a) => a.aktif)?.id ?? null); setTransferKeId(null); setTransferJumlahStr(""); setTransferKet(""); setShowTransfer(true); }}>
            <Text style={styles.secondaryBtnText}>⇄ Transfer Antar-Akun</Text>
          </TouchableOpacity>

          {cadangan ? (
            <View style={[styles.card, { borderColor: warna.cokelat }]}>
              <Text style={styles.value}>💰 Dana Cadangan (cadangan siklus)</Text>
              <Text style={[styles.muted, { fontWeight: "700", color: warna.hijauTua, fontSize: 16 }]}>
                Saldo cadangan: {formatRupiah(cadangan.saldo)}
              </Text>
              <Text style={styles.muted}>
                Masuk: {formatRupiah(cadangan.masuk)} · Keluar: {formatRupiah(cadangan.keluar)}
              </Text>
              <Text style={styles.muted}>
                Cadangan diatur otomatis per MoU — setor manual di sini dihitung sebagai saldo, sehingga
                top-up otomatis periode berikutnya menyesuaikan (tidak dobel).
              </Text>
              <TouchableOpacity
                style={[styles.secondaryBtn, { marginTop: 8 }]}
                onPress={() => {
                  setSetorAkunId(null);
                  setSetorJumlahStr("");
                  setSetorKet("");
                  setShowSetor(true);
                }}
              >
                <Text style={styles.secondaryBtnText}>＋ Setor ke Cadangan</Text>
              </TouchableOpacity>
            </View>
          ) : null}
          {siklusId ? <LokasiCadangan siklusId={siklusId} versi={cadangan?.masuk ?? 0} /> : null}

          {daftar.map((a) => (
            <View key={a.id} style={[styles.card, !a.aktif && { backgroundColor: warna.abu_F5F5F5, borderColor: warna.abu_DDDDDD }]}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={styles.value}>{a.nama}</Text>
                <View style={styles.jenisBadge}>
                  <Text style={styles.jenisText}>{JENIS_LABEL[a.jenis] ?? a.jenis}</Text>
                </View>
              </View>
              {!a.aktif ? <Text style={[styles.muted, { color: warna.merah }]}>Nonaktif</Text> : null}
              <Text style={styles.muted}>Saldo awal: {formatRupiah(a.saldo_awal)}</Text>
              <Text style={styles.muted}>
                Masuk: {formatRupiah(a.totalMasuk)} · Keluar: {formatRupiah(a.totalKeluar)}
              </Text>
              <Text style={[styles.muted, { fontWeight: "700", color: a.saldo < 0 ? warna.merah : warna.hijauTua }]}>
                Saldo sekarang: {formatRupiah(a.saldo)}
              </Text>
              <TouchableOpacity style={styles.secondaryBtn} onPress={() => void bukaCekSaldo(a.id)}>
                <Text style={styles.secondaryBtnText}>Cocokkan Saldo</Text>
              </TouchableOpacity>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                <TouchableOpacity
                  style={[styles.secondaryBtn, { flex: 1 }]}
                  onPress={() => toggleRincian(a.id)}
                >
                  <Text style={styles.secondaryBtnText}>
                    {rincianAkunId === a.id ? "Tutup Rincian" : "Rincian"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.secondaryBtn, { flex: 1 }]} onPress={() => bukaForm(a)}>
                  <Text style={styles.secondaryBtnText}>Ubah</Text>
                </TouchableOpacity>
                {a.aktif ? (
                  <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, borderColor: warna.merah }]} onPress={() => hapus(a)}>
                    <Text style={[styles.secondaryBtnText, { color: warna.merah }]}>Nonaktifkan</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              {rincianAkunId === a.id ? (
                <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: warna.garis, paddingTop: 8 }}>
                  {rincianLoading ? (
                    <ActivityIndicator size="small" color={warna.primary} />
                  ) : (rincian ?? []).length === 0 ? (
                    <Text style={styles.muted}>Belum ada transaksi.</Text>
                  ) : (
                    rincian!.map((r, i) => (
                      <Text
                        key={i}
                        style={[
                          styles.muted,
                          { color: r.jumlah >= 0 ? warna.hijau : warna.merah },
                        ]}
                      >
                        {r.jumlah >= 0 ? "+" : "−"} {formatRupiah(Math.abs(r.jumlah))} · {r.tanggal} ·{" "}
                        {r.keterangan}
                        {r.metode ? ` (${r.metode})` : ""}
                      </Text>
                    ))
                  )}
                </View>
              ) : null}
            </View>
          ))}

          <TouchableOpacity style={[styles.primaryBtn, { marginTop: 8 }]} onPress={() => bukaForm()}>
            <Text style={styles.primaryBtnText}>+ Tambah Akun</Text>
          </TouchableOpacity>
        </>
      )}

      <Modal visible={showForm} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <ScrollView contentContainerStyle={styles.modalCard}>
            <Text style={styles.sectionTitle}>{editId ? "Ubah Akun" : "Tambah Akun"}</Text>
            <Text style={styles.label}>Nama Akun</Text>
            <TextInput
              style={styles.input}
              value={nama}
              onChangeText={setNama}
              placeholder="Contoh: Kas Kecil / BCA Usaha"
            />
            <Text style={[styles.label, { marginTop: 10 }]}>Jenis</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {JENIS_LIST.map((j) => (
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
            <Text style={[styles.label, { marginTop: 10 }]}>Saldo Awal (Rp)</Text>
            <TextInput
              style={styles.input}
              value={saldoAwalStr}
              onChangeText={(t) => setSaldoAwalStr(formatInputRibuan(t))}
              placeholder="0"
              keyboardType="numeric"
            />
            <TouchableOpacity
              style={[styles.chip, aktif && styles.chipActive, { marginTop: 12, alignSelf: "flex-start" }]}
              onPress={() => setAktif((v) => !v)}
            >
              <Text style={[styles.chipText, aktif && styles.chipTextActive]}>
                {aktif ? "Aktif" : "Nonaktif"}
              </Text>
            </TouchableOpacity>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, borderColor: warna.teksPudar2 }]}
                onPress={() => setShowForm(false)}
              >
                <Text style={[styles.secondaryBtnText, { color: warna.teksLembut }]}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, backgroundColor: saving ? warna.nonaktif : warna.hijau }]}
                onPress={simpan}
                disabled={saving}
              >
                <Text style={[styles.secondaryBtnText, { color: warna.putih }]}>
                  {saving ? "Menyimpan..." : "Simpan"}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={showSetor} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <ScrollView contentContainerStyle={styles.modalCard}>
            <Text style={styles.sectionTitle}>Setor ke Dana Cadangan</Text>
            <Text style={styles.muted}>
              Tandai sebagian saldo akun sebagai cadangan untuk siklus ini. Uang tetap berada di akun tersebut.
            </Text>
            <Text style={[styles.label, { marginTop: 10 }]}>Dari Akun</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {daftar
                .filter((a) => a.aktif)
                .map((a) => (
                  <TouchableOpacity
                    key={a.id}
                    style={[styles.chip, setorAkunId === a.id && styles.chipActive]}
                    onPress={() => setSetorAkunId(a.id)}
                  >
                    <Text style={[styles.chipText, setorAkunId === a.id && styles.chipTextActive]}>
                      {a.nama} ({formatRupiah(a.saldo)})
                    </Text>
                  </TouchableOpacity>
                ))}
            </View>
            <Text style={[styles.label, { marginTop: 10 }]}>Nominal (Rp)</Text>
            <TextInput
              style={styles.input}
              value={setorJumlahStr}
              onChangeText={(t) => setSetorJumlahStr(formatInputRibuan(t))}
              placeholder="0"
              keyboardType="numeric"
            />
            <Text style={[styles.label, { marginTop: 10 }]}>Catatan (opsional)</Text>
            <TextInput
              style={styles.input}
              value={setorKet}
              onChangeText={setSetorKet}
              placeholder="Contoh: setor awal siklus"
            />
            <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, borderColor: warna.teksPudar2 }]}
                onPress={() => setShowSetor(false)}
              >
                <Text style={[styles.secondaryBtnText, { color: warna.teksLembut }]}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, backgroundColor: saving ? warna.nonaktif : warna.hijau }]}
                onPress={simpanSetor}
                disabled={saving}
              >
                <Text style={[styles.secondaryBtnText, { color: warna.putih }]}>
                  {saving ? "Menyimpan..." : "Setor"}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
      <Modal visible={!!cekAkunId} animationType="slide" transparent>
        <View style={styles.modalBackdrop}><View style={styles.modalCard}>
          <Text style={styles.sectionTitle}>Cocokkan Saldo</Text>
          {(() => {
            const akun = daftar.find((a) => a.id === cekAkunId);
            if (!akun) return null;
            const aktual = Number(saldoAktualStr.replace(/\D/g, "") || "0");
            const selisih = hitungSelisihSaldo(akun.saldo, aktual);
            return <>
              <Text style={styles.muted}>{akun.nama} · Saldo catatan {formatRupiah(akun.saldo)}</Text>
              <Text style={styles.label}>Saldo nyata (Rp)</Text>
              <TextInput style={styles.input} value={saldoAktualStr} onChangeText={(t) => setSaldoAktualStr(formatInputRibuan(t))} keyboardType="numeric" placeholder="Masukkan saldo nyata" />
              {saldoAktualStr ? <Text style={[styles.muted, { color: selisih === 0 ? warna.hijauTua : warna.merah }]}>
                {selisih === 0 ? "Saldo cocok" : selisih < 0 ? `Kurang ${formatRupiah(-selisih)}` : `Lebih ${formatRupiah(selisih)}`}
              </Text> : null}
              <Text style={styles.muted}>Perbandingan ini tidak mengubah transaksi.</Text>
              <TextInput style={styles.input} value={catatanCek} onChangeText={setCatatanCek} placeholder="Catatan (opsional)" />
              <TouchableOpacity style={styles.secondaryBtn} onPress={simpanCekSaldo} disabled={saving || !saldoAktualStr.trim()}>
                <Text style={styles.secondaryBtnText}>Simpan Pencocokan</Text>
              </TouchableOpacity>
              {riwayatCek.map((r, i) => <Text key={i} style={styles.muted}>
                {r.tanggal} · Selisih {formatRupiah(hitungSelisihSaldo(Number(r.saldo_catatan), Number(r.saldo_aktual)))}
              </Text>)}
            </>;
          })()}
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => setCekAkunId(null)}><Text style={styles.secondaryBtnText}>Tutup</Text></TouchableOpacity>
        </View></View>
      </Modal>
      <Modal visible={showTransfer} animationType="slide" transparent>
        <View style={styles.modalBackdrop}><ScrollView contentContainerStyle={styles.modalCard}>
          <Text style={styles.sectionTitle}>Transfer Antar-Akun</Text>
          <Text style={styles.muted}>Bukan pendapatan atau biaya. Saldo akun sumber berkurang dan tujuan bertambah.</Text>
          <Text style={styles.label}>Dari Akun</Text><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{daftar.filter((a) => a.aktif).map((a) => <TouchableOpacity key={a.id} style={[styles.chip, transferDariId === a.id && styles.chipActive]} onPress={() => setTransferDariId(a.id)}><Text style={[styles.chipText, transferDariId === a.id && styles.chipTextActive]}>{a.nama} ({formatRupiah(a.saldo)})</Text></TouchableOpacity>)}</View>
          <Text style={styles.label}>Ke Akun</Text><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{daftar.filter((a) => a.aktif && a.id !== transferDariId).map((a) => <TouchableOpacity key={a.id} style={[styles.chip, transferKeId === a.id && styles.chipActive]} onPress={() => setTransferKeId(a.id)}><Text style={[styles.chipText, transferKeId === a.id && styles.chipTextActive]}>{a.nama}</Text></TouchableOpacity>)}</View>
          <Text style={styles.label}>Nominal (Rp)</Text><TextInput style={styles.input} value={transferJumlahStr} onChangeText={(t) => setTransferJumlahStr(formatInputRibuan(t))} keyboardType="numeric" placeholder="0" />
          <Text style={styles.label}>Biaya admin (Rp)</Text><TextInput style={styles.input} value={transferAdminStr} onChangeText={(t) => setTransferAdminStr(formatInputRibuan(t))} keyboardType="numeric" placeholder="0" />
          <Text style={styles.muted}>Admin dipotong dari akun sumber dan dicatat terpisah.</Text>
          <Text style={styles.label}>Catatan (opsional)</Text><TextInput style={styles.input} value={transferKet} onChangeText={setTransferKet} placeholder="Contoh: pindah kas operasional" />
          <TouchableOpacity style={[styles.secondaryBtn, { marginTop: 12, backgroundColor: warna.hijau }]} onPress={simpanTransfer} disabled={saving}><Text style={[styles.secondaryBtnText, { color: warna.putih }]}>{saving ? "Menyimpan..." : "Simpan Transfer"}</Text></TouchableOpacity>
          <TouchableOpacity style={[styles.secondaryBtn, { marginTop: 8 }]} onPress={() => setShowTransfer(false)}><Text style={styles.secondaryBtnText}>Batal</Text></TouchableOpacity>
        </ScrollView></View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  backBtn: {
    alignSelf: "flex-start",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: warna.hijauPucat,
  },
  backBtnText: { fontSize: 15, fontWeight: "600", color: warna.hijauTua },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: warna.hijauTua, marginTop: 4 },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: warna.garis,
    gap: 4,
  },
  value: { fontSize: 17, fontWeight: "600", color: warna.teks },
  muted: { fontSize: 14, color: warna.teksPudar },
  totalSaldo: { fontSize: 24, fontWeight: "800", color: warna.hijauTua },
  jenisBadge: { backgroundColor: warna.biruMuda, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  jenisText: { fontSize: 12, fontWeight: "700", color: warna.biru },
  secondaryBtn: {
    minHeight: 44,
    backgroundColor: warna.putih,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: warna.hijau,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: { color: warna.hijau, fontSize: 15, fontWeight: "700" },
  primaryBtn: {
    minHeight: 48,
    backgroundColor: warna.hijauTua,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { color: warna.putih, fontSize: 15, fontWeight: "700" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: warna.latarModal,
    justifyContent: "center",
    padding: 16,
  },
  modalCard: {
    backgroundColor: warna.putih,
    borderRadius: 16,
    padding: 20,
    gap: 6,
  },
  label: { fontSize: 13, fontWeight: "600", color: warna.abu_374151 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    backgroundColor: warna.abu_FAFAFA,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    backgroundColor: warna.putih,
  },
  chipActive: { backgroundColor: warna.hijauTua, borderColor: warna.hijauTua },
  chipText: { fontSize: 13, fontWeight: "600", color: warna.teksLembut },
  chipTextActive: { color: warna.putih },
});
