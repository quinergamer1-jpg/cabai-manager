// apps/mobile/src/lib/siklusAktif.ts
// Menyimpan ID siklus aktif yang sedang dipilih user (sinkron antar tab).

import { supabase } from "./supabase";

const STORAGE_KEY = "cabai_siklus_aktif_id";
let memorySiklusId: string | null = null;

export function getStoredSiklusId(): string | null {
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage.getItem(STORAGE_KEY) ?? memorySiklusId;
  }
  return memorySiklusId;
}

export function setStoredSiklusId(id: string | null): void {
  memorySiklusId = id;
  if (typeof window !== "undefined" && window.localStorage) {
    if (id) {
      window.localStorage.setItem(STORAGE_KEY, id);
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  }
}

/**
 * Mengambil siklus aktif yang dipilih user, atau fallback ke siklus aktif terbaru.
 */
export async function fetchSiklusAktif<T extends { id: string }>(
  selectCols = "id, nama",
): Promise<T | null> {
  const storedId = getStoredSiklusId();
  if (storedId) {
    const { data, error } = await supabase
      .from("siklus")
      .select(selectCols)
      .eq("id", storedId)
      .is("ditutup_at", null)
      .limit(1);
    if (error) throw error;
    if (data && data.length > 0) {
      return data[0] as unknown as T;
    }
  }

  const { data: defList, error: errDefault } = await supabase
    .from("siklus")
    .select(selectCols)
    .eq("is_default", true)
    .is("ditutup_at", null)
    .limit(1);
  if (errDefault) throw errDefault;

  if (defList && defList.length > 0) {
    const defPicked = defList[0] as unknown as T;
    setStoredSiklusId(defPicked.id);
    return defPicked;
  }

  const { data: latest, error: errLatest } = await supabase
    .from("siklus")
    .select(selectCols)
    .is("ditutup_at", null)
    .order("created_at", { ascending: false })
    .limit(1);
  if (errLatest) throw errLatest;

  const picked = (latest?.[0] as unknown as T) ?? null;
  if (picked) setStoredSiklusId(picked.id);
  return picked;
}

/**
 * Menetapkan satu siklus sebagai default lintas perangkat (DB).
 */
export async function setDefaultSiklus(siklusId: string): Promise<void> {
  await supabase.from("siklus").update({ is_default: false }).neq("id", siklusId);
  await supabase.from("siklus").update({ is_default: true }).eq("id", siklusId);
  setStoredSiklusId(siklusId);
}
