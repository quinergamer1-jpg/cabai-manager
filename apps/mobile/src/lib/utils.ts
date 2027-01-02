import { supabase } from "./supabase";

export async function getPenggunaId(): Promise<string | null> {
  const { data: userData } = await supabase.auth.getUser();
  const authId = userData.user?.id;
  if (!authId) return null;
  const { data } = await supabase
    .from("pengguna")
    .select("id")
    .eq("auth_id", authId)
    .maybeSingle();
  return data?.id ?? null;
}

/** Nama pengelola dari tabel pengguna — dipakai untuk blok TTD dokumen cetak. */
export async function getPenggunaNama(): Promise<string | null> {
  const { data: userData } = await supabase.auth.getUser();
  const authId = userData.user?.id;
  if (!authId) return null;
  const { data } = await supabase
    .from("pengguna")
    .select("nama")
    .eq("auth_id", authId)
    .maybeSingle();
  return (data?.nama as string | null) ?? null;
}

export function makeUuid(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function hitungHst(
  tanggalMulai: string | null | undefined,
  tanggalKejadian?: string | null,
): number | null {
  if (!tanggalMulai) return null;
  const mulai = new Date(tanggalMulai.slice(0, 10)).getTime();
  const sekarang = new Date((tanggalKejadian ?? todayIso()).slice(0, 10)).getTime();
  if (!Number.isFinite(mulai) || !Number.isFinite(sekarang)) return null;
  const hari = Math.floor((sekarang - mulai) / (1000 * 60 * 60 * 24));
  return hari >= 0 ? hari : 0;
}

/** Normalisasi nomor HP ke format internasional tanpa "+" (wa.me). */
export function normalisasiNoHp(noHp: string | null | undefined): string | null {
  if (!noHp) return null;
  let d = noHp.replace(/\D/g, "");
  if (d.startsWith("0")) d = "62" + d.slice(1);
  else if (d.startsWith("8")) d = "62" + d;
  if (d.length < 9 || d.length > 15) return null;
  return d;
}

/** URL wa.me dengan pesan terisi — buka WhatsApp, tinggal 1x tap kirim. */
export function waLink(noHp: string | null | undefined, teks: string): string | null {
  const num = normalisasiNoHp(noHp);
  if (!num) return null;
  return `https://wa.me/${num}?text=${encodeURIComponent(teks)}`;
}

export function getErrMsg(e: unknown, fallback: string): string {
  if (e instanceof Error && e.message) return e.message;
  if (
    typeof e === "object" &&
    e !== null &&
    "message" in e &&
    typeof (e as { message: unknown }).message === "string"
  ) {
    const obj = e as { message: string; details?: string; code?: string };
    return [obj.code, obj.message, obj.details].filter(Boolean).join(" — ");
  }
  return fallback;
}
