export default function BottomInfoPanel({ info, evacuationRoute, onClearRoute, onClose }) {
  if (!info && !evacuationRoute) return null;

  return (
    <div
      style={{
        position: "absolute",
        bottom: 14,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 30,
        width: "calc(100vw - 28px)",
        maxWidth: 680,
        background: "rgba(15, 23, 42, 0.94)",
        backdropFilter: "blur(12px)",
        color: "#f8fafc",
        borderRadius: 14,
        border: "1px solid rgba(148, 163, 184, 0.25)",
        padding: "14px 18px",
        boxShadow: "0 14px 36px rgba(0, 0, 0, 0.5)",
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Active Evacuation Route Banner */}
      {evacuationRoute && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            paddingBottom: info ? 10 : 0,
            marginBottom: info ? 10 : 0,
            borderBottom: info ? "1px solid #334155" : "none",
          }}
        >
          <div>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 800,
                padding: "2px 8px",
                borderRadius: 999,
                background: evacuationRoute.hazard_intersections === 0 ? "rgba(16,185,129,0.2)" : "rgba(245,158,11,0.2)",
                color: evacuationRoute.hazard_intersections === 0 ? "#34d399" : "#fbbf24",
              }}
            >
              {evacuationRoute.safety_status}
            </span>
            <div style={{ fontSize: 14.5, fontWeight: 700, marginTop: 4 }}>
              Evacuate to: {evacuationRoute.destination_name}
            </div>
            <div style={{ fontSize: 12, color: "#94a3b8" }}>
              {evacuationRoute.distance_km} km • ~{evacuationRoute.duration_min} min drive (avoiding mapped high-risk zones)
            </div>
          </div>
          <button
            onClick={onClearRoute}
            style={{
              padding: "6px 12px",
              borderRadius: 8,
              border: "none",
              background: "#334155",
              color: "#e2e8f0",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Clear Route
          </button>
        </div>
      )}

      {/* Barangay or Natural Feature Public Data */}
      {info && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 10.5, textTransform: "uppercase", color: "#38bdf8", fontWeight: 700 }}>
              {info.type === "barangay" ? "Barangay Public Profile" : `${info.category} • ${info.sub_type}`}
            </div>
            <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>{info.name}</div>

            {info.type === "barangay" ? (
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginTop: 8, fontSize: 12.5, color: "#cbd5e1" }}>
                <span><b>Population:</b> {info.population_2020 ? info.population_2020.toLocaleString() : "N/A"}</span>
                <span><b>Area:</b> {info.area_sqkm} km²</span>
                <span><b>Topography:</b> {info.terrain_type} ({info.elevation_range})</span>
                <span><b>Active Hazards:</b> {info.hazard_count}</span>
              </div>
            ) : (
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginTop: 6, fontSize: 12.5, color: "#cbd5e1" }}>
                {info.length_km && <span><b>Length:</b> {info.length_km} km</span>}
                {info.elevation_m && <span><b>Elevation:</b> {info.elevation_m} m ASL</span>}
                <span>Pio Duran, Albay</span>
              </div>
            )}

            {info.notes && <p style={{ margin: "6px 0 0", fontSize: 12, color: "#94a3b8" }}>{info.notes}</p>}
          </div>

          <button
            onClick={onClose}
            style={{
              background: "rgba(51, 65, 85, 0.7)",
              color: "#cbd5e1",
              border: "none",
              borderRadius: 6,
              padding: "4px 9px",
              cursor: "pointer",
            }}
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}