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

export function hitungHst(tanggalMulai: string | null | undefined): number | null {
  if (!tanggalMulai) return null;
  const mulai = new Date(tanggalMulai).getTime();
  const sekarang = new Date(todayIso()).getTime();
  if (!Number.isFinite(mulai) || !Number.isFinite(sekarang)) return null;
  const hari = Math.floor((sekarang - mulai) / (1000 * 60 * 60 * 24));
  return hari >= 0 ? hari : 0;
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
