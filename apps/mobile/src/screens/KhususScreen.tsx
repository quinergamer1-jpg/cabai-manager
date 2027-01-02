import React, { useCallback, useEffect, useState } from "react";
import { warna } from "../lib/tema";
import {
  ActivityIndicator,
  Alert,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { hitungSemuaSaldoAkun, type SaldoAkun } from "../lib/akun";
import { formatInputRibuan, formatRupiah } from "../lib/format";
import { supabase } from "../lib/supabase";
import { getErrMsg, getPenggunaId, makeUuid, todayIso } from "../lib/utils";
import { konfirmasiSimpan } from "../lib/konfirmasi";
import { TtdMultiModal, renderBlokTtdHtml } from "../components/TtdMultiModal";

interface TalanganRow {
  id: string;
  pemberi: string;
  tanggal: string;
  jumlah: number;
  tujuan: string;
  persetujuan_ref: string;
  status: "belum_lunas" | "lunas";
}

export default function KhususScreen({ onBack, siklusId: siklusIdProp }: { onBack: () => void; siklusId?: string | null }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [ttdTalangan, setTtdTalangan] = useState<TalanganRow | null>(null);
  const [investorNames, setInvestorNames] = useState<string[]>([]);
  const [ttdPenghentian, setTtdPenghentian] = useState<null | {
    judul: string;
    ringkasan: string[];
  }>(null);
  const [siklusId, setSiklusId] = useState<string | null>(null);
  const [talanganList, setTalanganList] = useState<TalanganRow[]>([]);

  // Modal Talangan
  const [showTalangan, setShowTalangan] = useState(false);
  const [pemberi, setPemberi] = useState("Pengelola");
  const [jumlahStr, setJumlahStr] = useState("");
  const [tujuan, setTujuan] = useState("");
  const [persetujuanRef, setPersetujuanRef] = useState("");
  const [talanganMetode, setTalanganMetode] = useState<"tunai" | "transfer">("tunai");
  const [talanganAkunId, setTalanganAkunId] = useState<string | null>(null);
  const [akunList, setAkunList] = useState<SaldoAkun[]>([]);

  // Modal Penghentian Panen
  const [showHenti, setShowHenti] = useState(false);
  const [keputusan, setKeputusan] = useState<"lanjut" | "hentikan">("lanjut");
  const [alasanHenti, setAlasanHenti] = useState("");

  // Modal Gagal Total / Pembatalan
  const [showGagal, setShowGagal] = useState(false);
  const [jenisStatus, setJenisStatus] = useState<"gagal_total" | "dibatalkan">("gagal_total");
  const [alasanGagal, setAlasanGagal] = useState("");

  const muatData = useCallback(async () => {
    setLoading(true);
    try {
      let aktifId = siklusIdProp ?? null;
      if (!aktifId) {
        const { data: siklusList, error: errS } = await supabase
          .from("siklus")
          .select("id")
          .is("ditutup_at", null)
          .order("created_at", { ascending: false })
          .limit(1);
        if (errS) throw errS;
        aktifId = siklusList?.[0]?.id ?? null;
      }
      setSiklusId(aktifId);
      try {
        setAkunList(await hitungSemuaSaldoAkun());
      } catch {
        setAkunList([]);
      }
      if (!aktifId) return;

      const [{ data: talData, error: errT }, { data: invData }] = await Promise.all([
        supabase
          .from("talangan")
          .select("id, pemberi, tanggal, jumlah, tujuan, persetujuan_ref, status")
          .eq("siklus_id", aktifId)
          .order("tanggal", { ascending: false }),
        supabase
          .from("investor")
          .select("nama")
          .eq("siklus_id", aktifId)
          .is("deleted_at", null)
          .order("nama", { ascending: true }),
      ]);
      if (errT) throw errT;
      setTalanganList(talData ?? []);
      setInvestorNames((invData ?? []).map((i: { nama: string }) => i.nama));
    } catch (e) {
      Alert.alert("Gagal memuat", getErrMsg(e, "Gagal memuat data."));
    } finally {
      setLoading(false);
    }
  }, [siklusIdProp]);

  useEffect(() => {
    muatData();
  }, [muatData]);

  async function simpanTalangan() {
    if (!siklusId) return;
    const jumlah = Number(jumlahStr.replace(/\D/g, "") || "0");
    if (!pemberi.trim() || jumlah <= 0 || !tujuan.trim()) {
      Alert.alert("Validasi", "Pemberi, jumlah, dan tujuan wajib diisi.");
      return;
    }
    if (!persetujuanRef.trim()) {
      Alert.alert("Wajib", "Persetujuan tertulis investor (ID pesan Telegram) wajib diisi.");
      return;
    }
    const akunId = talanganAkunId ?? akunList.find((a) => a.jenis === (talanganMetode === "transfer" ? "bank" : "kas"))?.id ?? akunList[0]?.id ?? null;

    konfirmasiSimpan(
      "Catat Talangan Baru",
      `Pemberi: ${pemberi.trim()}\nJumlah: ${formatRupiah(jumlah)}\nTujuan: ${tujuan.trim()}\nPersetujuan: ${persetujuanRef.trim()}`,
      async () => {
        setSaving(true);
        try {
      const { error } = await supabase.from("talangan").insert({
        id: makeUuid(),
        siklus_id: siklusId,
        pemberi: pemberi.trim(),
        tanggal: todayIso(),
        jumlah,
        tujuan: tujuan.trim(),
        persetujuan_ref: persetujuanRef.trim(),
        status: "belum_lunas",
        metode: talanganMetode,
        akun_id: akunId,
      });
      if (error) throw error;
      setJumlahStr("");
      setTujuan("");
      setPersetujuanRef("");
      setShowTalangan(false);
      await muatData();
        } catch (e) {
          Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan talangan."));
        } finally {
          setSaving(false);
        }
      },
    );
  }

  async function simpanPenghentian() {
    if (!siklusId) return;
    if (!alasanHenti.trim()) {
      Alert.alert("Validasi", "Alasan keputusan wajib diisi.");
      return;
    }
    konfirmasiSimpan(
      "Catat Keputusan Penghentian",
      `Keputusan: ${keputusan}\nAlasan: ${alasanHenti.trim()}`,
      async () => {
        setSaving(true);
        try {
      const penggunaId = await getPenggunaId();
      const { error } = await supabase.from("penghentian").insert({
        id: makeUuid(),
        siklus_id: siklusId,
        tanggal: todayIso(),
        keputusan,
        alasan: alasanHenti.trim(),
        dibuat_oleh: penggunaId,
      });
      if (error) throw error;
      setAlasanHenti("");
      setShowHenti(false);
      Alert.alert("Tercatat", "Keputusan penghentian panen telah dicatat.");
        } catch (e) {
          Alert.alert("Gagal", getErrMsg(e, "Gagal mencatat keputusan."));
        } finally {
          setSaving(false);
        }
      },
    );
  }

  async function simpanGagalTotal() {
    if (!siklusId) return;
    if (!alasanGagal.trim()) {
      Alert.alert("Validasi", "Alasan wajib diisi.");
      return;
    }
    Alert.alert(
      "Konfirmasi Gagal Total",
      `Ubah status siklus menjadi ${jenisStatus === "gagal_total" ? "Gagal Total" : "Dibatalkan"}?\n\nAlasan: ${alasanGagal.trim()}`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Ya, Simpan",
          style: "destructive",
          onPress: async () => {
            setSaving(true);
            try {
              const { error: errC } = await supabase.from("gagal_total_catatan").insert({
                id: makeUuid(),
                siklus_id: siklusId,
                tanggal: todayIso(),
                alasan: alasanGagal.trim(),
                sisa_kas: 0,
                sisa_stok_nilai: 0,
              });
              if (errC) throw errC;

              const { error: errS } = await supabase
                .from("siklus")
                .update({ status: jenisStatus })
                .eq("id", siklusId);
              if (errS) throw errS;

              setAlasanGagal("");
              setShowGagal(false);
              Alert.alert("Berhasil", "Status siklus telah diperbarui.");
              onBack();
            } catch (e) {
              Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan status."));
            } finally {
              setSaving(false);
            }
          },
        },
      ],
    );
  }

  return (
    <View style={styles.stack}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Talangan & Kondisi Khusus</Text>

      {siklusId && (
        <View style={styles.card}>
          <Text style={styles.label}>Siklus Aktif</Text>
          <Text style={styles.value}>ID: {siklusId}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={warna.primary} />
        </View>
      ) : !siklusId ? (
        <View style={styles.card}>
          <Text style={styles.value}>Belum ada siklus aktif.</Text>
        </View>
      ) : (
        <>
          <View style={styles.card}>
            <Text style={styles.label}>Alur Dana Talangan (MoU 14)</Text>
            <Text style={styles.muted}>
              💡 <Text style={styles.bold}>Versi Modal Investasi:</Text> Investor menalangi biaya di awal sebelum perjanjian terbentuk, lalu masuk ke modal investasinya.
            </Text>
            <Text style={styles.muted}>
              💡 <Text style={styles.bold}>Versi Pinjaman:</Text> Dibayar/dikembalikan dari hasil panen awal.
            </Text>
          </View>

          <TouchableOpacity style={styles.primaryBtn} onPress={() => setShowTalangan(true)}>
            <Text style={styles.primaryBtnText}>+ Catat Talangan (MoU 14)</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => setShowHenti(true)}>
            <Text style={styles.secondaryBtnText}>Keputusan Penghentian Panen (MoU 8)</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.secondaryBtn, { borderColor: warna.merah }]}
            onPress={() => setShowGagal(true)}
          >
            <Text style={[styles.secondaryBtnText, { color: warna.merah }]}>
              Tandai Gagal Total / Pembatalan
            </Text>
          </TouchableOpacity>

          <View style={styles.card}>
            <Text style={styles.label}>Alur Penghentian Panen / Gagal Total</Text>
            <Text style={styles.muted}>
              ⚠️ Keputusan ini mencatat keputusan resmi penghentian pupuk & semprot (MoU 8).
            </Text>
            <Text style={styles.muted}>
              ⚠️ Status "Gagal Total" atau "Dibatalkan" akan mengubah status siklus dan memblokir input panen baru.
            </Text>
            <Text style={styles.muted}>
              ⚠️ Catatan ini akan otomatis termasuk dalam PDF penutupan siklus.
            </Text>
          </View>

          <Text style={styles.sectionTitle}>Daftar Talangan ({talanganList.length})</Text>
          {talanganList.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.muted}>Belum ada talangan tercatat.</Text>
            </View>
          ) : (
            talanganList.map((t) => (
              <View key={t.id} style={styles.card}>
                <Text style={styles.value}>
                  {t.pemberi} · {formatRupiah(Number(t.jumlah))}
                </Text>
                <Text style={styles.muted}>
                  {t.tanggal} · {t.tujuan} · {t.status === "lunas" ? "Lunas" : "Belum lunas"}
                </Text>
                <Text style={styles.muted}>Persetujuan: {t.persetujuan_ref}</Text>
                <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                  <TouchableOpacity
                    style={[styles.secondaryBtn, { flex: 1, minHeight: 38 }]}
                    onPress={() => setTtdTalangan(t)}
                  >
                    <Text style={styles.secondaryBtnText}>TTD & Cetak Berita Acara</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </>
      )}

      {/* Modal Talangan */}
      <Modal visible={showTalangan} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Catat Talangan</Text>
            <Text style={styles.label}>Pemberi talangan</Text>
            <TextInput style={styles.input} value={pemberi} onChangeText={setPemberi} />
            <Text style={styles.label}>Jumlah (Rp)</Text>
            <TextInput
              style={styles.input}
              value={jumlahStr}
              onChangeText={(t) => setJumlahStr(formatInputRibuan(t))}
              keyboardType="numeric"
            />
            <Text style={styles.label}>Tujuan</Text>
            <TextInput
              style={styles.input}
              value={tujuan}
              onChangeText={setTujuan}
              placeholder="Contoh: Beli pupuk susulan"
            />
            <Text style={styles.label}>Bukti persetujuan investor (wajib)</Text>
            <TextInput
              style={styles.input}
              value={persetujuanRef}
              onChangeText={setPersetujuanRef}
              placeholder="ID pesan Telegram persetujuan"
            />
            {akunList.length > 0 ? (
              <>
                <Text style={styles.label}>Diterima via</Text>
                <View style={styles.chipRow}>
                  {(["tunai", "transfer"] as const).map((m) => (
                    <TouchableOpacity
                      key={m}
                      style={[styles.chip, talanganMetode === m && styles.chipActive]}
                      onPress={() => {
                        setTalanganMetode(m);
                        setTalanganAkunId(
                          akunList.find((a) => a.jenis === (m === "transfer" ? "bank" : "kas"))?.id ??
                            akunList[0]?.id ??
                            null
                        );
                      }}
                    >
                      <Text style={[styles.chipText, talanganMetode === m && styles.chipTextActive]}>
                        {m === "transfer" ? "Transfer" : "Tunai"}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={styles.chipRow}>
                  {akunList.map((a) => (
                    <TouchableOpacity
                      key={a.id}
                      style={[styles.chip, talanganAkunId === a.id && styles.chipActive]}
                      onPress={() => setTalanganAkunId(a.id)}
                    >
                      <Text style={[styles.chipText, talanganAkunId === a.id && styles.chipTextActive]}>
                        {a.nama}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            ) : null}
            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowTalangan(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={simpanTalangan}
                disabled={saving}
              >
                <Text style={styles.primaryBtnText}>{saving ? "Menyimpan..." : "Simpan"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Penghentian Panen */}
      <Modal visible={showHenti} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Penghentian Panen (MoU 8)</Text>
            <View style={styles.chipRow}>
              {(["lanjut", "hentikan"] as const).map((k) => (
                <TouchableOpacity
                  key={k}
                  style={[styles.chip, keputusan === k && styles.chipActive]}
                  onPress={() => setKeputusan(k)}
                >
                  <Text style={[styles.chipText, keputusan === k && styles.chipTextActive]}>
                    {k === "lanjut" ? "Lanjut panen" : "Hentikan pupuk & semprot"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Alasan keputusan</Text>
            <TextInput
              style={styles.input}
              value={alasanHenti}
              onChangeText={setAlasanHenti}
              placeholder="Catatan hasil 2 petikan terakhir"
            />
            <TouchableOpacity
              style={[styles.secondaryBtn, { marginTop: 8, minHeight: 40 }]}
              onPress={() =>
                setTtdPenghentian({
                  judul: "BERITA ACARA PENGHENTIAN PANEN / PUPUK SUSULAN (MoU 8)",
                  ringkasan: [
                    `Keputusan: ${keputusan === "hentikan" ? "Hentikan" : "Lanjutkan"}`,
                    `Alasan: ${alasanHenti || "-"}`,
                    "Catatan: Sisa dana pemeliharaan/cadangan dialihkan semi-otomatis ke kas sesuai kesepakatan.",
                  ],
                })
              }
            >
              <Text style={styles.secondaryBtnText}>TTD & Cetak Berita Acara (Semua Investor)</Text>
            </TouchableOpacity>
            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowHenti(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={simpanPenghentian}
                disabled={saving}
              >
                <Text style={styles.primaryBtnText}>Simpan</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Gagal Total / Pembatalan */}
      <Modal visible={showGagal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Gagal Total / Pembatalan</Text>
            <View style={styles.chipRow}>
              {(["gagal_total", "dibatalkan"] as const).map((j) => (
                <TouchableOpacity
                  key={j}
                  style={[styles.chip, jenisStatus === j && styles.chipActive]}
                  onPress={() => setJenisStatus(j)}
                >
                  <Text style={[styles.chipText, jenisStatus === j && styles.chipTextActive]}>
                    {j === "gagal_total" ? "Gagal Total (MoU 7)" : "Dibatalkan (MoU 15)"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Alasan</Text>
            <TextInput
              style={styles.input}
              value={alasanGagal}
              onChangeText={setAlasanGagal}
              placeholder="Alasan resmi"
            />
            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowGagal(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn, { backgroundColor: warna.merah }]}
                onPress={simpanGagalTotal}
                disabled={saving}
              >
                <Text style={styles.primaryBtnText}>Simpan</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <TtdMultiModal
        visible={ttdTalangan !== null}
        judul="Pratinjau & TTD Berita Acara Talangan"
        ringkasan={
          ttdTalangan
            ? [
                `Tanggal: ${ttdTalangan.tanggal}`,
                `Pemberi: ${ttdTalangan.pemberi}`,
                `Jumlah: ${formatRupiah(Number(ttdTalangan.jumlah))}`,
                `Tujuan: ${ttdTalangan.tujuan}`,
                `Status: ${ttdTalangan.status === "lunas" ? "Lunas" : "Belum lunas"}`,
                `Referensi/Bukti: ${ttdTalangan.persetujuan_ref}`,
              ]
            : []
        }
        pihakList={[
          { peran: "Pengelola", nama: "Pengelola" },
          { peran: "Pemberi Talangan / Investor", nama: ttdTalangan?.pemberi ?? "Pemberi" },
        ]}
        onClose={() => setTtdTalangan(null)}
        onCetak={(hasilTtd) => {
          if (ttdTalangan && typeof window !== "undefined") {
            const win = window.open("", "_blank");
            if (win) {
              win.document.write(
                `<html><head><title>Berita Acara Talangan</title><style>body{font-family:sans-serif;padding:24px;line-height:1.6}h2{color:${warna.hijauTua}}</style></head><body>` +
                  `<h2>BERITA ACARA DANA TALANGAN</h2>` +
                  `<p><b>Tanggal:</b> ${ttdTalangan.tanggal}</p>` +
                  `<p><b>Pemberi Talangan:</b> ${ttdTalangan.pemberi}</p>` +
                  `<p><b>Jumlah:</b> ${formatRupiah(Number(ttdTalangan.jumlah))}</p>` +
                  `<p><b>Tujuan:</b> ${ttdTalangan.tujuan}</p>` +
                  `<p><b>Status:</b> ${ttdTalangan.status === "lunas" ? "Lunas" : "Belum Lunas"}</p>` +
                  `<p><b>Referensi Persetujuan / Bukti:</b> ${ttdTalangan.persetujuan_ref}</p>` +
                  renderBlokTtdHtml(hasilTtd) +
                  `<script>window.print();</script></body></html>`,
              );
              win.document.close();
            }
          }
          setTtdTalangan(null);
        }}
      />
      <TtdMultiModal
        visible={ttdPenghentian !== null}
        judul={ttdPenghentian?.judul ?? "Berita Acara"}
        ringkasan={ttdPenghentian?.ringkasan ?? []}
        pihakList={[
          { peran: "Pengelola", nama: "Pengelola" },
          ...(investorNames.length > 0
            ? investorNames.map((nama) => ({ peran: "Investor", nama }))
            : [{ peran: "Investor / Saksi", nama: "Perwakilan Investor" }]),
        ]}
        onClose={() => setTtdPenghentian(null)}
        onCetak={(hasilTtd) => {
          if (ttdPenghentian && typeof window !== "undefined") {
            const win = window.open("", "_blank");
            if (win) {
              win.document.write(
                `<html><head><title>${ttdPenghentian.judul}</title><style>body{font-family:sans-serif;padding:24px;line-height:1.6}h2{color:${warna.hijauTua}}</style></head><body>` +
                  `<h2>${ttdPenghentian.judul}</h2>` +
                  ttdPenghentian.ringkasan.map((r) => `<p>${r}</p>`).join("") +
                  renderBlokTtdHtml(hasilTtd) +
                  `<script>window.print();</script></body></html>`,
              );
              win.document.close();
            }
          }
          setTtdPenghentian(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  center: { padding: 32, alignItems: "center" },
  backBtn: {
    alignSelf: "flex-start",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: warna.hijauPucat,
  },
  backBtnText: { fontSize: 15, fontWeight: "600", color: warna.hijauTua },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: warna.garis,
  },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: warna.hijauTua },
  label: { fontSize: 14, color: warna.teksPudar, marginBottom: 4, marginTop: 6 },
  value: { fontSize: 18, fontWeight: "600", color: warna.teks },
  muted: { fontSize: 14, color: warna.teksPudar2, marginTop: 4 },
  bold: { fontWeight: "700", color: warna.teks },
  rowBtns: { flexDirection: "row", gap: 10, marginTop: 12 },
  flexBtn: { flex: 1 },
  primaryBtn: {
    minHeight: 48,
    backgroundColor: warna.hijauTua,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  primaryBtnText: { color: warna.putih, fontSize: 16, fontWeight: "700" },
  secondaryBtn: {
    minHeight: 48,
    backgroundColor: warna.putih,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: warna.hijau,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  secondaryBtnText: { color: warna.hijau, fontSize: 16, fontWeight: "700" },
  cancelBtn: {
    minHeight: 48,
    backgroundColor: warna.abuMuda,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  cancelBtnText: { color: warna.teksLembut, fontSize: 16, fontWeight: "600" },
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
    gap: 4,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    backgroundColor: warna.abu_FAFAFA,
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: 4 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    backgroundColor: warna.putih,
  },
  chipActive: { backgroundColor: warna.hijau, borderColor: warna.hijau },
  chipText: { fontSize: 14, color: warna.teksLembut },
  chipTextActive: { color: warna.putih, fontWeight: "700" },
});
