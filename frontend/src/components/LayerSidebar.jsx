export default function LayerSidebar({
  layers,
  setLayers,
  barangays,
  onSelectBarangay,
  onResetView,
  onOpenReportModal,
  apiBase,
  criticalCount,
}) {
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

  return (
    <aside
      style={{
        position: "absolute",
        top: 12,
        left: 12,
        zIndex: 10,
        width: 290,
        maxHeight: "92vh",
        overflowY: "auto",
        background: "rgba(15, 23, 42, 0.92)",
        color: "#f8fafc",
        padding: 16,
        borderRadius: 10,
        fontFamily: "system-ui, sans-serif",
        boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>Tanggulan DRR</h2>
        <button
          onClick={onResetView}
          style={{ fontSize: 12, padding: "4px 8px", cursor: "pointer" }}
        >
          Reset View
        </button>
      </div>
      <p style={{ margin: "4px 0 12px", fontSize: 12, color: "#94a3b8" }}>
        Pio Duran, Albay — Hazard & Telemetry
      </p>

      {criticalCount > 0 && (
        <div
          style={{
            background: "#dc2626",
            padding: "8px 10px",
            borderRadius: 6,
            fontSize: 12,
            fontWeight: 600,
            marginBottom: 12,
          }}
        >
          ALERT: {criticalCount} station(s) at CRITICAL threshold
        </div>
      )}

      {/* Barangay Search / Zoom */}
      <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>
        Zoom to Barangay
      </label>
      <select
        onChange={(e) => onSelectBarangay(e.target.value)}
        defaultValue=""
        style={{ width: "100%", padding: 6, borderRadius: 6, marginBottom: 14 }}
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

      {/* Layer Toggles & Opacity */}
      <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>Map Layers</div>
      {Object.entries(layers).map(([key, cfg]) => (
        <div key={key} style={{ marginBottom: 10, paddingBottom: 8, borderBottom: "1px solid #334155" }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
            <input type="checkbox" checked={cfg.visible} onChange={() => toggleLayer(key)} />
            <span>{cfg.label}</span>
          </label>
          {cfg.visible && cfg.hasOpacity && (
            <input
              type="range"
              min="0.1"
              max="1"
              step="0.05"
              value={cfg.opacity}
              onChange={(e) => setOpacity(key, e.target.value)}
              style={{ width: "100%", marginTop: 4 }}
            />
          )}
        </div>
      ))}

      {/* Field Reporting & Export Actions */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
        <button
          onClick={onOpenReportModal}
          style={{
            padding: "9px 12px",
            background: "#0ea5e9",
            color: "#fff",
            border: "none",
            borderRadius: 6,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          + Submit Field Report
        </button>
        <div style={{ display: "flex", gap: 8 }}>
          <a
            href={`${apiBase}/api/reports/export.csv`}
            style={{
              flex: 1,
              textAlign: "center",
              padding: "7px 8px",
              background: "#334155",
              color: "#fff",
              borderRadius: 6,
              fontSize: 12,
              textDecoration: "none",
            }}
          >
            Export CSV
          </a>
          <button
            onClick={() => window.print()}
            style={{
              flex: 1,
              padding: "7px 8px",
              background: "#334155",
              color: "#fff",
              border: "none",
              borderRadius: 6,
              fontSize: 12,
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