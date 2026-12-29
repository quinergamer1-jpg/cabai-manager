// supabase/functions/kirim-foto-telegram/index.ts
// Mengirim foto hasil kamera (auto-stamp) langsung ke Telegram dan mengembalikan telegram_message_id.
// Foto TIDAK disimpan di Supabase (sesuai aturan proyek).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const TELEGRAM_BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method tidak didukung." }, 405);
  }

  if (!TELEGRAM_BOT_TOKEN) {
    return jsonResponse({ ok: false, error: "TELEGRAM_BOT_TOKEN belum dikonfigurasi." }, 500);
  }

  try {
    const body = await req.json();
    const imageBase64: string = body?.imageBase64 ?? "";
    const caption: string = body?.caption ?? "";
    const requestedChatId: string | undefined = body?.chatId;

    if (!imageBase64) {
      return jsonResponse({ ok: false, error: "Data gambar kosong." }, 400);
    }

    let targetChatId = requestedChatId;
    if (!targetChatId) {
      const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
      const { data: chats, error: errChat } = await supabase
        .from("chat_telegram")
        .select("chat_id, peran")
        .eq("aktif", true);

      if (errChat || !chats || chats.length === 0) {
        return jsonResponse(
          { ok: false, error: "Tidak ada chat_id Telegram aktif yang terdaftar." },
          400,
        );
      }
      // Utamakan chat peran 'bukti' (grup Bukti Lapangan); fallback pengelola, lalu chat pertama
      const target =
        chats.find((c) => c.peran === "bukti") ??
        chats.find((c) => c.peran === "pengelola") ??
        chats[0];
      targetChatId = String(target.chat_id);
    }

    // Konversi data URL / base64 menjadi Blob
    const base64Clean = imageBase64.includes(",") ? imageBase64.split(",")[1] : imageBase64;
    const binaryStr = atob(base64Clean);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    // Deteksi mime dari prefix dataURL (png/jpeg), fallback jpeg
    let mime = "image/jpeg";
    if (imageBase64.startsWith("data:image/png")) mime = "image/png";
    else if (imageBase64.startsWith("data:image/webp")) mime = "image/webp";
    const blob = new Blob([bytes], { type: mime });

    const formData = new FormData();
    formData.append("chat_id", targetChatId);
    const ext = mime === "image/png" ? "bukti.png" : mime === "image/webp" ? "bukti.webp" : "bukti.jpg";
    formData.append("photo", blob, ext);
    if (caption) {
      formData.append("caption", caption.slice(0, 1024));
    }

    const tgRes = await fetch(
      `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendPhoto`,
      { method: "POST", body: formData },
    );
    const tgJson = await tgRes.json();

    if (!tgRes.ok || !tgJson?.ok) {
      return jsonResponse(
        {
          ok: false,
          error: tgJson?.description ?? "Gagal mengirim foto ke Telegram.",
        },
        502,
      );
    }

    const messageId = String(tgJson.result?.message_id ?? "");
    return jsonResponse({ ok: true, message_id: messageId, chat_id: targetChatId });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Kesalahan tidak diketahui.";
    return jsonResponse({ ok: false, error: msg }, 500);
  }
});
