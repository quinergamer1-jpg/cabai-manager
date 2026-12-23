import React, { useState } from "react";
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
            <ActivityIndicator color="#FFFFFF" />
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
    backgroundColor: "#F5F7F5",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: "#E0E0E0",
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: "#1B5E20",
    textAlign: "center",
  },
  subtitle: {
    fontSize: 16,
    color: "#616161",
    textAlign: "center",
    marginTop: 4,
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: "600",
    color: "#212121",
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#BDBDBD",
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 16,
    color: "#212121",
    backgroundColor: "#FAFAFA",
  },
  passwordRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#BDBDBD",
    borderRadius: 10,
    backgroundColor: "#FAFAFA",
    overflow: "hidden",
  },
  passwordInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 16,
    color: "#212121",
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
    color: "#1B5E20",
  },
  error: {
    color: "#C62828",
    fontSize: 14,
    marginTop: 12,
  },
  btn: {
    minHeight: 52,
    backgroundColor: "#2E7D32",
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
  },
  btnDisabled: { opacity: 0.7 },
  btnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  note: {
    fontSize: 13,
    color: "#757575",
    textAlign: "center",
    marginTop: 16,
  },
});
