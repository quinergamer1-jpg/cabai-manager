import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { DEFAULT_BATAS_CADANGAN, cekStatusDana, hitungKebutuhanTunai } from "@cabai/core";
import { formatHst, formatPersenBps, formatRupiah } from "../lib/format";
import { supabase } from "../lib/supabase";
import { fetchSiklusAktif, setStoredSiklusId } from "../lib/siklusAktif";
import { hitungHst } from "../lib/utils";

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
  petikanTerakhir: PetikanSingkat | null;
  grafikPetikan: PetikanSingkat[];
  pengingatAktif: PengingatItem[];
  danaInvestorStatus: "cukup" | "kurang" | "telat";
  selisihDana: number;
  tanggalBatasDana: string;
}

interface PengingatItem {
  jenis: "kocor" | "semprot_darurat" | "semprot_nutrisi" | "pupuk_susulan" | "dana_investor";
  pesan: string;
  tanggalTarget: string;
  sudahDilakukan: boolean;
  petakCount?: number;
}

// Fungsi untuk hitung pengingat cerdas berdasarkan aktivitas terakhir
function hitungPengingatCerdas(params: {
  siklusId: string;
  hst: number | null;
  tanggalMulai: string;
  aplikasiList: Array<{ id: string; jenis: string; tanggal: string; petak_id: string | null }>;
  pengingatLog: Array<{ jenis: string; tanggal: string; petak_id: string | null }>;
  petakCount: number;
}): PengingatItem[] {
  const { hst, aplikasiList, pengingatLog, petakCount } = params;
  const pengingat: PengingatItem[] = [];
  const today = new Date().toISOString().slice(0, 10);

  if (hst === null || hst <= 0) {
    return pengingat;
  }

  // Jadwal default (bisa diatur via Pengaturan)
  const JADWAL = {
    kocor: 7,
    semprotDarurat: 3,
    semprotNutrisi: 10,
    pupukSusulan: 7,
  };

  // Cek setiap jenis pengingat
  const jenisList: Array<{ jenis: string; jadwal: number; label: string }> = [
    { jenis: "kocor", jadwal: JADWAL.kocor, label: "🌱 Kocor" },
    { jenis: "semprot_darurat", jadwal: JADWAL.semprotDarurat, label: "⚠️ Semprot Darurat" },
    { jenis: "semprot_nutrisi", jadwal: JADWAL.semprotNutrisi, label: "🌿 Semprot Nutrisi" },
    { jenis: "pupuk_susulan", jadwal: JADWAL.pupukSusulan, label: "💊 Pupuk Susulan" },
  ];

  for (const item of jenisList) {
    // Hitung hari sejak aktivitas terakhir
    const aktivitasTerakhir = aplikasiList.find((a) => a.jenis === item.jenis);
    let hariSejakTerakhir = hst; // Default: dari HST jika belum pernah dilakukan

    if (aktivitasTerakhir) {
      const tanggalTerakhir = new Date(aktivitasTerakhir.tanggal);
      const hariSejak = Math.floor((new Date(today).getTime() - tanggalTerakhir.getTime()) / 86400000);
      hariSejakTerakhir = hariSejak;
    }

    // Jika sudah melewati jadwal, tampilkan pengingat
    if (hariSejakTerakhir >= item.jadwal) {
      const tanggalTarget = new Date(new Date(today).getTime() + (item.jadwal - hariSejakTerakhir) * 86400000)
        .toISOString()
        .slice(0, 10);

      // Cek apakah sudah ada log untuk hari ini
      const sudahDilakukanHariIni = pengingatLog.some(
        (log) => log.jenis === item.jenis && log.tanggal === today
      );

      // Hitung berapa petak yang sudah dilakukan hari ini
      const petakDilakukanHariIni = pengingatLog.filter(
        (log) => log.jenis === item.jenis && log.tanggal === today
      ).length;

      pengingat.push({
        jenis: item.jenis as any,
        pesan: `${item.label} - ${petakCount > 0 ? `Perlu ${petakCount} petak` : "Perlu dilakukan"}`,
        tanggalTarget,
        sudahDilakukan: sudahDilakukanHariIni,
        petakCount: petakDilakukanHariIni,
      });
    }
  }

  return pengingat;
}

