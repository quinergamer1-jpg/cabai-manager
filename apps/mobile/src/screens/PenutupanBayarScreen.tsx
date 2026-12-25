import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { formatInputRibuan, formatRupiah } from "../lib/format";
import { supabase } from "../lib/supabase";
import { getErrMsg, getPenggunaId, makeUuid, todayIso } from "../lib/utils";

interface AkunDana {
  id: string;
  nama: string;
  jenis: string;
  saldo_awal: number;
}

interface PorsiRow {
  id: string;
  investor_nama: string;
  setoran: number;
  porsi_bps: number;
  hak_modal: number;
  hak_laba: number;
  modal_kembali: number;
  bagian_laba: number;
  modal_terbayar: number;
  laba_terbayar: number;
}

interface PenutupanRow {
  id: string;
  siklus_id: string;
  ditutup_at: string;
  laba_bersih: number;
  hak_investor_total: number;
  hak_pengelola_total: number;
}

export default function PenutupanBayarScreen({
  onBack,
  siklusId,
}: {
  onBack: () => void;
  siklusId?: string | null;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [penutupan, setPenutupan] = useState<PenutupanRow | null>(null);
  const [porsi, setPorsi] = useState<PorsiRow[]>([]);
  const [akunList, setAkunList] = useState<AkunDana[]>([]);
  const [terbuka, setTerbuka] = useState<string | null>(null);
  const [bayar, setBayar] = useState<Record<string, { modal: string; laba: string }>>({});
  const [metode, setMetode] = useState<Record<string, "tunai" | "transfer">>({});
  const [akunId, setAkunId] = useState<Record<string, string>>({});

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      let q = supabase
        .from("penutupan")
        .select("id, siklus_id, ditutup_at, laba_bersih, hak_investor_total, hak_pengelola_total")
        .order("ditutup_at", { ascending: false })
        .limit(1);
      if (siklusId) q = q.eq("siklus_id", siklusId);
      const { data: pen } = await q.maybeSingle();
      setPenutupan(pen ?? null);

      if (pen) {
        const { data: rows } = await supabase
          .from("penutupan_porsi")
          .select(
            "id, investor_nama, setoran, porsi_bps, hak_modal, hak_laba, modal_kembali, bagian_laba, modal_terbayar, laba_terbayar",
          )
          .eq("penutupan_id", pen.id)
          .order("investor_nama");
        setPorsi((rows as PorsiRow[]) ?? []);
      } else {
        setPorsi([]);
      }

      const { data: akun } = await supabase
        .from("akun_dana")
        .select("id, nama, jenis, saldo_awal")
        .is("deleted_at", null);
      setAkunList((akun as AkunDana[]) ?? []);
    } catch (e) {
      Alert.alert("Gagal memuat", getErrMsg(e, "Gagal memuat data penutupan."));
    } finally {
      setLoading(false);
    }
  }, [siklusId]);

  useEffect(() => {
    muat();
  }, [muat]);

  function sisaModal(p: PorsiRow): number {
    return Math.max(0, p.hak_modal - p.modal_kembali - p.modal_terbayar);
  }
  function sisaLaba(p: PorsiRow): number {
    return Math.max(0, p.hak_laba - p.bagian_laba - p.laba_terbayar);
  }
  function sisaTotal(p: PorsiRow): number {
    return sisaModal(p) + sisaLaba(p);
  }

  function akunUntuk(met: "tunai" | "transfer"): AkunDana[] {
    return akunList.filter((a) =>
      met === "tunai" ? a.jenis === "kas" : a.jenis === "bank" || a.jenis === "ewallet",
    );
  }

  async function bayarInvestor(p: PorsiRow) {
    if (!penutupan) return;
    const b = bayar[p.id] ?? { modal: "", laba: "" };
    const jmlModal = Number((b.modal || "0").replace(/\D/g, "")) || 0;
    const jmlLaba = Number((b.laba || "0").replace(/\D/g, "")) || 0;
    const sModal = sisaModal(p);
    const sLaba = sisaLaba(p);

    if (jmlModal < 0 || jmlLaba < 0 || jmlModal + jmlLaba <= 0) {
      Alert.alert("Validasi", "Isi minimal satu nominal pembayaran.");
      return;
    }
    if (jmlModal > sModal || jmlLaba > sLaba) {
      Alert.alert(
        "Validasi",
        `Nominal melebihi sisa kewajiban.\nSisa modal: ${formatRupiah(sModal)} · Sisa laba: ${formatRupiah(sLaba)}`,
      );
      return;
    }
    const met = metode[p.id] ?? "tunai";
    const akun = akunId[p.id];
    if (!akun) {
      Alert.alert("Validasi", "Pilih akun sumber dana terlebih dahulu.");
      return;
    }

    Alert.alert(
      "Konfirmasi Pembayaran",
      `${p.investor_nama}\n` +
        (jmlModal > 0 ? `• Modal: ${formatRupiah(jmlModal)}\n` : "") +
        (jmlLaba > 0 ? `• Bagian laba: ${formatRupiah(jmlLaba)}\n` : "") +
        `Total: ${formatRupiah(jmlModal + jmlLaba)}\n` +
        `Dari: ${akunList.find((a) => a.id === akun)?.nama ?? "-"} (${met === "tunai" ? "Tunai" : "Transfer"})`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Ya, Bayar",
          onPress: async () => {
            setSaving(true);
            try {
              const penggunaId = await getPenggunaId();
              const tgl = todayIso();
              if (jmlModal > 0) {
                const { error } = await supabase.from("kas_keluar").insert({
                  id: makeUuid(),
                  siklus_id: penutupan.siklus_id,
                  tanggal: tgl,
                  tujuan: "penutupan_modal",
                  referensi_id: p.id,
                  jumlah: jmlModal,
                  metode: met,
                  akun_id: akun,
                  keterangan: `Penutupan siklus — pengembalian modal ${p.investor_nama}`,
                  created_by: penggunaId,
                });
                if (error) throw error;
              }
              if (jmlLaba > 0) {
                const { error } = await supabase.from("kas_keluar").insert({
                  id: makeUuid(),
                  siklus_id: penutupan.siklus_id,
                  tanggal: tgl,
                  tujuan: "penutupan_laba",
                  referensi_id: p.id,
                  jumlah: jmlLaba,
                  metode: met,
                  akun_id: akun,
                  keterangan: `Penutupan siklus — bagian laba ${p.investor_nama}`,
                  created_by: penggunaId,
                });
                if (error) throw error;
              }
              const { error: errUp } = await supabase
                .from("penutupan_porsi")
                .update({
                  modal_terbayar: p.modal_terbayar + jmlModal,
                  laba_terbayar: p.laba_terbayar + jmlLaba,
                })
                .eq("id", p.id);
              if (errUp) throw errUp;
              Alert.alert("Berhasil", `Pembayaran ${p.investor_nama} tercatat.`);
              setBayar((prev) => ({ ...prev, [p.id]: { modal: "", laba: "" } }));
              await muat();
            } catch (e) {
              Alert.alert("Gagal", getErrMsg(e, "Gagal mencatat pembayaran."));
            } finally {
              setSaving(false);
            }
          },
        },
      ],
    );
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1B5E20" />
        <Text style={styles.muted}>Memuat data penutupan...</Text>
      </View>
    );
  }

  if (!penutupan) {
    return (
      <View style={styles.stack}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
        </TouchableOpacity>
        <View style={styles.card}>
          <Text style={styles.value}>Belum ada siklus yang ditutup.</Text>
          <Text style={styles.muted}>
            Kewajiban pembayaran investor muncul setelah siklus dikunci di menu "Tutup siklus".
          </Text>
        </View>
      </View>
    );
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Pembayaran Penutupan Siklus</Text>
      <View style={styles.card}>
        <Text style={styles.muted}>Ditutup: {penutupan.ditutup_at.slice(0, 10)}</Text>
        <Text style={styles.muted}>Laba bersih: {formatRupiah(Number(penutupan.laba_bersih))}</Text>
        <Text style={styles.muted}>
          Hak investor (40%): {formatRupiah(Number(penutupan.hak_investor_total))} · Pengelola
          (60%): {formatRupiah(Number(penutupan.hak_pengelola_total))}
        </Text>
        <Text style={[styles.muted, { fontSize: 12 }]}>
          Sisa kewajiban = hak akhir − yang sudah diterima sebelum tutup − yang sudah dibayar.
        </Text>
      </View>

      {porsi.map((p) => {
        const sM = sisaModal(p);
        const sL = sisaLaba(p);
        const sT = sisaTotal(p);
        const isOpen = terbuka === p.id;
        const met = metode[p.id] ?? "tunai";
        const akunTerpilih = akunId[p.id];
        const b = bayar[p.id] ?? { modal: "", laba: "" };
        return (
          <View key={p.id} style={styles.card}>
            <TouchableOpacity
              onPress={() => setTerbuka(isOpen ? null : p.id)}
              style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.value}>{p.investor_nama}</Text>
                <Text style={styles.muted}>
                  Setoran {formatRupiah(p.setoran)} · Porsi {p.porsi_bps / 100}%
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text
                  style={[
                    styles.muted,
                    { fontWeight: "700", color: sT > 0 ? "#C62828" : "#1B5E20" },
                  ]}
                >
                  {sT > 0 ? `Sisa ${formatRupiah(sT)}` : "LUNAS"}
                </Text>
                <Text style={styles.muted}>{isOpen ? "Tutup ▲" : "Bayar ▼"}</Text>
              </View>
            </TouchableOpacity>

            {isOpen ? (
              <View style={{ marginTop: 10, gap: 8 }}>
                <Text style={styles.muted}>
                  Hak modal: {formatRupiah(p.hak_modal)} (sudah terima{" "}
                  {formatRupiah(p.modal_kembali + p.modal_terbayar)}) → sisa{" "}
                  <Text style={{ fontWeight: "700" }}>{formatRupiah(sM)}</Text>
                </Text>
                <Text style={styles.muted}>
                  Hak laba: {formatRupiah(p.hak_laba)} (sudah terima{" "}
                  {formatRupiah(p.bagian_laba + p.laba_terbayar)}) → sisa{" "}
                  <Text style={{ fontWeight: "700" }}>{formatRupiah(sL)}</Text>
                </Text>

                {sM > 0 ? (
                  <>
                    <Text style={styles.label}>Bayar modal (Rp, maks {formatRupiah(sM)})</Text>
                    <TextInput
                      style={styles.input}
                      value={b.modal}
                      onChangeText={(t) =>
                        setBayar((prev) => ({
                          ...prev,
                          [p.id]: { ...b, modal: formatInputRibuan(t) },
                        }))
                      }
                      placeholder={formatRupiah(sM)}
                      keyboardType="numeric"
                    />
                  </>
                ) : null}
                {sL > 0 ? (
                  <>
                    <Text style={styles.label}>Bayar bagian laba (Rp, maks {formatRupiah(sL)})</Text>
                    <TextInput
                      style={styles.input}
                      value={b.laba}
                      onChangeText={(t) =>
                        setBayar((prev) => ({
                          ...prev,
                          [p.id]: { ...b, laba: formatInputRibuan(t) },
                        }))
                      }
                      placeholder={formatRupiah(sL)}
                      keyboardType="numeric"
                    />
                  </>
                ) : null}

                <View style={{ flexDirection: "row", gap: 8 }}>
                  {(["tunai", "transfer"] as const).map((m) => (
                    <TouchableOpacity
                      key={m}
                      style={[styles.chip, met === m && styles.chipActive]}
                      onPress={() => {
                        setMetode((prev) => ({ ...prev, [p.id]: m }));
                        setAkunId((prev) => ({ ...prev, [p.id]: "" }));
                      }}
                    >
                      <Text style={[styles.chipText, met === m && styles.chipTextActive]}>
                        {m === "tunai" ? "Tunai" : "Transfer"}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {akunUntuk(met).map((a) => (
                  <TouchableOpacity
                    key={a.id}
                    style={[styles.chip, akunTerpilih === a.id && styles.chipActive]}
                    onPress={() => setAkunId((prev) => ({ ...prev, [p.id]: a.id }))}
                  >
                    <Text style={[styles.chipText, akunTerpilih === a.id && styles.chipTextActive]}>
                      {a.nama}
                    </Text>
                  </TouchableOpacity>
                ))}
                {akunUntuk(met).length === 0 ? (
                  <Text style={[styles.muted, { color: "#C62828" }]}>
                    Belum ada akun {met === "tunai" ? "kas" : "bank/e-wallet"} aktif.
                  </Text>
                ) : null}

                <TouchableOpacity
                  style={[styles.primaryBtn, saving && { opacity: 0.6 }]}
                  onPress={() => bayarInvestor(p)}
                  disabled={saving}
                >
                  <Text style={styles.primaryBtnText}>Catat Pembayaran</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F5F7F5" },
  content: { padding: 16, gap: 12 },
  stack: { gap: 12 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, gap: 8 },
  backBtn: {
    alignSelf: "flex-start",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: "#E8F5E9",
  },
  backBtnText: { fontSize: 15, fontWeight: "600", color: "#1B5E20" },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: "#1B5E20" },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E0E0E0",
    gap: 6,
  },
  value: { fontSize: 16, fontWeight: "700", color: "#212121" },
  muted: { fontSize: 13, color: "#616161" },
  label: { fontSize: 13, fontWeight: "600", color: "#616161" },
  input: {
    borderWidth: 1,
    borderColor: "#BDBDBD",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    backgroundColor: "#FFFFFF",
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#BDBDBD",
    backgroundColor: "#FFFFFF",
  },
  chipActive: { backgroundColor: "#2E7D32", borderColor: "#2E7D32" },
  chipText: { fontSize: 13, color: "#424242" },
  chipTextActive: { color: "#FFFFFF", fontWeight: "700" },
  primaryBtn: {
    minHeight: 44,
    backgroundColor: "#2E7D32",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    marginTop: 4,
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
});
