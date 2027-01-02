import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { formatRupiah } from "../lib/format";
import { hitungHst, todayIso } from "../lib/utils";
import { hitungPengingatCerdas, type PengingatItem } from "../lib/pengingat";
import { supabase } from "../lib/supabase";
import { warna } from "../lib/tema";

interface DanaInfo {
  status: "cukup" | "kurang" | "telat";
  terkumpul: number;
  target: number;
  selisih: number;
  tanggalBatas: string;
}

export function PengingatBell({
  siklusId,
  refreshKey,
  onCount,
}: {
  siklusId: string | null;
  refreshKey?: unknown;
  onCount?: (jumlah: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pengingat, setPengingat] = useState<PengingatItem[]>([]);
  const [dana, setDana] = useState<DanaInfo | null>(null);
  const onCountRef = useRef(onCount);
  onCountRef.current = onCount;

  const muat = useCallback(async () => {
    if (!siklusId) {
      setPengingat([]);
      setDana(null);
      onCountRef.current?.(0);
      return;
    }
    setLoading(true);
    try {
      const { data: s } = await supabase
        .from("siklus")
        .select("id, tanggal_mulai, kebutuhan_modal, aset_nilai, batas_status_dana, persen_minimum_dana, jadwal_kocor_hari, jadwal_semprot_darurat_hari, jadwal_semprot_nutrisi_hari, jadwal_pupuk_susulan_hari, jadwal_penyiraman_hari")
        .eq("id", siklusId)
        .is("ditutup_at", null)
        .limit(1);
      const sik = s?.[0];
      if (!sik) {
        setPengingat([]);
        setDana(null);
        onCountRef.current?.(0);
        return;
      }

      const [{ data: appList }, { data: logList }, { data: petakList }, { data: invList }] =
        await Promise.all([
          supabase
            .from("aplikasi")
            .select("id, jenis, tanggal, petak_id, catatan, produk:produk_id(nama)")
            .eq("siklus_id", sik.id)
            .order("tanggal", { ascending: false }),
          supabase
            .from("pengingat_log")
            .select("jenis, tanggal, petak_id")
            .eq("siklus_id", sik.id)
            .is("deleted_at", null)
            .order("tanggal", { ascending: false }),
          supabase.from("petak").select("id").eq("siklus_id", sik.id),
          supabase
            .from("investor")
            .select("id")
            .eq("siklus_id", sik.id)
            .is("deleted_at", null),
        ]);

      const hst = hitungHst(sik.tanggal_mulai);
      const daftar = hitungPengingatCerdas({
        siklusId: sik.id,
        hst,
        aplikasiList: (appList ?? []).map((a: any) => ({
          ...a,
          produkNama: a.produk?.nama ?? null,
        })),
        pengingatLog: logList ?? [],
        petakCount: (petakList ?? []).length,
        jadwal: {
          kocor: sik.jadwal_kocor_hari,
          semprotDarurat: sik.jadwal_semprot_darurat_hari,
          semprotNutrisi: sik.jadwal_semprot_nutrisi_hari,
          pupukSusulan: sik.jadwal_pupuk_susulan_hari,
          penyiraman: sik.jadwal_penyiraman_hari,
        },
      });
      setPengingat(daftar);
      onCountRef.current?.(daftar.length);

      const invIds = (invList ?? []).map((i) => i.id);
      let terkumpul = 0;
      if (invIds.length > 0) {
        const { data: setList } = await supabase
          .from("setoran")
          .select("jumlah")
          .in("investor_id", invIds);
        terkumpul = (setList ?? []).reduce((acc, r) => acc + Number(r.jumlah), 0);
      }

      const tunai = Number(sik.kebutuhan_modal) - Number(sik.aset_nilai);
      const target = Math.round((tunai * Number(sik.persen_minimum_dana)) / 10000);
      const tanggalBatas = String(sik.batas_status_dana).slice(0, 10);
      const today = todayIso();
      const status =
        terkumpul >= target ? "cukup" : today > tanggalBatas ? "telat" : "kurang";
      setDana({ status, terkumpul, target, selisih: target - terkumpul, tanggalBatas });
    } catch {
      setPengingat([]);
      setDana(null);
      onCountRef.current?.(0);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siklusId, refreshKey]);

  useEffect(() => {
    void muat();
  }, [muat]);

  const totalBadge = pengingat.length + (dana && dana.status !== "cukup" ? 1 : 0);

  return (
    <>
      <TouchableOpacity
        style={styles.bellBtn}
        onPress={() => {
          setOpen(true);
          void muat();
        }}
        accessibilityLabel="Pengingat"
      >
        <Text style={styles.bellText}>🔔</Text>
        {totalBadge > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{totalBadge > 9 ? "9+" : totalBadge}</Text>
          </View>
        )}
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setOpen(false)}>
          <View style={styles.panel}>
            <Text style={styles.title}>Pengingat</Text>
            {loading ? (
              <ActivityIndicator color={warna.primary} style={{ marginVertical: 16 }} />
            ) : (
              <>
                {dana && dana.status !== "cukup" && (
                  <View style={[styles.item, dana.status === "telat" ? styles.itemError : styles.itemWarning]}>
                    <Text style={styles.itemTitle}>
                      💰 Dana Investor {dana.status === "telat" ? "TELAT" : "KURANG"}
                    </Text>
                    <Text style={styles.itemBody}>
                      Terkumpul {formatRupiah(dana.terkumpul)} dari target {formatRupiah(dana.target)}.
                      {dana.status === "telat"
                        ? ` Lewat batas ${dana.tanggalBatas}.`
                        : ` Kurang ${formatRupiah(dana.selisih)}. Batas ${dana.tanggalBatas}.`}
                    </Text>
                  </View>
                )}
                {pengingat.length === 0 && (!dana || dana.status === "cukup") ? (
                  <Text style={styles.empty}>Tidak ada pengingat saat ini.</Text>
                ) : (
                  pengingat.map((p, i) => (
                    <View key={i} style={styles.item}>
                      <Text style={styles.itemTitle}>
                        {p.pesan} {p.sudahDilakukan ? "✅" : "⏰"}
                      </Text>
                      {p.petakCount !== undefined && p.petakCount > 0 && (
                        <Text style={styles.itemBody}>Sudah: {p.petakCount} petak</Text>
                      )}
                      <Text style={styles.itemBody}>Target: {p.tanggalTarget}</Text>
                      {p.detail ? <Text style={styles.itemDetail}>📋 {p.detail}</Text> : null}
                      {p.saran ? <Text style={styles.itemSaran}>💡 {p.saran}</Text> : null}
                    </View>
                  ))
                )}
              </>
            )}
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  bellBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: warna.hijau_2D6A4F,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },
  bellText: { fontSize: 20 },
  badge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: warna.merah,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  badgeText: { color: warna.putih, fontSize: 11, fontWeight: "700" },
  overlay: {
    flex: 1,
    backgroundColor: warna.latarModal,
    justifyContent: "flex-start",
    alignItems: "flex-end",
    paddingTop: 64,
    paddingRight: 16,
  },
  panel: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 16,
    width: "88%",
    maxWidth: 420,
    maxHeight: "70%",
  },
  title: { fontSize: 16, fontWeight: "700", color: warna.hijauTua, marginBottom: 8 },
  item: {
    borderTopWidth: 1,
    borderTopColor: warna.garis,
    paddingVertical: 10,
  },
  itemWarning: { backgroundColor: warna.oranyePucat, borderRadius: 8, paddingHorizontal: 8 },
  itemError: { backgroundColor: warna.merahMuda, borderRadius: 8, paddingHorizontal: 8 },
  itemTitle: { fontSize: 14, fontWeight: "600", color: warna.teks },
  itemBody: { fontSize: 13, color: warna.teksPudar, marginTop: 2 },
  itemDetail: { fontSize: 12, color: warna.cokelat, marginTop: 3 },
  itemSaran: { fontSize: 12, color: warna.hijauTua, marginTop: 3, fontStyle: "italic" },
  empty: { fontSize: 14, color: warna.teksPudar2, paddingVertical: 12 },
});
