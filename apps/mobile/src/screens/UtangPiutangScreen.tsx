import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { formatRupiah } from "../lib/format";
import { supabase } from "../lib/supabase";
import { getErrMsg, todayIso } from "../lib/utils";
import { TtdCanvas } from "../components/TtdCanvas";

interface PiutangItem {
  id: string;
  pembeli: string;
  jumlah: number;
  status: "belum" | "lunas";
  tanggal_bayar: string | null;
}

interface UpahItem {
  id: string;
  pekerja_id: string;
  pekerjaNama: string;
  siklusId: string | null;
  siklusNama: string | null;
  tanggal: string;
  kegiatan: string | null;
  jumlah_hari: number;
  upah: number;
  status_bayar: "belum" | "lunas";
  ttd_pekerja: string | null;
}

interface TalanganItem {
  id: string;
  pemberi: string;
  siklusId: string | null;
  siklusNama: string | null;
  tanggal: string;
  jumlah: number;
  tujuan: string;
  status: "belum_lunas" | "lunas";
  tanggal_lunas: string | null;
}

export default function UtangPiutangScreen({ onBack, siklusId }: { onBack: () => void; siklusId?: string | null }) {
  const [loading, setLoading] = useState(true);
  const [piutang, setPiutang] = useState<PiutangItem[]>([]);
  const [upah, setUpah] = useState<UpahItem[]>([]);
  const [talangan, setTalangan] = useState<TalanganItem[]>([]);
  const [ttdTarget, setTtdTarget] = useState<UpahItem | null>(null);
  const [ttdBulkItems, setTtdBulkItems] = useState<UpahItem[] | null>(null);
  const [ttdInput, setTtdInput] = useState("");
  const [ttdCanvasData, setTtdCanvasData] = useState<string | null>(null);
  const [metodeBayar, setMetodeBayar] = useState<"tunai" | "transfer">("tunai");
  const [sumberDana, setSumberDana] = useState<"kas" | "aset" | "cadangan">("kas");
  const [cariPekerja, setCariPekerja] = useState("");

  // Helper untuk filter 7 hari terakhir
  function filter7HariTerakhir(items: UpahItem[]): UpahItem[] {
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 86400000);
    const weekAgoStr = weekAgo.toISOString().slice(0, 10);
    return items.filter((u) => u.tanggal >= weekAgoStr);
  }

  const muatData = useCallback(async () => {
    setLoading(true);
    try {
      // Ambil semua pekerja dari semua siklus
      const { data: pekData } = await supabase
        .from("pekerja")
        .select("id, nama, siklus_id")
        .is("deleted_at", null);
      const pekIds = (pekData ?? []).map((p) => p.id);

      // Ambil semua siklus untuk nama
      const { data: siklusData } = await supabase
        .from("siklus")
        .select("id, nama")
        .is("ditutup_at", null);
      const siklusMap = new Map((siklusData ?? []).map((s) => [s.id, s.nama ?? "Siklus"]));
      const pekMap = new Map((pekData ?? []).map((p) => [p.id, { nama: p.nama ?? "Pekerja", siklusId: p.siklus_id }]));

      const [{ data: piuData }, { data: absData }, { data: talData }] =
        await Promise.all([
          supabase
            .from("penjualan_piutang")
            .select("id, pembeli, jumlah, status, tanggal_bayar")
            .order("status", { ascending: true })
            .order("created_at", { ascending: false })
            .limit(50),
          pekIds.length > 0
            ? supabase
                .from("absensi")
                .select("id, pekerja_id, tanggal, kegiatan, jumlah_hari, upah, status_bayar, ttd_pekerja")
                .in("pekerja_id", pekIds)
                .order("status_bayar", { ascending: true })
                .order("tanggal", { ascending: false })
                .limit(50)
            : Promise.resolve({ data: [] }),
          supabase
            .from("talangan")
            .select("id, pemberi, siklus_id, tanggal, jumlah, tujuan, status, tanggal_lunas")
            .order("status", { ascending: true })
            .order("tanggal", { ascending: false })
            .limit(50),
        ]);

      setPiutang(piuData ?? []);
      setUpah(
        (absData ?? []).map((a) => {
          const pek = pekMap.get(a.pekerja_id);
          const siklusId = pek?.siklusId ?? null;
          return {
            id: a.id,
            pekerja_id: a.pekerja_id,
            pekerjaNama: pek?.nama ?? "Pekerja",
            siklusId,
            siklusNama: siklusId ? (siklusMap.get(siklusId) ?? null) : null,
            tanggal: a.tanggal,
            kegiatan: a.kegiatan,
            jumlah_hari: Number(a.jumlah_hari),
            upah: Number(a.upah),
            status_bayar: a.status_bayar,
            ttd_pekerja: a.ttd_pekerja ?? null,
          };
        }),
      );
      setTalangan(
        (talData ?? []).map((t) => ({
          id: t.id,
          pemberi: t.pemberi,
          siklusId: t.siklus_id,
          siklusNama: t.siklus_id ? (siklusMap.get(t.siklus_id) ?? null) : null,
          tanggal: t.tanggal,
          jumlah: Number(t.jumlah),
          tujuan: t.tujuan,
          status: t.status,
          tanggal_lunas: t.tanggal_lunas,
        })),
      );
    } catch (e) {
      Alert.alert("Gagal memuat", getErrMsg(e, "Gagal memuat data utang & piutang."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muatData();
  }, [muatData]);

  async function lunasiPiutang(id: string) {
    try {
      const { error } = await supabase
        .from("penjualan_piutang")
        .update({ status: "lunas", tanggal_bayar: todayIso() })
        .eq("id", id);
      if (error) throw error;
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal melunasi piutang."));
    }
  }

  async function lunasiUpahDenganTtd() {
    const targets = ttdBulkItems ?? (ttdTarget ? [ttdTarget] : []);
    if (targets.length === 0) return;
    if (!ttdInput.trim() && !ttdCanvasData) {
      Alert.alert("Wajib", "Isi paraf nama pekerja atau tanda tangan di layar.");
      return;
    }
    try {
      const ids = targets.map((t) => t.id);
      const ttdFinal = ttdCanvasData
        ? `${ttdInput.trim() || targets[0].pekerjaNama} [TTD Digital]`
        : ttdInput.trim();
      const { error } = await supabase
        .from("absensi")
        .update({ status_bayar: "lunas", ttd_pekerja: ttdFinal })
        .in("id", ids);
      if (error) throw error;

      const totalBayar = targets.reduce((acc, t) => acc + t.upah, 0);
      if (totalBayar > 0) {
        const { data: siklusAktif } = await supabase
          .from("siklus")
          .select("id")
          .eq("status", "aktif")
          .limit(1);
        const aktifSiklusId = siklusAktif?.[0]?.id;
        if (aktifSiklusId) {
          const { data: userData } = await supabase.auth.getUser();
          const namaPekerja = targets[0].pekerjaNama;
          const { error: errPeng } = await supabase.from("pengeluaran").insert({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            siklus_id: aktifSiklusId,
            tanggal: new Date().toISOString().slice(0, 10),
            kategori: "tenaga_kerja",
            barang_jasa: `Pelunasan Upah ${namaPekerja} (${targets.length} catatan, ${metodeBayar.toUpperCase()})`,
            total: totalBayar,
            sumber_dana: sumberDana,
            status_anggaran: "dalam_pagu",
            created_by: userData.user?.id ?? null,
          });
          if (errPeng) throw errPeng;
        }
      }

      setTtdTarget(null);
      setTtdBulkItems(null);
      setTtdInput("");
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal melunasi upah."));
    }
  }

  async function lunasiTalangan(id: string) {
    try {
      const { error } = await supabase
        .from("talangan")
        .update({ status: "lunas", tanggal_lunas: todayIso() })
        .eq("id", id);
      if (error) throw error;
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal melunasi talangan."));
    }
  }

  const totalPiutangBelum = piutang
    .filter((p) => p.status === "belum")
    .reduce((a, b) => a + Number(b.jumlah), 0);
  const totalUpahBelum = upah
    .filter((u) => u.status_bayar === "belum")
    .reduce((a, b) => a + Number(b.upah), 0);
  const totalTalanganBelum = talangan
    .filter((t) => t.status === "belum_lunas")
    .reduce((a, b) => a + Number(b.jumlah), 0);

  return (
    <View style={styles.stack}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Rekap Utang & Piutang (Global)</Text>

      <View style={styles.card}>
        <Text style={styles.muted}>Piutang penjualan belum dibayar: {formatRupiah(totalPiutangBelum)}</Text>
        <Text style={styles.muted}>Utang upah pekerja belum dibayar: {formatRupiah(totalUpahBelum)}</Text>
        <Text style={styles.muted}>Utang talangan belum lunas: {formatRupiah(totalTalanganBelum)}</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#1B5E20" />
      ) : (
        <>
          <Text style={styles.sectionTitle}>Piutang Penjualan ({piutang.length})</Text>
          {piutang.length === 0 ? (
            <View style={styles.card}><Text style={styles.muted}>Belum ada piutang.</Text></View>
          ) : (
            piutang.map((p) => (
              <View key={p.id} style={styles.card}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={styles.value}>
                    {p.pembeli}
                  </Text>
                  <View style={[
                    styles.statusBadge,
                    p.status === "lunas" ? styles.statusLunas : styles.statusBelum
                  ]}>
                    <Text style={[
                      styles.statusText,
                      p.status === "lunas" ? styles.statusTextLunas : styles.statusTextBelum
                    ]}>
                      {p.status === "lunas" ? "LUNAS" : "BELUM"}
                    </Text>
                  </View>
                </View>
                <Text style={styles.muted}>
                  💰 {formatRupiah(Number(p.jumlah))}
                </Text>
                <Text style={styles.muted}>
                  {p.status === "lunas" ? `✅ Lunas pada ${p.tanggal_bayar ?? "-"}` : "⏳ Belum dibayar"}
                </Text>
                {p.status === "belum" ? (
                  <TouchableOpacity style={[styles.secondaryBtn, { marginTop: 12 }]} onPress={() => lunasiPiutang(p.id)}>
                    <Text style={styles.secondaryBtnText}>Tandai Lunas</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ))
          )}

          <Text style={styles.sectionTitle}>Utang Upah Pekerja ({upah.length})</Text>
          <TextInput
            style={styles.input}
            value={cariPekerja}
            onChangeText={setCariPekerja}
            placeholder="Cari nama pekerja..."
          />
          {(() => {
            const q = cariPekerja.trim().toLowerCase();
            const perOrangMap = new Map<
              string,
              { nama: string; totalBelum: number; jmlBelum: number; items: UpahItem[] }
            >();
            for (const u of upah) {
              const key = u.pekerjaNama || "Pekerja";
              if (q && !key.toLowerCase().includes(q)) continue;
              const entry = perOrangMap.get(key) ?? {
                nama: key,
                totalBelum: 0,
                jmlBelum: 0,
                items: [],
              };
              if (u.status_bayar === "belum") {
                entry.totalBelum += u.upah;
                entry.jmlBelum += 1;
              }
              entry.items.push(u);
              perOrangMap.set(key, entry);
            }
            const daftarPerOrang = Array.from(perOrangMap.values()).sort(
              (a, b) => b.totalBelum - a.totalBelum || a.nama.localeCompare(b.nama),
            );

            if (daftarPerOrang.length === 0) {
              return (
                <View style={styles.card}>
                  <Text style={styles.muted}>
                    {q ? `Tidak ada pekerja dengan nama "${cariPekerja}".` : "Belum ada data upah."}
                  </Text>
                </View>
              );
            }

            return daftarPerOrang.map((org) => (
              <View key={org.nama} style={styles.card}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={styles.value}>
                    {org.nama}
                  </Text>
                  <View style={[
                    styles.statusBadge,
                    org.totalBelum > 0 ? styles.statusBelum : styles.statusLunas
                  ]}>
                    <Text style={[
                      styles.statusText,
                      org.totalBelum > 0 ? styles.statusTextBelum : styles.statusTextLunas
                    ]}>
                      {org.totalBelum > 0 ? "BELUM" : "LUNAS"}
                    </Text>
                  </View>
                </View>
                {org.items[0]?.siklusNama && (
                  <Text style={[styles.muted, { color: "#1976D2", fontWeight: "600" }]}>
                    🌾 Siklus: {org.items[0].siklusNama}
                  </Text>
                )}
                <Text style={styles.muted}>
                  {org.totalBelum > 0
                    ? `💰 Belum dibayar: ${formatRupiah(org.totalBelum)} (${org.jmlBelum} catatan)`
                    : "✅ Semua catatan sudah lunas"}
                </Text>
                {org.jmlBelum > 1 ? (
                  <>
                    <TouchableOpacity
                      style={[styles.secondaryBtn, { marginTop: 8, backgroundColor: "#E8F5E9" }]}
                      onPress={() => {
                        const belumItems = org.items.filter((x) => x.status_bayar === "belum");
                        setTtdInput(org.nama);
                        setTtdTarget(null);
                        setTtdBulkItems(belumItems);
                      }}
                    >
                      <Text style={styles.secondaryBtnText}>
                        Lunasi Semua ({formatRupiah(org.totalBelum)}) & Konfirmasi TTD
                      </Text>
                    </TouchableOpacity>
                    {(() => {
                      const belum7Hari = filter7HariTerakhir(org.items.filter((x) => x.status_bayar === "belum"));
                      if (belum7Hari.length >= 2) {
                        const total7Hari = belum7Hari.reduce((a, b) => a + b.upah, 0);
                        return (
                          <TouchableOpacity
                            style={[styles.secondaryBtn, { marginTop: 6, backgroundColor: "#FFF3E0", borderColor: "#FF9800" }]}
                            onPress={() => {
                              setTtdInput(org.nama);
                              setTtdTarget(null);
                              setTtdBulkItems(belum7Hari);
                            }}
                          >
                            <Text style={[styles.secondaryBtnText, { color: "#E65100" }]}>
                              Lunasi 7 Hari Terakhir ({formatRupiah(total7Hari)}) & Konfirmasi TTD
                            </Text>
                          </TouchableOpacity>
                        );
                      }
                      return null;
                    })()}
                  </>
                ) : null}
                {org.items.map((u) => (
                  <View
                    key={u.id}
                    style={{
                      marginTop: 12,
                      paddingTop: 12,
                      borderTopWidth: 1,
                      borderTopColor: "#E0E0E0",
                      gap: 6,
                    }}
                  >
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                      <Text style={styles.muted}>
                        📅 {u.tanggal}
                      </Text>
                      <View style={[
                        styles.statusBadgeSmall,
                        u.status_bayar === "lunas" ? styles.statusLunas : styles.statusBelum
                      ]}>
                        <Text style={[
                          styles.statusTextSmall,
                          u.status_bayar === "lunas" ? styles.statusTextLunas : styles.statusTextBelum
                        ]}>
                          {u.status_bayar === "lunas" ? "LUNAS" : "BELUM"}
                        </Text>
                      </View>
                    </View>
                    {u.siklusNama && (
                      <Text style={[styles.muted, { color: "#1976D2", fontSize: 12 }]}>
                        🌾 {u.siklusNama}
                      </Text>
                    )}
                    <Text style={styles.muted}>
                      🛠 {u.kegiatan ?? "-"} · ⏱ {u.jumlah_hari} hari · 💰 {formatRupiah(u.upah)}
                    </Text>
                    {u.ttd_pekerja ? (
                      <Text style={[styles.muted, { color: "#1B5E20", fontStyle: "italic" }]}>
                        ✍️ TTD/Bukti: {u.ttd_pekerja}
                      </Text>
                    ) : null}
                    {u.status_bayar === "belum" ? (
                      <TouchableOpacity
                        style={[styles.secondaryBtn, { marginTop: 8 }]}
                        onPress={() => {
                          setTtdInput(u.pekerjaNama);
                          setTtdTarget(u);
                        }}
                      >
                        <Text style={styles.secondaryBtnText}>Bayar & Konfirmasi TTD</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ))}
              </View>
            ));
          })()}

          <Text style={styles.sectionTitle}>Utang Talangan ({talangan.length})</Text>
          {talangan.length === 0 ? (
            <View style={styles.card}><Text style={styles.muted}>Belum ada data talangan.</Text></View>
          ) : (
            talangan.map((t) => (
              <View key={t.id} style={styles.card}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={styles.value}>
                    {t.pemberi}
                  </Text>
                  <View style={[
                    styles.statusBadge,
                    t.status === "lunas" ? styles.statusLunas : styles.statusBelum
                  ]}>
                    <Text style={[
                      styles.statusText,
                      t.status === "lunas" ? styles.statusTextLunas : styles.statusTextBelum
                    ]}>
                      {t.status === "lunas" ? "LUNAS" : "BELUM"}
                    </Text>
                  </View>
                </View>
                {t.siklusNama && (
                  <Text style={[styles.muted, { color: "#1976D2", fontWeight: "600" }]}>
                    🌾 Siklus: {t.siklusNama}
                  </Text>
                )}
                <Text style={styles.muted}>
                  💰 {formatRupiah(Number(t.jumlah))}
                </Text>
                <Text style={styles.muted}>
                  📅 {t.tanggal} · 🎯 {t.tujuan}
                </Text>
                <Text style={styles.muted}>
                  {t.status === "lunas" ? `✅ Lunas pada ${t.tanggal_lunas ?? "-"}` : "⏳ Belum lunas"}
                </Text>
                {t.status === "belum_lunas" ? (
                  <TouchableOpacity style={[styles.secondaryBtn, { marginTop: 12 }]} onPress={() => lunasiTalangan(t.id)}>
                    <Text style={styles.secondaryBtnText}>Tandai Lunas</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ))
          )}
        </>
      )}
      <Modal visible={ttdTarget !== null || ttdBulkItems !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Konfirmasi Bayar Upah</Text>
            <Text style={styles.muted}>
              {ttdBulkItems
                ? `${ttdBulkItems[0]?.pekerjaNama} (${ttdBulkItems.length} catatan) · ${formatRupiah(
                    ttdBulkItems.reduce((a, b) => a + b.upah, 0),
                  )}`
                : `${ttdTarget?.pekerjaNama} · ${formatRupiah(ttdTarget?.upah ?? 0)}`}
            </Text>
            <Text style={[styles.muted, { marginTop: 8 }]}>Metode Pembayaran:</Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
              {(["tunai", "transfer"] as const).map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[
                    styles.secondaryBtn,
                    { flex: 1 },
                    metodeBayar === m && { backgroundColor: "#1B4332", borderColor: "#1B4332" },
                  ]}
                  onPress={() => setMetodeBayar(m)}
                >
                  <Text
                    style={[
                      styles.secondaryBtnText,
                      metodeBayar === m && { color: "#FFFFFF" },
                    ]}
                  >
                    {m === "tunai" ? "Tunai" : "Transfer"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={[styles.muted, { marginTop: 8 }]}>Sumber Dana (otomatis potong saldo):</Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
              {(["kas", "aset", "cadangan"] as const).map((s) => (
                <TouchableOpacity
                  key={s}
                  style={[
                    styles.secondaryBtn,
                    { flex: 1 },
                    sumberDana === s && { backgroundColor: "#1B4332", borderColor: "#1B4332" },
                  ]}
                  onPress={() => setSumberDana(s)}
                >
                  <Text
                    style={[
                      styles.secondaryBtnText,
                      sumberDana === s && { color: "#FFFFFF" },
                    ]}
                  >
                    {s}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={[styles.muted, { marginTop: 8 }]}>
              Paraf / Nama Pekerja atau ID Pesan Telegram Grup Upah:
            </Text>
            <TextInput
              style={styles.input}
              value={ttdInput}
              onChangeText={setTtdInput}
              placeholder="Contoh: Ahmad / TG-1234"
            />
            <TtdCanvas onChangeSignature={setTtdCanvasData} />
            <TouchableOpacity
              style={[styles.secondaryBtn, { marginTop: 8, borderColor: "#0088CC" }]}
              onPress={() => {
                const pid = ttdBulkItems?.[0]?.pekerja_id ?? ttdTarget?.pekerja_id ?? "";
                const linkTtd = `https://quinergamer1-jpg.github.io/cabai-manager/?ttd_pekerja=${encodeURIComponent(pid)}`;
                const teks = `Silakan buka link ini di HP Anda untuk konfirmasi & TTD penerimaan upah: ${linkTtd}`;
                void Linking.openURL(
                  `https://t.me/share/url?url=${encodeURIComponent(linkTtd)}&text=${encodeURIComponent(teks)}`,
                );
              }}
            >
              <Text style={[styles.secondaryBtnText, { color: "#0088CC" }]}>
                Kirim Link TTD ke HP Pekerja (Telegram)
              </Text>
            </TouchableOpacity>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, borderColor: "#757575" }]}
                onPress={() => {
                  setTtdTarget(null);
                  setTtdBulkItems(null);
                }}
              >
                <Text style={[styles.secondaryBtnText, { color: "#424242" }]}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, backgroundColor: "#2E7D32" }]}
                onPress={lunasiUpahDenganTtd}
              >
                <Text style={[styles.secondaryBtnText, { color: "#FFFFFF" }]}>Simpan Lunas</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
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
    backgroundColor: "#E8F5E9",
  },
  backBtnText: { fontSize: 15, fontWeight: "600", color: "#1B5E20" },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: "#1B5E20", marginTop: 4 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  value: { fontSize: 17, fontWeight: "600", color: "#212121" },
  muted: { fontSize: 14, color: "#616161", marginTop: 4 },
  secondaryBtn: {
    minHeight: 44,
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#2E7D32",
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: { color: "#2E7D32", fontSize: 15, fontWeight: "700" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    padding: 16,
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    gap: 6,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#BDBDBD",
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    backgroundColor: "#FAFAFA",
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 6,
    minWidth: 60,
    alignItems: "center",
  },
  statusBadgeSmall: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    minWidth: 50,
    alignItems: "center",
  },
  statusLunas: { backgroundColor: "#E8F5E9" },
  statusBelum: { backgroundColor: "#FFEBEE" },
  statusText: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },
  statusTextSmall: { fontSize: 10, fontWeight: "700", letterSpacing: 0.5 },
  statusTextLunas: { color: "#2E7D32" },
  statusTextBelum: { color: "#C62828" },
});
