import React, { useCallback, useEffect, useState } from "react";
import { Modal, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./src/lib/supabase";
import { setStoredSiklusId } from "./src/lib/siklusAktif";
import LoginScreen from "./src/screens/LoginScreen";
import ModalScreen from "./src/screens/ModalScreen";
import CatatScreen from "./src/screens/CatatScreen";
import BerandaScreen from "./src/screens/BerandaScreen";
import PeriodeScreen from "./src/screens/PeriodeScreen";
import PetakScreen from "./src/screens/PetakScreen";
import InvestorViewScreen from "./src/screens/InvestorViewScreen";
import TtdPekerjaLinkScreen from "./src/screens/TtdPekerjaLinkScreen";
import PekerjaScreen from "./src/screens/PekerjaScreen";
import TutupSiklusScreen from "./src/screens/TutupSiklusScreen";
import KhususScreen from "./src/screens/KhususScreen";
import PengaturanScreen from "./src/screens/PengaturanScreen";
import LogAuditScreen from "./src/screens/LogAuditScreen";
import UtangPiutangScreen from "./src/screens/UtangPiutangScreen";
import StatusDanaScreen from "./src/screens/StatusDanaScreen";
import GrafikScreen from "./src/screens/GrafikScreen";
import AkunDanaScreen from "./src/screens/AkunDanaScreen";
import PenutupanBayarScreen from "./src/screens/PenutupanBayarScreen";
import KinerjaScreen from "./src/screens/KinerjaScreen";
import LaporanScreen from "./src/screens/LaporanScreen";
import SimulasiScreen from "./src/screens/SimulasiScreen";
import BiayaBerjalanScreen from "./src/screens/BiayaBerjalanScreen";
import { PengingatBell } from "./src/components/PengingatBell";
import { pasangDialogWeb } from "./src/lib/webAlertOverlay";
import { warna } from "./src/lib/tema";

pasangDialogWeb();

type TabKey = "beranda" | "catat" | "modal" | "periode" | "lainnya";

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [memuatSesi, setMemuatSesi] = useState(true);
  const [tab, setTab] = useState<TabKey>("beranda");
  const [subLainnya, setSubLainnya] = useState<
    null | "petak" | "pekerja" | "tutup_siklus" | "khusus" | "pengaturan" | "log" | "utang_piutang" | "status_dana" | "grafik" | "akun_dana" | "penutupan_bayar" | "kinerja" | "laporan" | "simulasi" | "biaya_berjalan"
  >(null);
  const [akunDanaKembaliKeModal, setAkunDanaKembaliKeModal] = useState(false);
  const [siklusList, setSiklusList] = useState<{ id: string; nama: string }[]>([]);
  const [selectedSiklusId, setSelectedSiklusId] = useState<string | null>(null);
  const [showSiklusPicker, setShowSiklusPicker] = useState(false);
  const [badgeCounts, setBadgeCounts] = useState<{ catat: number; lainnya: number }>({
    catat: 0,
    lainnya: 0,
  });
  const [seenCounts, setSeenCounts] = useState<{ catat: number; lainnya: number }>({
    catat: 0,
    lainnya: 0,
  });

  const muatDaftarSiklus = useCallback(async (pilihId?: string) => {
    if (!session) return;
    const { data, error } = await supabase
      .from("siklus")
      .select("id, nama")
      .is("ditutup_at", null)
      .order("created_at", { ascending: false });
    if (error) return;
    const list = data ?? [];
    setSiklusList(list);
    setSelectedSiklusId((sebelumnya) => {
      if (pilihId && list.some((s) => s.id === pilihId)) return pilihId;
      if (sebelumnya && list.some((s) => s.id === sebelumnya)) return sebelumnya;
      return list[0]?.id ?? null;
    });
  }, [session]);

  useEffect(() => {
    void muatDaftarSiklus();
  }, [muatDaftarSiklus, tab]);

  // Badge tab Lainnya: piutang belum + upah belum + talangan belum lunas
  useEffect(() => {
    if (!session || !selectedSiklusId) {
      setBadgeCounts((prev) => ({ ...prev, lainnya: 0 }));
      return;
    }
    let batal = false;
    (async () => {
      try {
        const { data: petik } = await supabase
          .from("petikan")
          .select("id")
          .eq("siklus_id", selectedSiklusId);
        const petikIds = (petik ?? []).map((p) => p.id);

        const hitung = async (tabel: string, filter: Record<string, string>, kolom = "id") => {
          let q = supabase.from(tabel).select(kolom, { count: "exact", head: true });
          for (const [k, v] of Object.entries(filter)) q = q.eq(k, v);
          const { count } = await q;
          return count ?? 0;
        };

        const [piutang, upah, talangan] = await Promise.all([
          petikIds.length > 0
            ? supabase
                .from("penjualan_piutang")
                .select("id", { count: "exact", head: true })
                .in("petikan_id", petikIds)
                .eq("status", "belum")
                .then((r) => r.count ?? 0)
            : Promise.resolve(0),
          hitung("absensi", { siklus_id: selectedSiklusId, status_bayar: "belum" }),
          hitung("talangan", { siklus_id: selectedSiklusId, status: "belum_lunas" }),
        ]);
        if (!batal) {
          setBadgeCounts((prev) => ({ ...prev, lainnya: piutang + upah + talangan }));
        }
      } catch {
        // Abaikan: badge opsional
      }
    })();
    return () => {
      batal = true;
    };
  }, [session, selectedSiklusId, tab]);

  // Saat tab aktif dibuka, tandai badge sebagai sudah dilihat
  useEffect(() => {
    if (tab === "catat" || tab === "lainnya") {
      setSeenCounts((prev) => ({ ...prev, [tab]: badgeCounts[tab] }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  function bukaTab(key: TabKey) {
    if (key === "catat" || key === "lainnya") {
      setSeenCounts((prev) => ({ ...prev, [key]: badgeCounts[key] }));
    }
    if (key === "lainnya") {
      // Selalu kembali ke menu utama Lainnya, bukan sub-menu terakhir
      setSubLainnya(null);
      setAkunDanaKembaliKeModal(false);
    }
    setTab(key);
  }

  const investorToken =
    Platform.OS === "web" && typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("investor_token")
      : null;

  const notaToken =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("nota")
      : null;

  if (notaToken) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.root}>
          <TtdPekerjaLinkScreen token={notaToken} />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  if (investorToken) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
          <InvestorViewScreen token={investorToken} />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setMemuatSesi(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  if (memuatSesi) {
    return (
      <SafeAreaProvider>
        <SafeAreaView
          style={[styles.root, { justifyContent: "center", alignItems: "center" }]}
          edges={["top", "bottom"]}
        >
          <Text style={styles.value}>Memuat...</Text>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  if (!session) {
    return (
      <SafeAreaProvider>
        <LoginScreen />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
        <StatusBar style="dark" />

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        <View style={styles.header}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={styles.headerTitle}>Cabai Manager</Text>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <PengingatBell
                siklusId={selectedSiklusId}
                refreshKey={tab}
                onCount={(n) => setBadgeCounts((prev) => ({ ...prev, catat: n }))}
              />
              {siklusList.length > 0 && (
                <TouchableOpacity
                  style={styles.siklusBadge}
                  onPress={() => setShowSiklusPicker(true)}
                >
                  <Text style={styles.siklusBadgeLabel}>Siklus:</Text>
                  <Text style={styles.siklusBadgeText} numberOfLines={1}>
                    {siklusList.find((s) => s.id === selectedSiklusId)?.nama ?? "-"}
                  </Text>
                  <Text style={styles.siklusBadgeArrow}>▾</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>

        <Modal
          visible={showSiklusPicker}
          transparent
          animationType="fade"
          onRequestClose={() => setShowSiklusPicker(false)}
        >
          <TouchableOpacity
            style={styles.pickerOverlay}
            activeOpacity={1}
            onPress={() => setShowSiklusPicker(false)}
          >
            <View style={styles.pickerPanel}>
              <Text style={styles.pickerTitle}>Pilih Siklus Aktif</Text>
              <Text style={styles.pickerHint}>
                Semua tab (Catat, Modal, Periode, dll) akan mengikuti siklus ini.
              </Text>
              {siklusList.map((s) => {
                const aktif = s.id === selectedSiklusId;
                return (
                  <TouchableOpacity
                    key={s.id}
                    style={[styles.pickerItem, aktif && styles.pickerItemActive]}
                    onPress={() => {
                      setSelectedSiklusId(s.id);
                      setStoredSiklusId(s.id);
                      setShowSiklusPicker(false);
                    }}
                  >
                    <Text style={[styles.pickerItemText, aktif && styles.pickerItemTextActive]}>
                      {s.nama}
                    </Text>
                    {aktif ? <Text style={styles.pickerCheck}>✓</Text> : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          </TouchableOpacity>
        </Modal>
        {tab === "beranda" && (
          <BerandaScreen
            onCatat={() => setTab("catat")}
            onBukaPetak={() => {
              setTab("lainnya");
              setSubLainnya("petak");
            }}
            onBukaModal={() => setTab("modal")}
            onBukaSimulasi={() => {
              setTab("lainnya");
              setSubLainnya("simulasi");
            }}
            onBukaBiayaBerjalan={() => {
              setTab("lainnya");
              setSubLainnya("biaya_berjalan");
            }}
            siklusId={selectedSiklusId}
          />
        )}

        {tab === "catat" && (
          <CatatScreen
            onBukaPetak={() => {
              setTab("lainnya");
              setSubLainnya("petak");
            }}
            onBukaAkunDana={() => {
              setTab("lainnya");
              setSubLainnya("akun_dana");
            }}
            siklusId={selectedSiklusId}
          />
        )}

        {tab === "modal" && <ModalScreen
          siklusId={selectedSiklusId}
          onSiklusDibuat={muatDaftarSiklus}
          onKelolaAkunDana={() => {
            setAkunDanaKembaliKeModal(true);
            setTab("lainnya");
            setSubLainnya("akun_dana");
          }}
        />}

        {tab === "periode" && <PeriodeScreen siklusId={selectedSiklusId} />}

        {tab === "lainnya" && subLainnya === "petak" && (
          <PetakScreen onBack={() => setSubLainnya(null)} siklusId={selectedSiklusId} />
        )}

        {tab === "lainnya" && subLainnya === "pekerja" && (
          <PekerjaScreen onBack={() => setSubLainnya(null)} siklusId={selectedSiklusId} />
        )}

        {tab === "lainnya" && subLainnya === "tutup_siklus" && (
          <TutupSiklusScreen onBack={() => setSubLainnya(null)} siklusId={selectedSiklusId} />
        )}

        {tab === "lainnya" && subLainnya === "khusus" && (
          <KhususScreen onBack={() => setSubLainnya(null)} siklusId={selectedSiklusId} />
        )}

        {tab === "lainnya" && subLainnya === "pengaturan" && (
          <PengaturanScreen onBack={() => setSubLainnya(null)} />
        )}

        {tab === "lainnya" && subLainnya === "log" && (
          <LogAuditScreen onBack={() => setSubLainnya(null)} />
        )}

        {tab === "lainnya" && subLainnya === "utang_piutang" && (
          <UtangPiutangScreen onBack={() => setSubLainnya(null)} siklusId={selectedSiklusId} />
        )}

        {tab === "lainnya" && subLainnya === "status_dana" && (
          <StatusDanaScreen onBack={() => setSubLainnya(null)} siklusId={selectedSiklusId} />
        )}

        {tab === "lainnya" && subLainnya === "grafik" && (
          <GrafikScreen onBack={() => setSubLainnya(null)} siklusId={selectedSiklusId} />
        )}

        {tab === "lainnya" && subLainnya === "akun_dana" && (
          <AkunDanaScreen onBack={() => {
            setSubLainnya(null);
            if (akunDanaKembaliKeModal) {
              setTab("modal");
              setAkunDanaKembaliKeModal(false);
            }
          }} siklusId={selectedSiklusId} />
        )}

        {tab === "lainnya" && subLainnya === "penutupan_bayar" && (
          <PenutupanBayarScreen onBack={() => setSubLainnya(null)} siklusId={selectedSiklusId} />
        )}

        {tab === "lainnya" && subLainnya === "kinerja" && (
          <KinerjaScreen onBack={() => setSubLainnya(null)} siklusId={selectedSiklusId} />
        )}

        {tab === "lainnya" && subLainnya === "laporan" && (
          <LaporanScreen
            onBack={() => setSubLainnya(null)}
            onBukaBiayaBerjalan={() => setSubLainnya("biaya_berjalan")}
          />
        )}

        {tab === "lainnya" && subLainnya === "simulasi" && (
          <SimulasiScreen onBack={() => setSubLainnya(null)} />
        )}

        {tab === "lainnya" && subLainnya === "biaya_berjalan" && (
          <BiayaBerjalanScreen onBack={() => setSubLainnya(null)} siklusId={selectedSiklusId} />
        )}

        {tab === "lainnya" && subLainnya === null && (
          <View style={styles.stack}>
            {/* Menu prioritas (keuangan & investor) — warna solid agar menonjol */}
            <TouchableOpacity
              style={[styles.menuCardSolid, { backgroundColor: warna.hijauTua }]}
              onPress={() => setSubLainnya("kinerja")}
            >
              <Text style={styles.menuCardTextSolid}>★ Kinerja & Bagi Hasil</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuCardSolid, { backgroundColor: warna.biru }]}
              onPress={() => setSubLainnya("status_dana")}
            >
              <Text style={styles.menuCardTextSolid}>Status Dana (MoU 4)</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuCardSolid, { backgroundColor: warna.teal_00695C }]}
              onPress={() => setSubLainnya("akun_dana")}
            >
              <Text style={styles.menuCardTextSolid}>Akun Dana & Saldo Kas</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuCardSolid, { backgroundColor: warna.oranyeTua }]}
              onPress={() => setSubLainnya("utang_piutang")}
            >
              <Text style={styles.menuCardTextSolid}>Utang & Piutang</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuCardSolid, { backgroundColor: warna.ungu }]}
              onPress={() => setSubLainnya("penutupan_bayar")}
            >
              <Text style={styles.menuCardTextSolid}>Pembayaran Penutupan Investor</Text>
            </TouchableOpacity>

            {/* Menu operasional */}
            <TouchableOpacity
              style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: warna.nila_283593, backgroundColor: warna.nila_E8EAF6 }]}
              onPress={() => setSubLainnya("grafik")}
            >
              <Text style={[styles.menuCardText, { color: warna.nila_1A237E }]}>Grafik Harga Jual</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: warna.biruAbu_37474F, backgroundColor: warna.biruAbu_ECEFF1 }]}
              onPress={() => setSubLainnya("laporan")}
            >
              <Text style={[styles.menuCardText, { color: warna.biruAbu_263238 }]}>Laporan (PDF & Telegram)</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: warna.hijau, backgroundColor: warna.hijauPucat }]}
              onPress={() => setSubLainnya("biaya_berjalan")}
            >
              <Text style={[styles.menuCardText, { color: warna.hijauTua }]}>Biaya Berjalan & Konversi kg</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: warna.ungu, backgroundColor: warna.ungu_F3E5F5 }]}
              onPress={() => setSubLainnya("simulasi")}
            >
              <Text style={[styles.menuCardText, { color: warna.ungu_4A148C }]}>Simulasi Panen</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: warna.hijau, backgroundColor: warna.hijauPucat }]}
              onPress={() => setSubLainnya("petak")}
            >
              <Text style={[styles.menuCardText, { color: warna.hijauTua }]}>Petak / Lahan</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: warna.sian_00838F, backgroundColor: warna.sian_E0F7FA }]}
              onPress={() => setSubLainnya("pekerja")}
            >
              <Text style={[styles.menuCardText, { color: warna.sian_006064 }]}>Pekerja & Absensi</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: warna.pink_AD1457, backgroundColor: warna.pink_FCE4EC }]}
              onPress={() => setSubLainnya("tutup_siklus")}
            >
              <Text style={[styles.menuCardText, { color: warna.pink_880E4F }]}>Tutup Siklus</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: warna.oranye_EF6C00, backgroundColor: warna.kuning_FFF8E1 }]}
              onPress={() => setSubLainnya("khusus")}
            >
              <Text style={[styles.menuCardText, { color: warna.oranyeTua }]}>Talangan & Kondisi Khusus</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: warna.biruAbu_455A64, backgroundColor: warna.biruAbu_ECEFF1 }]}
              onPress={() => setSubLainnya("pengaturan")}
            >
              <Text style={[styles.menuCardText, { color: warna.biruAbu_263238 }]}>Pengaturan</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: warna.cokelat_4E342E, backgroundColor: warna.cokelat_EFEBE9 }]}
              onPress={() => setSubLainnya("log")}
            >
              <Text style={[styles.menuCardText, { color: warna.cokelat_3E2723 }]}>Log Audit & Ekspor CSV</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: warna.merah, backgroundColor: warna.merahMuda }]}
              onPress={() => supabase.auth.signOut()}
            >
              <Text style={[styles.menuCardText, { color: warna.merah_B71C1C }]}>Keluar</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      <View style={styles.tabBar}>
        {(
          [
            ["beranda", "Beranda"],
            ["catat", "Catat"],
            ["modal", "Modal"],
            ["periode", "Periode"],
            ["lainnya", "Lainnya"],
          ] as [TabKey, string][]
        ).map(([key, label]) => {
          const badge =
            key === "catat" || key === "lainnya"
              ? Math.max(0, badgeCounts[key] - seenCounts[key])
              : 0;
          return (
            <TouchableOpacity
              key={key}
              style={[styles.tabItem, tab === key && styles.tabItemActive]}
              onPress={() => bukaTab(key)}
            >
              <View>
                <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{label}</Text>
                {badge > 0 && (
                  <View style={styles.tabBadge}>
                    <Text style={styles.tabBadgeText}>{badge > 9 ? "9+" : badge}</Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: warna.latar },
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: warna.hijauGelap,
    borderRadius: 12,
    marginBottom: 12,
  },
  headerTitle: { color: warna.putih, fontSize: 20, fontWeight: "700" },
  headerSub: { color: warna.hijauMuda, fontSize: 14, marginTop: 2 },
  pickerOverlay: {
    flex: 1,
    backgroundColor: warna.latarModal,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  pickerPanel: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 16,
    width: "100%",
    maxWidth: 420,
  },
  pickerTitle: { fontSize: 16, fontWeight: "700", color: warna.hijauTua },
  pickerHint: { fontSize: 13, color: warna.teksPudar2, marginTop: 4, marginBottom: 8 },
  pickerItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderBottomWidth: 1,
    borderBottomColor: warna.abu_F0F0F0,
  },
  pickerItemActive: { backgroundColor: warna.hijauPucat },
  pickerItemText: { fontSize: 15, fontWeight: "600", color: warna.teks },
  pickerItemTextActive: { color: warna.hijauTua },
  pickerCheck: { fontSize: 16, fontWeight: "700", color: warna.hijauTua },
  siklusBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: warna.hijau_2D6A4F,
    borderWidth: 1,
    borderColor: warna.hijau_86EFAC,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginLeft: 8,
    maxWidth: 220,
  },
  siklusBadgeLabel: { color: warna.hijauMuda, fontSize: 12, fontWeight: "600" },
  siklusBadgeText: { color: warna.putih, fontSize: 13, fontWeight: "700", flexShrink: 1 },
  siklusBadgeArrow: { color: warna.putih, fontSize: 12, fontWeight: "700", marginLeft: 4 },
  body: { flex: 1 },
  bodyContent: { padding: 16, width: "100%", maxWidth: 640, alignSelf: "center" },
  stack: { gap: 12 },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: warna.garis,
  },
  readonlyCard: { backgroundColor: warna.abuMuda },
  label: { fontSize: 14, color: warna.teksPudar, marginBottom: 4 },
  valueBig: { fontSize: 24, fontWeight: "700", color: warna.teks },
  value: { fontSize: 18, fontWeight: "600", color: warna.teks },
  muted: { fontSize: 14, color: warna.teksPudar2, marginTop: 4 },
  primaryBtn: {
    minHeight: 52,
    backgroundColor: warna.hijauTua,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  primaryBtnText: { color: warna.putih, fontSize: 16, fontWeight: "700" },
  menuCard: {
    minHeight: 52,
    backgroundColor: warna.putih,
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: warna.garis,
  },
  menuCardText: { fontSize: 16, fontWeight: "600", color: warna.teks },
  menuCardSolid: {
    minHeight: 56,
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: "center",
    elevation: 2,
    shadowColor: warna.hitam,
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  menuCardTextSolid: { fontSize: 17, fontWeight: "800", color: warna.putih },
  tabBar: {
    flexDirection: "row",
    backgroundColor: warna.putih,
    borderTopWidth: 1,
    borderTopColor: warna.garis,
    paddingVertical: 6,
  },
  tabItem: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  tabItemActive: { borderTopWidth: 3, borderTopColor: warna.hijauTua },
  tabBadge: {
    position: "absolute",
    top: -4,
    right: -14,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: warna.merah,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  tabBadgeText: { color: warna.putih, fontSize: 11, fontWeight: "700" },
  tabText: { fontSize: 13, color: warna.teksPudar, fontWeight: "500" },
  tabTextActive: { color: warna.hijauTua, fontWeight: "700" },
});
