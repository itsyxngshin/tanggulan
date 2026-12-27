import { useEffect, useState } from "react";
import { HAZARD_META, HazardIcon } from "./HazardIcons";

const HAZARD_TYPES = ["flood", "landslide", "storm_surge", "fault"];

const fieldStyle = {
    width: "100%",
    boxSizing: "border-box",
    padding: "9px 11px",
    borderRadius: 8,
    background: "#1e293b",
    color: "#f8fafc",
    border: "1px solid #334155",
    fontSize: 13,
    outline: "none",
};

const labelStyle = {
    fontSize: 11,
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    color: "#94a3b8",
    display: "block",
    marginBottom: 5,
};

export default function HazardModal({
    apiBase,
    barangays = [],
    pickedLocation,
    onPickOnMap,
    onClose,
    onSubmitted,
}) {
    const [form, setForm] = useState({
        title: "",
        barangay: pickedLocation?.barangay || "",
        hazard_type: "flood",
        risk_level: "HIGH",
        radius_m: 300,
        notes: "",
        latitude: pickedLocation?.lat ?? 13.0289,
        longitude: pickedLocation?.lon ?? 123.4439,
    });
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (pickedLocation) {
            setForm((f) => ({
                ...f,
                latitude: Number(pickedLocation.lat.toFixed(6)),
                longitude: Number(pickedLocation.lon.toFixed(6)),
                barangay: pickedLocation.barangay || f.barangay,
            }));
        }
    }, [pickedLocation]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            const res = await fetch(`${apiBase}/api/hazards`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...form, radius_m: Number(form.radius_m) || 250 }),
            });
            if (!res.ok) throw new Error("Failed to save localized hazard zone");
            onSubmitted();
            onClose();
        } catch (err) {
            alert(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div
            style={{
                position: "fixed",
                inset: 0,
                zIndex: 50,
                background: "rgba(2, 6, 23, 0.72)",
                backdropFilter: "blur(6px)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 14,
            }}
        >
            <form
                onSubmit={handleSubmit}
                style={{
                    background: "rgba(15, 23, 42, 0.96)",
                    color: "#f8fafc",
                    padding: 20,
                    borderRadius: 16,
                    border: "1px solid rgba(148, 163, 184, 0.25)",
                    width: "100%",
                    maxWidth: 440,
                    maxHeight: "92vh",
                    overflowY: "auto",
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                    fontFamily: "system-ui, -apple-system, sans-serif",
                    boxShadow: "0 20px 50px rgba(0, 0, 0, 0.55)",
                }}
            >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                        <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Plot Localized Hazard Zone</h3>
                        <p style={{ margin: "2px 0 0", fontSize: 12, color: "#94a3b8" }}>
                            Add a barangay-specific flood, landslide, or surge zone
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        style={{
                            background: "rgba(51, 65, 85, 0.7)",
                            color: "#cbd5e1",
                            border: "none",
                            borderRadius: 8,
                            padding: "5px 10px",
                            cursor: "pointer",
                        }}
                    >
                        ✕
                    </button>
                </div>

                {/* Hazard Classification */}
                <div>
                    <span style={labelStyle}>Hazard Classification</span>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                        {HAZARD_TYPES.map((type) => {
                            const meta = HAZARD_META[type];
                            const active = form.hazard_type === type;
                            return (
                                <button
                                    key={type}
                                    type="button"
                                    onClick={() => setForm({ ...form, hazard_type: type })}
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 8,
                                        padding: "9px 10px",
                                        borderRadius: 10,
                                        cursor: "pointer",
                                        border: active ? `1.5px solid ${meta.color}` : "1px solid #334155",
                                        background: active ? meta.bg : "rgba(30, 41, 59, 0.7)",
                                        color: "#f8fafc",
                                        fontSize: 12.5,
                                        fontWeight: 600,
                                    }}
                                >
                                    <span
                                        style={{
                                            width: 26,
                                            height: 26,
                                            borderRadius: 7,
                                            background: meta.color,
                                            display: "inline-flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            flexShrink: 0,
                                        }}
                                    >
                                        <HazardIcon type={type} size={15} />
                                    </span>
                                    <span>{meta.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div>
                    <label style={labelStyle}>Zone Title *</label>
                    <input
                        required
                        placeholder="e.g. Caratagan Riverbank Flood Pocket"
                        value={form.title}
                        onChange={(e) => setForm({ ...form, title: e.target.value })}
                        style={fieldStyle}
                    />
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                        <label style={labelStyle}>Barangay *</label>
                        <select
                            required
                            value={form.barangay}
                            onChange={(e) => setForm({ ...form, barangay: e.target.value })}
                            style={fieldStyle}
                        >
                            <option value="" disabled>
                                Select barangay...
                            </option>
                            {barangays.map((b) => (
                                <option key={b.osm_id} value={b.name}>
                                    {b.name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label style={labelStyle}>Risk Level</label>
                        <select
                            value={form.risk_level}
                            onChange={(e) => setForm({ ...form, risk_level: e.target.value })}
                            style={fieldStyle}
                        >
                            <option value="LOW">LOW</option>
                            <option value="MODERATE">MODERATE</option>
                            <option value="HIGH">HIGH</option>
                        </select>
                    </div>
                </div>

                <div>
                    <label style={labelStyle}>Hazard Radius: {form.radius_m} meters</label>
                    <input
                        type="range"
                        min="100"
                        max="1200"
                        step="50"
                        value={form.radius_m}
                        onChange={(e) => setForm({ ...form, radius_m: Number(e.target.value) })}
                        style={{ width: "100%", accentColor: "#f97316" }}
                    />
                </div>

                {/* Coordinates & Map Pinpoint */}
                <div
                    style={{
                        padding: 10,
                        borderRadius: 10,
                        background: "rgba(30, 41, 59, 0.75)",
                        border: "1px solid #334155",
                    }}
                >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                        <span style={{ ...labelStyle, marginBottom: 0 }}>Zone Center Coordinates</span>
                        <button
                            type="button"
                            onClick={onPickOnMap}
                            style={{
                                padding: "5px 9px",
                                borderRadius: 6,
                                border: "1px solid #f97316",
                                background: "rgba(249, 115, 22, 0.18)",
                                color: "#fb923c",
                                fontSize: 11.5,
                                fontWeight: 600,
                                cursor: "pointer",
                            }}
                        >
                            Pinpoint on Map
                        </button>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                        <input
                            type="number"
                            step="any"
                            value={form.latitude}
                            onChange={(e) => setForm({ ...form, latitude: parseFloat(e.target.value) })}
                            style={{ ...fieldStyle, fontSize: 12 }}
                        />
                        <input
                            type="number"
                            step="any"
                            value={form.longitude}
                            onChange={(e) => setForm({ ...form, longitude: parseFloat(e.target.value) })}
                            style={{ ...fieldStyle, fontSize: 12 }}
                        />
                    </div>
                </div>

                <div>
                    <label style={labelStyle}>Advisory / Mitigation Notes</label>
                    <textarea
                        rows={2}
                        placeholder="e.g. Pre-emptive evacuation advised when rainfall exceeds 20mm/hr"
                        value={form.notes}
                        onChange={(e) => setForm({ ...form, notes: e.target.value })}
                        style={{ ...fieldStyle, resize: "vertical" }}
                    />
                </div>

                <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                    <button
                        type="button"
                        onClick={onClose}
                        style={{
                            flex: 1,
                            padding: "10px",
                            background: "#334155",
                            color: "#e2e8f0",
                            border: "none",
                            borderRadius: 8,
                            fontSize: 13,
                            fontWeight: 600,
                            cursor: "pointer",
                        }}
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={submitting}
                        style={{
                            flex: 1.5,
                            padding: "10px",
                            background: "linear-gradient(135deg, #ea580c, #f97316)",
                            color: "#fff",
                            border: "none",
                            borderRadius: 8,
                            fontSize: 13,
                            fontWeight: 700,
                            cursor: "pointer",
                        }}
                    >
                        {submitting ? "Saving Zone..." : "Save Hazard Zone"}
                    </button>
                </div>
            </form>
        </div>
    );
}