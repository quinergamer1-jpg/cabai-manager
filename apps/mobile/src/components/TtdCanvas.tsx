import React, { useRef } from "react";
import { Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { warna } from "../lib/tema";

interface TtdCanvasProps {
  onChangeSignature: (dataUrl: string | null) => void;
}

/**
 * Canvas tanda tangan sederhana untuk pekerja (Web/PWA).
 * Di native (Android/iOS) menampilkan info agar tetap mengisi nama/paraf.
 */
export function TtdCanvas({ onChangeSignature }: TtdCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  if (Platform.OS !== "web") {
    return (
      <Text style={styles.muted}>
        Tanda tangan layar sentuh tersedia di versi Web/PWA; silakan isi nama/paraf di atas.
      </Text>
    );
  }

  function getPos(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    drawingRef.current = true;
    const { x, y } = getPos(e);
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = warna.hijauGelap;
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function onPointerUp() {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (canvasRef.current) {
      onChangeSignature(canvasRef.current.toDataURL("image/png"));
    }
  }

  function bersihkan() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    onChangeSignature(null);
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text style={styles.label}>Tanda Tangan Pekerja (TTD):</Text>
        <TouchableOpacity onPress={bersihkan}>
          <Text style={styles.clearText}>Hapus TTD</Text>
        </TouchableOpacity>
      </View>
      <canvas
        ref={canvasRef}
        width={300}
        height={110}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        style={{
          width: "100%",
          height: 110,
          border: `1px dashed ${warna.abu_9CA3AF}`,
          borderRadius: 8,
          backgroundColor: warna.abu_F9FAFB,
          touchAction: "none",
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 8 },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  label: { fontSize: 12, fontWeight: "600", color: warna.abu_374151 },
  clearText: { fontSize: 12, fontWeight: "700", color: warna.merah },
  muted: { fontSize: 12, color: warna.abu_6B7280, marginTop: 6 },
});
