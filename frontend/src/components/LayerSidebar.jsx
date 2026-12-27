import { useEffect, useState } from "react";

const LAYER_COLORS = {
  boundaries: "#0ea5e9",
  localizedHazards: "#f97316",
  naturalFeatures: "#eab308",
  infrastructure: "#2563eb",
  telemetry: "#10b981",
  reports: "#ec4899",
};

export default function LayerSidebar({
  layers,
  setLayers,
  basemap,
  setBasemap,
  barangays,
  onSelectBarangay,
  onResetView,
  onStartReportPin,
  onStartHazardPin,
  onOpenPortal,
  onEvacuateGPS,
  evacuating = false,
  authSession,
  onLogout,
  pendingReportCount = 0,
  apiBase,
  criticalCount,
}) {
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  const [isOpen, setIsOpen] = useState(() => window.innerWidth >= 768);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const toggleLayer = (key) =>
    setLayers((prev) => ({
      ...prev,
      [key]: { ...prev[key], visible: !prev[key].visible },
    }));

  const setOpacity = (key, opacity) =>
    setLayers((prev) => ({
      ...prev,
      [key]: { ...prev[key], opacity: parseFloat(opacity) },
    }));

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        style={{
          position: "absolute",
          top: 12,
          left: 12,
          zIndex: 20,
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "10px 14px",
          background: "rgba(15, 23, 42, 0.9)",
          backdropFilter: "blur(10px)",
          color: "#f8fafc",
          border: "1px solid rgba(148, 163, 184, 0.25)",
          borderRadius: 999,
          fontFamily: "system-ui, -apple-system, sans-serif",
          fontSize: 13,
          fontWeight: 600,
          cursor: "pointer",
          boxShadow: "0 4px 16px rgba(0, 0, 0, 0.3)",
        }}
      >
        <span>☰ Layers & Tools</span>
        {(criticalCount > 0 || pendingReportCount > 0) && (
          <span
            style={{
              background: criticalCount > 0 ? "#dc2626" : "#f59e0b",
              color: "#fff",
              fontSize: 11,
              padding: "2px 6px",
              borderRadius: 999,
            }}
          >
            {criticalCount > 0 ? criticalCount : pendingReportCount}
          </span>
        )}
      </button>
    );
  }

  return (
    <aside
      style={{
        position: "absolute",
        top: 12,
        left: 12,
        zIndex: 20,
        width: isMobile ? "calc(100vw - 24px)" : 304,
        maxWidth: 325,
        maxHeight: isMobile ? "82vh" : "93vh",
        overflowY: "auto",
        background: "rgba(15, 23, 42, 0.9)",
        backdropFilter: "blur(12px)",
        color: "#f8fafc",
        padding: 16,
        borderRadius: 14,
        border: "1px solid rgba(148, 163, 184, 0.2)",
        fontFamily: "system-ui, -apple-system, sans-serif",
        boxShadow: "0 12px 32px rgba(0, 0, 0, 0.4)",
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, letterSpacing: "-0.01em" }}>
            Tanggulan DRR
          </h2>
          <p style={{ margin: "2px 0 0", fontSize: 11.5, color: "#94a3b8" }}>
            Pio Duran, Albay • Hazard & Telemetry
          </p>
        </div>

        <div style={{ display: "flex", gap: 6 }}>
          <button
            onClick={onResetView}
            style={{
              fontSize: 11.5,
              padding: "5px 8px",
              background: "rgba(51, 65, 85, 0.8)",
              color: "#e2e8f0",
              border: "1px solid rgba(148, 163, 184, 0.2)",
              borderRadius: 6,
              cursor: "pointer",
            }}
          >
            Reset
          </button>
          <button
            onClick={() => setIsOpen(false)}
            style={{
              fontSize: 13,
              padding: "4px 9px",
              background: "rgba(51, 65, 85, 0.8)",
              color: "#e2e8f0",
              border: "1px solid rgba(148, 163, 184, 0.2)",
              borderRadius: 6,
              cursor: "pointer",
            }}
          >
            ✕
          </button>
        </div>
      </div>

      {/* Authorized Session Pill */}
      {authSession && (
        <div
          style={{
            marginTop: 10,
            padding: "6px 10px",
            borderRadius: 8,
            background: "rgba(16, 185, 129, 0.14)",
            border: "1px solid rgba(16, 185, 129, 0.35)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 11.5,
            color: "#34d399",
          }}
        >
          <span>
            Unlocked: <b>{authSession.role === "MDRRMO" ? "LGU MDRRMO" : `Brgy. ${authSession.barangay}`}</b>
          </span>
          <button
            onClick={onLogout}
            style={{
              background: "transparent",
              border: "none",
              color: "#94a3b8",
              fontSize: 11,
              cursor: "pointer",
              textDecoration: "underline",
            }}
          >
            Lock
          </button>
        </div>
      )}

      {/* Critical Alert Banner */}
      {criticalCount > 0 && (
        <div
          style={{
            background: "rgba(220, 38, 38, 0.9)",
            border: "1px solid #f87171",
            padding: "8px 10px",
            borderRadius: 8,
            fontSize: 12,
            fontWeight: 600,
            marginTop: 10,
          }}
        >
          ⚠ {criticalCount} station(s) at CRITICAL threshold
        </div>
      )}

      {/* Emergency Evacuation Route CTA */}
      <button
        onClick={() => {
          onEvacuateGPS();
          if (isMobile) setIsOpen(false);
        }}
        disabled={evacuating}
        style={{
          width: "100%",
          marginTop: 12,
          padding: "10px 12px",
          background: "linear-gradient(135deg, #059669, #10b981)",
          color: "#fff",
          border: "none",
          borderRadius: 9,
          fontSize: 12.5,
          fontWeight: 700,
          cursor: "pointer",
          boxShadow: "0 4px 12px rgba(16, 185, 129, 0.3)",
        }}
      >
        {evacuating ? "Computing Safe Route..." : "Find Safe Evacuation Route (GPS)"}
      </button>

      {/* Basemap Switcher */}
      <div style={{ marginTop: 12 }}>
        <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "#94a3b8", marginBottom: 6 }}>
          Basemap
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            gap: 4,
            background: "rgba(30, 41, 59, 0.7)",
            padding: 4,
            borderRadius: 8,
            border: "1px solid rgba(51, 65, 85, 0.7)",
          }}
        >
          {[
            { id: "street", label: "Light" },
            { id: "night", label: "Night" },
            { id: "satellite", label: "Satellite" },
          ].map((mode) => (
            <button
              key={mode.id}
              onClick={() => setBasemap(mode.id)}
              style={{
                padding: "6px 6px",
                borderRadius: 6,
                border: "none",
                fontSize: 11.5,
                fontWeight: 600,
                cursor: "pointer",
                background: basemap === mode.id ? "#0ea5e9" : "transparent",
                color: basemap === mode.id ? "#ffffff" : "#94a3b8",
              }}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {/* Barangay Quick Jump */}
      <div style={{ marginTop: 12 }}>
        <label style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "#94a3b8", display: "block", marginBottom: 6 }}>
          Zoom to Barangay
        </label>
        <select
          onChange={(e) => {
            onSelectBarangay(e.target.value);
            if (isMobile) setIsOpen(false);
          }}
          defaultValue=""
          style={{
            width: "100%",
            padding: "8px 10px",
            borderRadius: 8,
            background: "#1e293b",
            color: "#f8fafc",
            border: "1px solid #334155",
            fontSize: 13,
            outline: "none",
          }}
        >
          <option value="" disabled>
            Select a barangay...
          </option>
          {barangays.map((b) => (
            <option key={b.osm_id} value={b.osm_id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      {/* Layer Toggles */}
      <div style={{ marginTop: 12 }}>
        <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "#94a3b8", marginBottom: 7 }}>
          Map Layers
        </div>
        {Object.entries(layers).map(([key, cfg]) => (
          <div
            key={key}
            style={{
              marginBottom: 7,
              padding: "7px 10px",
              borderRadius: 8,
              background: "rgba(30, 41, 59, 0.65)",
              border: "1px solid rgba(51, 65, 85, 0.7)",
            }}
          >
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={cfg.visible}
                onChange={() => toggleLayer(key)}
                style={{ accentColor: LAYER_COLORS[key] || "#0ea5e9" }}
              />
              <span
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: "50%",
                  background: LAYER_COLORS[key] || "#94a3b8",
                  flexShrink: 0,
                }}
              />
              <span style={{ flex: 1 }}>{cfg.label}</span>
            </label>
            {cfg.visible && cfg.hasOpacity && (
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 5 }}>
                <span style={{ fontSize: 10.5, color: "#94a3b8" }}>Opacity</span>
                <input
                  type="range"
                  min="0.1"
                  max="1"
                  step="0.05"
                  value={cfg.opacity}
                  onChange={(e) => setOpacity(key, e.target.value)}
                  style={{ flex: 1, accentColor: LAYER_COLORS[key] || "#0ea5e9" }}
                />
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Primary Actions */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
        <button
          onClick={() => {
            onStartReportPin();
            if (isMobile) setIsOpen(false);
          }}
          style={{
            padding: "9px 12px",
            background: "linear-gradient(135deg, #0284c7, #0ea5e9)",
            color: "#fff",
            border: "none",
            borderRadius: 8,
            fontSize: 12.5,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          + Submit Ground-Truth Report
        </button>

        <button
          onClick={() => {
            onStartHazardPin();
            if (isMobile) setIsOpen(false);
          }}
          style={{
            padding: "9px 12px",
            background: "linear-gradient(135deg, #c2410c, #f97316)",
            color: "#fff",
            border: "none",
            borderRadius: 8,
            fontSize: 12.5,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          {authSession ? "+ Plot Localized Hazard Zone" : "🔒 Plot Localized Hazard Zone"}
        </button>

        <button
          onClick={() => {
            onOpenPortal();
            if (isMobile) setIsOpen(false);
          }}
          style={{
            padding: "9px 12px",
            background: "rgba(30, 41, 59, 0.95)",
            color: "#f8fafc",
            border: "1px solid #38bdf8",
            borderRadius: 8,
            fontSize: 12.5,
            fontWeight: 700,
            cursor: "pointer",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            gap: 8,
          }}
        >
          <span>{authSession ? "Management Portal" : "🔒 Management Portal"}</span>
          {pendingReportCount > 0 && (
            <span
              style={{
                background: "#f59e0b",
                color: "#0f172a",
                fontSize: 11,
                fontWeight: 800,
                padding: "1px 7px",
                borderRadius: 999,
              }}
            >
              {pendingReportCount}
            </span>
          )}
        </button>

        <div style={{ display: "flex", gap: 8 }}>
          <a
            href={`${apiBase}/api/reports/export.csv`}
            style={{
              flex: 1,
              textAlign: "center",
              padding: "7px",
              background: "rgba(51, 65, 85, 0.85)",
              color: "#e2e8f0",
              border: "1px solid rgba(148, 163, 184, 0.2)",
              borderRadius: 8,
              fontSize: 11.5,
              fontWeight: 500,
              textDecoration: "none",
            }}
          >
            Export CSV
          </a>
          <button
            onClick={() => window.print()}
            style={{
              flex: 1,
              padding: "7px",
              background: "rgba(51, 65, 85, 0.85)",
              color: "#e2e8f0",
              border: "1px solid rgba(148, 163, 184, 0.2)",
              borderRadius: 8,
              fontSize: 11.5,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Print / PDF
          </button>
        </div>
      </div>
    </aside>
  );
}