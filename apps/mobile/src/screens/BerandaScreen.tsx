import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { DEFAULT_BATAS_CADANGAN, cekStatusDana, hitungKebutuhanTunai } from "@cabai/core";
import { formatPersenBps, formatRupiah } from "../lib/format";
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
      } | null = null;

      if (siklusId) {
        const { data: siklusList } = await supabase
          .from("siklus")
          .select("id, nama, tanggal_mulai, kebutuhan_modal, aset_nilai")
          .eq("id", siklusId)
          .limit(1);
        s = siklusList?.[0] ?? null;
      } else {
        s = await fetchSiklusAktif("id, nama, tanggal_mulai, kebutuhan_modal, aset_nilai");
      }
      if (s) setSiklusTerpilihId(s.id);
      if (!s) {
        setData(null);
        return;
      }

      const [{ data: invList }, { data: cadList }, { data: perList }, { data: petList }, { data: ptkList }] =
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

      setData({
        siklusNama: s.nama,
        hst: hitungHst(s.tanggal_mulai),
        jumlahPetak: (ptkList ?? []).length,
        kebutuhanTunai: hitungKebutuhanTunai(s.kebutuhan_modal, s.aset_nilai),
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

  return (
    <View style={styles.stack}>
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
          {data.hst !== null ? ` · HST ${data.hst}` : ""}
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
