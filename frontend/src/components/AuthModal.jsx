import { useState } from "react";

export default function AuthModal({ apiBase, barangays = [], onAuthenticated, onClose }) {
  const [roleTab, setRoleTab] = useState("MDRRMO");
  const [barangay, setBarangay] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleVerify = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/auth/verify-pin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pin,
          barangay: roleTab === "BARANGAY" ? barangay : "ALL",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Invalid PIN");
      onAuthenticated({ role: data.role, barangay: data.barangay, pin });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 70,
        background: "rgba(2, 6, 23, 0.78)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <form
        onSubmit={handleVerify}
        style={{
          background: "#0f172a",
          color: "#f8fafc",
          padding: 22,
          borderRadius: 14,
          border: "1px solid #334155",
          width: "100%",
          maxWidth: 360,
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <h3 style={{ margin: 0, fontSize: 17 }}>LGU / Barangay Portal Access</h3>
        <p style={{ margin: 0, fontSize: 12, color: "#94a3b8" }}>
          Enter your authorized PIN to validate reports or plot hazard zones.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
          {["MDRRMO", "BARANGAY"].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleTab(r)}
              style={{
                padding: "8px",
                borderRadius: 8,
                border: "none",
                fontWeight: 600,
                fontSize: 12,
                cursor: "pointer",
                background: roleTab === r ? "#0ea5e9" : "#1e293b",
                color: roleTab === r ? "#fff" : "#94a3b8",
              }}
            >
              {r === "MDRRMO" ? "LGU / MDRRMO" : "Barangay Official"}
            </button>
          ))}
        </div>

        {roleTab === "BARANGAY" && (
          <select
            required
            value={barangay}
            onChange={(e) => setBarangay(e.target.value)}
            style={{ padding: 9, borderRadius: 8, background: "#1e293b", color: "#f8fafc", border: "1px solid #334155" }}
          >
            <option value="" disabled>Select your barangay...</option>
            {barangays.map((b) => (
              <option key={b.osm_id} value={b.name}>{b.name}</option>
            ))}
          </select>
        )}

        <input
          type="password"
          required
          placeholder="Enter Access PIN"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          style={{ padding: 10, borderRadius: 8, background: "#1e293b", color: "#f8fafc", border: "1px solid #334155" }}
        />

        {error && <div style={{ color: "#f87171", fontSize: 12 }}>{error}</div>}

        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            onClick={onClose}
            style={{ flex: 1, padding: 9, borderRadius: 8, border: "none", background: "#334155", color: "#e2e8f0", cursor: "pointer" }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            style={{ flex: 1.4, padding: 9, borderRadius: 8, border: "none", background: "#0ea5e9", color: "#fff", fontWeight: 700, cursor: "pointer" }}
          >
            {loading ? "Verifying..." : "Unlock Portal"}
          </button>
        </div>
      </form>
    </div>
  );
}