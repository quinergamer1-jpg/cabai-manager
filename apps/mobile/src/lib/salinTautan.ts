import { Alert, Platform, Share } from "react-native";

export async function salinTautan(tautan: string): Promise<void> {
  try {
    if (Platform.OS === "web" && typeof navigator !== "undefined") {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(tautan);
      } else if (typeof document !== "undefined") {
        const input = document.createElement("textarea");
        input.value = tautan;
        input.setAttribute("readonly", "");
        Object.assign(input.style, { position: "fixed", opacity: "0", pointerEvents: "none" });
        document.body.appendChild(input);
        input.select();
        const berhasil = document.execCommand("copy");
        input.remove();
        if (!berhasil) throw new Error("Peramban tidak mengizinkan penyalinan otomatis.");
      } else {
        throw new Error("Fitur salin tidak tersedia pada peramban ini.");
      }
      Alert.alert("Tautan disalin", "Tautan sudah tersalin. Tempelkan ke pesan untuk membagikannya.");
      return;
    }
    await Share.share({ message: tautan });
  } catch (e) {
    const pesan = e instanceof Error ? e.message : "Tautan belum berhasil disalin.";
    Alert.alert("Gagal menyalin tautan", pesan);
  }
}
