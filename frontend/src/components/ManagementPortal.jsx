import { useMemo, useState } from "react";
import { HAZARD_META, HazardIcon } from "./HazardIcons";

const STATUS_BADGE = {
    VERIFIED: { bg: "rgba(16, 185, 129, 0.2)", color: "#34d399" },
    DISMISSED: { bg: "rgba(100, 116, 139, 0.25)", color: "#94a3b8" },
    PENDING: { bg: "rgba(245, 158, 11, 0.2)", color: "#fbbf24" },
};

export default function ManagementPortal({
    barangays = [],
    reports,
    hazards,
    apiBase,
    onClose,
    onValidateReport,
    onFocusLocation,
    onFocusBarangay,
}) {
    const [selectedBarangay, setSelectedBarangay] = useState("ALL");
    const [selectedStatus, setSelectedStatus] = useState("ALL");
    const [selectedHazard, setSelectedHazard] = useState("ALL");

    const reportItems = useMemo(() => reports?.features || [], [reports]);
    const hazardItems = useMemo(() => hazards?.features || [], [hazards]);

    const stats = useMemo(() => {
        const pending = reportItems.filter((r) => r.properties.validation_status === "PENDING").length;
        const verified = reportItems.filter((r) => r.properties.validation_status === "VERIFIED").length;
        return {
            totalReports: reportItems.length,
            pending,
            verified,
            totalHazards: hazardItems.length,
        };
    }, [reportItems, hazardItems]);

    const filteredReports = useMemo(() => {
        return reportItems
            .filter((r) => {
                const p = r.properties;
                if (selectedBarangay !== "ALL" && (p.barangay || "").toLowerCase() !== selectedBarangay.toLowerCase()) {
                    return false;
                }
                if (selectedStatus !== "ALL" && p.validation_status !== selectedStatus) return false;
                if (selectedHazard !== "ALL" && p.hazard_type !== selectedHazard) return false;
                return true;
            })
            .sort((a, b) => new Date(b.properties.created_at) - new Date(a.properties.created_at));
    }, [reportItems, selectedBarangay, selectedStatus, selectedHazard]);

    const filteredHazards = useMemo(() => {
        return hazardItems.filter((h) => {
            const p = h.properties;
            if (selectedBarangay !== "ALL" && (p.barangay || "").toLowerCase() !== selectedBarangay.toLowerCase()) {
                return false;
            }
            if (selectedHazard !== "ALL" && p.hazard_type !== selectedHazard) return false;
            return true;
        });
    }, [hazardItems, selectedBarangay, selectedHazard]);

    return (
        <div
            style={{
                position: "fixed",
                inset: 0,
                zIndex: 60,
                background: "rgba(2, 6, 23, 0.82)",
                backdropFilter: "blur(8px)",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                padding: 14,
                fontFamily: "system-ui, -apple-system, sans-serif",
            }}
        >
            <div
                style={{
                    width: "100%",
                    maxWidth: 1020,
                    height: "90vh",
                    background: "#0f172a",
                    color: "#f8fafc",
                    borderRadius: 16,
                    border: "1px solid rgba(148, 163, 184, 0.25)",
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                    boxShadow: "0 24px 60px rgba(0, 0, 0, 0.6)",
                }}
            >
                {/* Portal Header */}
                <div
                    style={{
                        padding: "16px 20px",
                        borderBottom: "1px solid #1e293b",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 12,
                        flexWrap: "wrap",
                    }}
                >
                    <div>
                        <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700 }}>
                            Tanggulan DRR Management Portal
                        </h2>
                        <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "#94a3b8" }}>
                            Barangay-level incident validation, localized hazard plots & map triage
                        </p>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                        <a
                            href={`${apiBase}/api/reports/export.csv`}
                            style={{
                                padding: "8px 12px",
                                background: "#1e293b",
                                color: "#e2e8f0",
                                border: "1px solid #334155",
                                borderRadius: 8,
                                fontSize: 12.5,
                                fontWeight: 600,
                                textDecoration: "none",
                            }}
                        >
                            Export CSV
                        </a>
                        <button
                            onClick={onClose}
                            style={{
                                padding: "8px 14px",
                                background: "#0ea5e9",
                                color: "#fff",
                                border: "none",
                                borderRadius: 8,
                                fontSize: 12.5,
                                fontWeight: 700,
                                cursor: "pointer",
                            }}
                        >
                            Back to Map
                        </button>
                    </div>
                </div>

                {/* KPI Cards */}
                <div
                    style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                        gap: 10,
                        padding: "14px 20px",
                        borderBottom: "1px solid #1e293b",
                    }}
                >
                    {[
                        { label: "Total Reports", value: stats.totalReports, accent: "#38bdf8" },
                        { label: "Pending Validation", value: stats.pending, accent: "#fbbf24" },
                        { label: "Verified Incidents", value: stats.verified, accent: "#34d399" },
                        { label: "Localized Hazard Zones", value: stats.totalHazards, accent: "#fb923c" },
                    ].map((kpi) => (
                        <div
                            key={kpi.label}
                            style={{
                                background: "#1e293b",
                                padding: "10px 14px",
                                borderRadius: 10,
                                borderLeft: `3px solid ${kpi.accent}`,
                            }}
                        >
                            <div style={{ fontSize: 11, color: "#94a3b8", textTransform: "uppercase", fontWeight: 600 }}>
                                {kpi.label}
                            </div>
                            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2 }}>{kpi.value}</div>
                        </div>
                    ))}
                </div>

                {/* Filter Bar */}
                <div
                    style={{
                        padding: "12px 20px",
                        borderBottom: "1px solid #1e293b",
                        display: "flex",
                        gap: 10,
                        flexWrap: "wrap",
                        alignItems: "center",
                    }}
                >
                    <select
                        value={selectedBarangay}
                        onChange={(e) => setSelectedBarangay(e.target.value)}
                        style={{
                            padding: "8px 10px",
                            borderRadius: 8,
                            background: "#1e293b",
                            color: "#f8fafc",
                            border: "1px solid #334155",
                            fontSize: 13,
                            minWidth: 190,
                        }}
                    >
                        <option value="ALL">All Barangays ({barangays.length})</option>
                        {barangays.map((b) => (
                            <option key={b.osm_id} value={b.name}>
                                {b.name}
                            </option>
                        ))}
                    </select>

                    <select
                        value={selectedStatus}
                        onChange={(e) => setSelectedStatus(e.target.value)}
                        style={{
                            padding: "8px 10px",
                            borderRadius: 8,
                            background: "#1e293b",
                            color: "#f8fafc",
                            border: "1px solid #334155",
                            fontSize: 13,
                        }}
                    >
                        <option value="ALL">All Statuses</option>
                        <option value="PENDING">Pending</option>
                        <option value="VERIFIED">Verified</option>
                        <option value="DISMISSED">Dismissed</option>
                    </select>

                    <select
                        value={selectedHazard}
                        onChange={(e) => setSelectedHazard(e.target.value)}
                        style={{
                            padding: "8px 10px",
                            borderRadius: 8,
                            background: "#1e293b",
                            color: "#f8fafc",
                            border: "1px solid #334155",
                            fontSize: 13,
                        }}
                    >
                        <option value="ALL">All Hazard Types</option>
                        {Object.entries(HAZARD_META).map(([key, meta]) => (
                            <option key={key} value={key}>
                                {meta.label}
                            </option>
                        ))}
                    </select>

                    {selectedBarangay !== "ALL" && (
                        <button
                            onClick={() => {
                                onFocusBarangay(selectedBarangay);
                                onClose();
                            }}
                            style={{
                                padding: "8px 12px",
                                borderRadius: 8,
                                border: "1px solid #0ea5e9",
                                background: "rgba(14, 165, 233, 0.16)",
                                color: "#38bdf8",
                                fontSize: 12.5,
                                fontWeight: 600,
                                cursor: "pointer",
                            }}
                        >
                            Zoom Map to Brgy. {selectedBarangay}
                        </button>
                    )}
                </div>

                {/* Scrollable Content: Field Reports + Localized Hazard Plots */}
                <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px", display: "grid", gap: 18 }}>
                    {/* Section 1: Ground-Truth Reports */}
                    <div>
                        <h3 style={{ margin: "0 0 10px", fontSize: 14, color: "#cbd5e1", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                            Ground-Truth Field Reports ({filteredReports.length})
                        </h3>
                        {filteredReports.length === 0 ? (
                            <div style={{ padding: 20, background: "#1e293b", borderRadius: 10, color: "#94a3b8", fontSize: 13 }}>
                                No reports match the selected barangay/filters.
                            </div>
                        ) : (
                            <div style={{ display: "grid", gap: 10 }}>
                                {filteredReports.map((feat) => {
                                    const p = feat.properties;
                                    const [lon, lat] = feat.geometry.coordinates;
                                    const meta = HAZARD_META[p.hazard_type] || HAZARD_META.flood;
                                    const badge = STATUS_BADGE[p.validation_status] || STATUS_BADGE.PENDING;

                                    return (
                                        <div
                                            key={p.id}
                                            style={{
                                                background: "#1e293b",
                                                border: "1px solid #334155",
                                                borderRadius: 12,
                                                padding: 14,
                                                display: "flex",
                                                justifyContent: "space-between",
                                                alignItems: "flex-start",
                                                gap: 12,
                                                flexWrap: "wrap",
                                            }}
                                        >
                                            <div style={{ display: "flex", gap: 12, flex: 1, minWidth: 240 }}>
                                                <div
                                                    style={{
                                                        width: 36,
                                                        height: 36,
                                                        borderRadius: 10,
                                                        background: meta.color,
                                                        display: "flex",
                                                        alignItems: "center",
                                                        justifyContent: "center",
                                                        flexShrink: 0,
                                                    }}
                                                >
                                                    <HazardIcon type={p.hazard_type} size={18} />
                                                </div>
                                                <div>
                                                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                                        <strong style={{ fontSize: 14 }}>{meta.label}</strong>
                                                        <span
                                                            style={{
                                                                fontSize: 10.5,
                                                                fontWeight: 700,
                                                                padding: "2px 8px",
                                                                borderRadius: 999,
                                                                background: badge.bg,
                                                                color: badge.color,
                                                            }}
                                                        >
                                                            {p.validation_status}
                                                        </span>
                                                        <span style={{ fontSize: 12, color: "#94a3b8" }}>
                                                            Brgy. {p.barangay || "Unspecified"}
                                                        </span>
                                                    </div>
                                                    <div style={{ fontSize: 12.5, color: "#cbd5e1", marginTop: 4 }}>
                                                        Reported by <b>{p.reporter_name}</b>
                                                        {Number(p.flood_depth_m) > 0 && ` • Depth: ${p.flood_depth_m}m`}
                                                    </div>
                                                    {p.description && (
                                                        <p style={{ margin: "6px 0 0", fontSize: 12.5, color: "#94a3b8" }}>{p.description}</p>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Validation & Locate Actions */}
                                            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                                <button
                                                    onClick={() => {
                                                        onFocusLocation(lon, lat, "report-points", p);
                                                        onClose();
                                                    }}
                                                    style={{
                                                        padding: "6px 10px",
                                                        borderRadius: 7,
                                                        border: "1px solid #38bdf8",
                                                        background: "transparent",
                                                        color: "#38bdf8",
                                                        fontSize: 12,
                                                        fontWeight: 600,
                                                        cursor: "pointer",
                                                    }}
                                                >
                                                    Locate
                                                </button>
                                                {p.validation_status !== "VERIFIED" && (
                                                    <button
                                                        onClick={() => onValidateReport(p.id, "VERIFIED")}
                                                        style={{
                                                            padding: "6px 10px",
                                                            borderRadius: 7,
                                                            border: "none",
                                                            background: "#10b981",
                                                            color: "#fff",
                                                            fontSize: 12,
                                                            fontWeight: 600,
                                                            cursor: "pointer",
                                                        }}
                                                    >
                                                        Verify
                                                    </button>
                                                )}
                                                {p.validation_status !== "DISMISSED" && (
                                                    <button
                                                        onClick={() => onValidateReport(p.id, "DISMISSED")}
                                                        style={{
                                                            padding: "6px 10px",
                                                            borderRadius: 7,
                                                            border: "none",
                                                            background: "#475569",
                                                            color: "#fff",
                                                            fontSize: 12,
                                                            fontWeight: 600,
                                                            cursor: "pointer",
                                                        }}
                                                    >
                                                        Dismiss
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Section 2: Localized Hazard Plots in Selected Barangay */}
                    <div>
                        <h3 style={{ margin: "0 0 10px", fontSize: 14, color: "#cbd5e1", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                            Localized Hazard Plots ({filteredHazards.length})
                        </h3>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10 }}>
                            {filteredHazards.map((feat) => {
                                const p = feat.properties;
                                const meta = HAZARD_META[p.hazard_type] || HAZARD_META.flood;
                                return (
                                    <div
                                        key={p.id}
                                        style={{
                                            background: "#1e293b",
                                            border: "1px solid #334155",
                                            borderRadius: 10,
                                            padding: 12,
                                            display: "flex",
                                            justifyContent: "space-between",
                                            alignItems: "center",
                                            gap: 10,
                                        }}
                                    >
                                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                            <div
                                                style={{
                                                    width: 32,
                                                    height: 32,
                                                    borderRadius: 8,
                                                    background: meta.color,
                                                    display: "flex",
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                    flexShrink: 0,
                                                }}
                                            >
                                                <HazardIcon type={p.hazard_type} size={16} />
                                            </div>
                                            <div>
                                                <div style={{ fontSize: 13, fontWeight: 700 }}>{p.title}</div>
                                                <div style={{ fontSize: 11.5, color: "#94a3b8" }}>
                                                    Brgy. {p.barangay} • {p.risk_level} ({p.radius_m}m)
                                                </div>
                                            </div>
                                        </div>
                                        {p.center_lon && p.center_lat && (
                                            <button
                                                onClick={() => {
                                                    onFocusLocation(p.center_lon, p.center_lat, "localized-hazard-fill", p);
                                                    onClose();
                                                }}
                                                style={{
                                                    padding: "5px 8px",
                                                    borderRadius: 6,
                                                    border: "1px solid #475569",
                                                    background: "#0f172a",
                                                    color: "#e2e8f0",
                                                    fontSize: 11.5,
                                                    cursor: "pointer",
                                                }}
                                            >
                                                View
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}