export default function BerandaScreen({
  onCatat,
  onBukaPetak,
  onBukaModal,
  siklusId,
}: {
  onCatat: () => void;
  onBukaPetak: () => void;
  onBukaModal: () => void;
  siklusId: string | null;
}) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<RingkasanBeranda | null>(null);
  const [daftarSiklus, setDaftarSiklus] = useState<Array<{ id: string; nama: string }>>([]);
  const [siklusTerpilihId, setSiklusTerpilihId] = useState<string | null>(siklusId ?? null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const { data: semuaSiklus } = await supabase
        .from("siklus")
        .select("id, nama")
        .is("ditutup_at", null)
        .order("created_at", { ascending: false });
      setDaftarSiklus((semuaSiklus ?? []) as Array<{ id: string; nama: string }>);

      let s: {
        id: string;
        nama: string;
        tanggal_mulai: string;
        kebutuhan_modal: number;
        aset_nilai: number;
        batas_status_dana: string;
      } | null = null;

      const kolomSiklus = "id, nama, tanggal_mulai, kebutuhan_modal, aset_nilai, batas_status_dana";
      if (siklusId) {
        const { data: siklusList } = await supabase
          .from("siklus")
          .select(kolomSiklus)
          .eq("id", siklusId)
          .is("ditutup_at", null)
          .limit(1);
        s = siklusList?.[0] ?? null;
      }
      if (!s) {
        s = await fetchSiklusAktif(kolomSiklus);
      }
      if (s) setSiklusTerpilihId(s.id);
      if (!s) {
        setData(null);
        return;
      }

      const [{ data: invList }, { data: cadList }, { data: perList }, { data: petList }, { data: ptkList }, { data: appList }, { data: pengingatLog }] =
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
            .select("pengembalian_modal")
            .eq("siklus_id", s.id),
          supabase
            .from("petikan")
            .select("tanggal, kg, omzet")
            .eq("siklus_id", s.id)
            .order("tanggal", { ascending: false })
            .limit(7),
          supabase.from("petak").select("id").eq("siklus_id", s.id),
          supabase
            .from("aplikasi")
            .select("id, jenis, tanggal, petak_id")
            .eq("siklus_id", s.id)
            .order("tanggal", { ascending: false }),
          supabase
            .from("pengingat_log")
            .select("jenis, tanggal, petak_id")
            .eq("siklus_id", s.id)
            .is("deleted_at", null)
            .order("tanggal", { ascending: false }),
        ]);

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
        (acc, r) => acc + Number(r.pengembalian_modal),
        0,
      );

      const grafikPetikan = (petList ?? [])
        .map((p) => ({
          tanggal: p.tanggal,
          kg: Number(p.kg),
          omzet: Number(p.omzet),
        }))
        .reverse();

      // Hitung HST
      const hst = hitungHst(s.tanggal_mulai);
      const petakCount = (ptkList ?? []).length;

      // Sistem pengingat cerdas
      const pengingatAktif = hitungPengingatCerdas({
        siklusId: s.id,
        hst,
        tanggalMulai: s.tanggal_mulai,
        aplikasiList: appList ?? [],
        pengingatLog: pengingatLog ?? [],
        petakCount,
      });

      // Status dana investor
      const kebutuhanTunai = Number(s.kebutuhan_modal) - Number(s.aset_nilai);
      const targetMinimal = Math.round(kebutuhanTunai * 0.75);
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

      setData({
        siklusNama: s.nama,
        hst,
        jumlahPetak: petakCount,
        kebutuhanTunai,
        terkumpul,
        saldoCadangan: Number(cadList?.[0]?.saldo_sesudah ?? 0),
        modalKembali,
        petikanTerakhir: petList?.[0]
          ? {
              tanggal: petList[0].tanggal,
              kg: Number(petList[0].kg),
              omzet: Number(petList[0].omzet),
            }
          : null,
        grafikPetikan,
        pengingatAktif,
        danaInvestorStatus,
        selisihDana,
        tanggalBatasDana: tanggalBatas,
      });
    } finally {
      setLoading(false);
    }
  }, [siklusId]);

  useEffect(() => {
    muat();
  }, [muat]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1B5E20" />
        <Text style={styles.muted}>Memuat ringkasan...</Text>
      </View>
    );
  }

  if (!data) {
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

  // Tampilkan pengingat cerdas dari data
  const pengingatList = data.pengingatAktif;
  const danaStatus = data.danaInvestorStatus;
  const selisih = data.selisihDana;
  const tanggalBatas = data.tanggalBatasDana;

  return (
    <View style={styles.stack}>
      {/* Indikator Siklus Aktif */}
      {data && (
        <View style={styles.card}>
          <Text style={styles.label}>Siklus Aktif</Text>
          <Text style={styles.value}>{data.siklusNama}</Text>
          {data.hst !== null && <Text style={styles.muted}>{formatHst(data.hst)}</Text>}
        </View>
      )}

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

      {/* Pengingat Aktivitas */}
      {pengingatList.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.label}>Pengingat Hari Ini</Text>
          {pengingatList.map((p, i) => (
            <View key={i} style={styles.pengingatItem}>
              <Text style={styles.muted}>
                {p.pesan} {p.sudahDilakukan ? "✅" : "⏰"}
              </Text>
              {p.petakCount !== undefined && p.petakCount > 0 && (
                <Text style={styles.mutedSmall}>
                  Sudah: {p.petakCount} petak
                </Text>
              )}
              <Text style={styles.mutedSmall}>Target: {p.tanggalTarget}</Text>
            </View>
          ))}
        </View>
      )}

      {daftarSiklus.length > 1 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 4 }}>
          {daftarSiklus.map((sk) => {
            const aktif = sk.id === siklusTerpilihId;
            return (
              <TouchableOpacity
                key={sk.id}
                onPress={() => {
                  setStoredSiklusId(sk.id);
                  setSiklusTerpilihId(sk.id);
                  muat();
                }}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: aktif ? "#1B5E20" : "#D1D5DB",
                  backgroundColor: aktif ? "#1B5E20" : "#FFFFFF",
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: "600", color: aktif ? "#FFFFFF" : "#374151" }}>
                  {sk.nama}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
      <View style={styles.card}>
        <Text style={styles.label}>Siklus aktif</Text>
        <Text style={styles.value}>
          {data.siklusNama}
          {data.hst !== null ? ` · ${formatHst(data.hst)}` : ""}
        </Text>
        <Text style={[styles.muted, data.jumlahPetak === 0 ? { color: "#C62828", fontWeight: "600" } : {}]}>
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
        <Text style={styles.label}>Setoran dana tunai terkumpul</Text>
        <Text style={styles.valueBig}>{formatRupiah(data.terkumpul)}</Text>
        <Text style={styles.muted}>
          {formatPersenBps(statusDana.persenTerkumpulBps)} dari target{" "}
          {formatRupiah(data.kebutuhanTunai)}
        </Text>
      </View>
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
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  cardWarning: { borderColor: "#FF9800", backgroundColor: "#FFF3E0" },
  cardError: { borderColor: "#C62828", backgroundColor: "#FFEBEE" },
  pengingatItem: { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: "#E0E0E0" },
  mutedSmall: { fontSize: 12, color: "#757575", marginTop: 2 },
  label: { fontSize: 14, color: "#616161", marginBottom: 4 },
  valueBig: { fontSize: 24, fontWeight: "700", color: "#212121" },
  value: { fontSize: 18, fontWeight: "600", color: "#212121" },
  muted: { fontSize: 14, color: "#757575", marginTop: 4 },
  barLabel: { fontSize: 13, color: "#424242", fontWeight: "500" },
  barTrack: {
    height: 12,
    backgroundColor: "#E8F5E9",
    borderRadius: 6,
    overflow: "hidden",
  },
  barFill: {
    height: 12,
    backgroundColor: "#2E7D32",
    borderRadius: 6,
  },
  primaryBtn: {
    minHeight: 52,
    backgroundColor: "#2E7D32",
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
});
