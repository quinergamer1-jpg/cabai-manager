import { Alert, Platform } from "react-native";

/** Dialog konfirmasi sebelum simpan/hapus — wajib untuk semua aksi yang mengubah data. */
export function konfirmasiSimpan(
  judul: string,
  detail: string,
  onYa: () => void | Promise<void>,
  teksYa = "Ya, Simpan",
): void {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    const ok = window.confirm(`${judul}\n\n${detail}`);
    if (ok) {
      void onYa();
    }
    return;
  }
  Alert.alert(judul, detail, [
    { text: "Batal", style: "cancel" },
    { text: teksYa, style: "destructive", onPress: () => void onYa() },
  ]);
}
