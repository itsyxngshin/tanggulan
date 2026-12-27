import { useEffect, useState } from "react";
import { HAZARD_META, HazardIcon } from "./HazardIcons";

const REPORT_TYPES = ["flood", "landslide", "storm_surge", "road_blocked"];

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

export default function ReportModal({
    apiBase,
    barangays = [],
    pickedLocation,
    onPickOnMap,
    onClose,
    onSubmitted,
}) {
    const [form, setForm] = useState({
        reporter_name: "",
        barangay: pickedLocation?.barangay || "",
        hazard_type: "flood",
        flood_depth_m: 0.5,
        description: "",
        photo_url: "",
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

    const useGPS = () => {
        if (!navigator.geolocation) return alert("Geolocation is not supported on this device.");
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                setForm((f) => ({
                    ...f,
                    latitude: Number(pos.coords.latitude.toFixed(6)),
                    longitude: Number(pos.coords.longitude.toFixed(6)),
                }));
            },
            () => alert("Unable to retrieve GPS location. Please allow location access or pinpoint on the map.")
        );
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            const payload = {
                ...form,
                flood_depth_m:
                    form.hazard_type === "flood" || form.hazard_type === "storm_surge"
                        ? Number(form.flood_depth_m) || 0
                        : 0,
                photo_url: form.photo_url.trim() || null,
            };
            const res = await fetch(`${apiBase}/api/reports`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            if (!res.ok) throw new Error("Failed to submit ground-truth report");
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
                        <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Ground-Truth Field Report</h3>
                        <p style={{ margin: "2px 0 0", fontSize: 12, color: "#94a3b8" }}>
                            Log a live incident for MDRRMO validation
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

                {/* Hazard Type Cards */}
                <div>
                    <span style={labelStyle}>Hazard Type</span>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                        {REPORT_TYPES.map((type) => {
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
                                        textAlign: "left",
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
                                    <span>{meta.short}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Reporter & Barangay */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                        <label style={labelStyle}>Reporter / Official *</label>
                        <input
                            required
                            placeholder="e.g. Brgy. Capt. Santos"
                            value={form.reporter_name}
                            onChange={(e) => setForm({ ...form, reporter_name: e.target.value })}
                            style={fieldStyle}
                        />
                    </div>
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
                </div>

                {/* Conditional Flood / Surge Depth */}
                {(form.hazard_type === "flood" || form.hazard_type === "storm_surge") && (
                    <div>
                        <label style={labelStyle}>Estimated Water Depth (meters)</label>
                        <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={form.flood_depth_m}
                            onChange={(e) => setForm({ ...form, flood_depth_m: e.target.value })}
                            style={fieldStyle}
                        />
                    </div>
                )}

                {/* Location Pinpoint Bar */}
                <div
                    style={{
                        padding: 10,
                        borderRadius: 10,
                        background: "rgba(30, 41, 59, 0.75)",
                        border: "1px solid #334155",
                    }}
                >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                        <span style={{ ...labelStyle, marginBottom: 0 }}>Incident Location</span>
                        <div style={{ display: "flex", gap: 6 }}>
                            <button
                                type="button"
                                onClick={onPickOnMap}
                                style={{
                                    padding: "5px 9px",
                                    borderRadius: 6,
                                    border: "1px solid #0ea5e9",
                                    background: "rgba(14, 165, 233, 0.18)",
                                    color: "#38bdf8",
                                    fontSize: 11.5,
                                    fontWeight: 600,
                                    cursor: "pointer",
                                }}
                            >
                                Pinpoint on Map
                            </button>
                            <button
                                type="button"
                                onClick={useGPS}
                                style={{
                                    padding: "5px 9px",
                                    borderRadius: 6,
                                    border: "1px solid #475569",
                                    background: "#334155",
                                    color: "#e2e8f0",
                                    fontSize: 11.5,
                                    fontWeight: 600,
                                    cursor: "pointer",
                                }}
                            >
                                Use GPS
                            </button>
                        </div>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                        <input
                            type="number"
                            step="any"
                            value={form.latitude}
                            onChange={(e) => setForm({ ...form, latitude: parseFloat(e.target.value) })}
                            style={{ ...fieldStyle, fontSize: 12 }}
                            placeholder="Latitude"
                        />
                        <input
                            type="number"
                            step="any"
                            value={form.longitude}
                            onChange={(e) => setForm({ ...form, longitude: parseFloat(e.target.value) })}
                            style={{ ...fieldStyle, fontSize: 12 }}
                            placeholder="Longitude"
                        />
                    </div>
                </div>

                {/* Situation Details */}
                <div>
                    <label style={labelStyle}>Situation Details</label>
                    <textarea
                        rows={3}
                        placeholder="Describe road passability, affected households, or immediate needs..."
                        value={form.description}
                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                        style={{ ...fieldStyle, resize: "vertical" }}
                    />
                </div>

                {/* Optional Photo URL */}
                <div>
                    <label style={labelStyle}>Photo URL (Optional)</label>
                    <input
                        placeholder="https://..."
                        value={form.photo_url}
                        onChange={(e) => setForm({ ...form, photo_url: e.target.value })}
                        style={fieldStyle}
                    />
                </div>

                {/* Submit / Cancel */}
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
                            background: "linear-gradient(135deg, #0284c7, #0ea5e9)",
                            color: "#fff",
                            border: "none",
                            borderRadius: 8,
                            fontSize: 13,
                            fontWeight: 700,
                            cursor: "pointer",
                        }}
                    >
                        {submitting ? "Submitting..." : "Submit Report"}
                    </button>
                </div>
            </form>
        </div>
    );
}