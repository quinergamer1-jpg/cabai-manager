import React, { useState } from "react";
import { warna } from "../lib/tema";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../lib/supabase";

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [lihatSandi, setLihatSandi] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin() {
    setError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Email dan kata sandi wajib diisi.");
      return;
    }

    setLoading(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });
      if (authError) {
        setError(`Gagal masuk: ${authError.message}`);
      }
    } catch (err) {
      const pesan = err instanceof Error ? err.message : String(err);
      setError(`Gagal terhubung ke server: ${pesan}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.card}>
        <Text style={styles.title}>Cabai Manager</Text>
        <Text style={styles.subtitle}>Masuk sebagai Pengelola</Text>

        <Text style={styles.label}>Email</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          placeholder="contoh@email.com"
          autoCapitalize="none"
          keyboardType="email-address"
          returnKeyType="next"
          editable={!loading}
        />

        <Text style={styles.label}>Kata sandi</Text>
        <View style={styles.passwordRow}>
          <TextInput
            style={styles.passwordInput}
            value={password}
            onChangeText={setPassword}
            placeholder="Masukkan kata sandi"
            secureTextEntry={!lihatSandi}
            returnKeyType="done"
            onSubmitEditing={handleLogin}
            editable={!loading}
          />
          <TouchableOpacity
            style={styles.toggleBtn}
            onPress={() => setLihatSandi((prev) => !prev)}
            disabled={loading}
          >
            <Text style={styles.toggleText}>{lihatSandi ? "Tutup" : "Lihat"}</Text>
          </TouchableOpacity>
        </View>

        {error ? (
          <Text style={styles.error} selectable>
            {error}
          </Text>
        ) : null}

        <TouchableOpacity
          style={[styles.btn, loading && styles.btnDisabled]}
          onPress={handleLogin}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color={warna.putih} />
          ) : (
            <Text style={styles.btnText}>Masuk</Text>
          )}
        </TouchableOpacity>

        <Text style={styles.note}>
          Investor tidak perlu masuk. Gunakan tautan baca-saja dari Pengelola.
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: warna.latar,
    justifyContent: "center",
    padding: 20,
  },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: warna.garis,
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: warna.hijauTua,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 16,
    color: warna.teksPudar,
    textAlign: "center",
    marginTop: 4,
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: "600",
    color: warna.teks,
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 16,
    color: warna.teks,
    backgroundColor: warna.abu_FAFAFA,
  },
  passwordRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    borderRadius: 10,
    backgroundColor: warna.abu_FAFAFA,
    overflow: "hidden",
  },
  passwordInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 16,
    color: warna.teks,
  },
  toggleBtn: {
    minHeight: 48,
    paddingHorizontal: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  toggleText: {
    fontSize: 14,
    fontWeight: "600",
    color: warna.hijauTua,
  },
  error: {
    color: warna.merah,
    fontSize: 14,
    marginTop: 12,
  },
  btn: {
    minHeight: 52,
    backgroundColor: warna.hijau,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
  },
  btnDisabled: { backgroundColor: warna.nonaktif },
  btnText: { color: warna.putih, fontSize: 16, fontWeight: "700" },
  note: {
    fontSize: 13,
    color: warna.teksPudar2,
    textAlign: "center",
    marginTop: 16,
  },
});
