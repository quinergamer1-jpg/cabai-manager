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

/**
 * Menampilkan pesan error yang bisa langsung disalin di Web (via window.prompt).
 */
export function tampilkanError(judul: string, pesan: string): void {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.prompt(`${judul} (bisa langsung disalin):`, pesan);
    return;
  }
  Alert.alert(judul, pesan);
}
