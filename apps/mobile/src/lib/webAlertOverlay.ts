import { Alert, Platform, type AlertButton } from "react-native";

let dipasang = false;

/** Ganti Alert.alert React Native Web yang no-op dengan dialog overlay aplikasi. */
export function pasangDialogWeb(): void {
  if (dipasang || Platform.OS !== "web" || typeof document === "undefined") return;
  dipasang = true;

  const alertWeb = Alert as typeof Alert & {
    alert: (title?: string | null, message?: string | null, buttons?: AlertButton[], options?: unknown) => void;
  };
  alertWeb.alert = (title, message, buttons) => {
    document.getElementById("cabai-alert-overlay")?.remove();

    const backdrop = document.createElement("div");
    backdrop.id = "cabai-alert-overlay";
    backdrop.setAttribute("role", "presentation");
    Object.assign(backdrop.style, {
      position: "fixed",
      inset: "0",
      zIndex: "2147483000",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "20px",
      background: "rgba(12, 24, 16, 0.58)",
      boxSizing: "border-box",
    });

    const card = document.createElement("section");
    card.setAttribute("role", "alertdialog");
    card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-label", title ?? "Pemberitahuan");
    Object.assign(card.style, {
      width: "min(100%, 440px)",
      maxHeight: "min(80vh, 640px)",
      overflowY: "auto",
      padding: "22px",
      borderRadius: "16px",
      background: "#ffffff",
      color: "#17351f",
      boxShadow: "0 18px 60px rgba(0,0,0,.28)",
      fontFamily: "system-ui, sans-serif",
    });

    const heading = document.createElement("h2");
    heading.textContent = title ?? "Pemberitahuan";
    Object.assign(heading.style, { margin: "0 0 10px", fontSize: "20px", lineHeight: "1.35" });
    card.appendChild(heading);

    if (message) {
      const body = document.createElement("p");
      body.textContent = message ?? "";
      Object.assign(body.style, { margin: "0", whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: "1.5" });
      card.appendChild(body);
    }

    const actions = buttons?.length ? buttons : [{ text: "Tutup" }];
    const row = document.createElement("div");
    Object.assign(row.style, { display: "flex", justifyContent: "flex-end", gap: "8px", flexWrap: "wrap", marginTop: "20px" });
    const close = () => backdrop.remove();
    for (const action of actions) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = action.text ?? "Lanjutkan";
      Object.assign(button.style, {
        minHeight: "42px",
        padding: "8px 16px",
        border: action.style === "cancel" ? "1px solid #b8c5ba" : "1px solid #1b5e20",
        borderRadius: "9px",
        background: action.style === "cancel" ? "#f2f5f2" : "#1b5e20",
        color: action.style === "cancel" ? "#17351f" : "#ffffff",
        fontSize: "15px",
        fontWeight: "700",
        cursor: "pointer",
      });
      button.addEventListener("click", () => {
        close();
        action.onPress?.();
      });
      row.appendChild(button);
    }
    card.appendChild(row);
    backdrop.appendChild(card);
    document.body.appendChild(backdrop);
    row.querySelector("button")?.focus();
  };
}
