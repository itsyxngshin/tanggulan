import { useState } from "react";

export default function ReportModal({ apiBase, onClose, onSubmitted, defaultCoords }) {
    const [form, setForm] = useState({
        reporter_name: "",
        barangay: "",
        hazard_type: "flood",
        flood_depth_m: 0.5,
        description: "",
        photo_url: "",
        latitude: defaultCoords?.lat || 13.0289,
        longitude: defaultCoords?.lon || 123.4439,
    });
    const [submitting, setSubmitting] = useState(false);

    const useGPS = () => {
        if (!navigator.geolocation) return alert("Geolocation not supported.");
        navigator.geolocation.getCurrentPosition((pos) => {
            setForm((f) => ({
                ...f,
                latitude: Number(pos.coords.latitude.toFixed(6)),
                longitude: Number(pos.coords.longitude.toFixed(6)),
            }));
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            const res = await fetch(`${apiBase}/api/reports`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...form, flood_depth_m: Number(form.flood_depth_m) }),
            });
            if (!res.ok) throw new Error("Failed to submit report");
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
                background: "rgba(0,0,0,0.6)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 16,
            }}
        >
            <form
                onSubmit={handleSubmit}
                style={{
                    background: "#0f172a",
                    color: "#f8fafc",
                    padding: 20,
                    borderRadius: 10,
                    width: "100%",
                    maxWidth: 400,
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                    fontFamily: "system-ui, sans-serif",
                }}
            >
                <h3 style={{ margin: 0 }}>Submit Ground-Truth Report</h3>

                <input
                    required
                    placeholder="Reporter Name / Official"
                    value={form.reporter_name}
                    onChange={(e) => setForm({ ...form, reporter_name: e.target.value })}
                    style={{ padding: 8, borderRadius: 6 }}
                />
                <input
                    placeholder="Barangay"
                    value={form.barangay}
                    onChange={(e) => setForm({ ...form, barangay: e.target.value })}
                    style={{ padding: 8, borderRadius: 6 }}
                />
                <select
                    value={form.hazard_type}
                    onChange={(e) => setForm({ ...form, hazard_type: e.target.value })}
                    style={{ padding: 8, borderRadius: 6 }}
                >
                    <option value="flood">Flood Inundation</option>
                    <option value="landslide">Landslide</option>
                    <option value="storm_surge">Storm Surge</option>
                    <option value="road_blocked">Road / Bridge Blocked</option>
                </select>

                <label style={{ fontSize: 12 }}>
                    Estimated Flood Depth (meters):
                    <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={form.flood_depth_m}
                        onChange={(e) => setForm({ ...form, flood_depth_m: e.target.value })}
                        style={{ width: "100%", padding: 8, borderRadius: 6, marginTop: 4 }}
                    />
                </label>

                <textarea
                    rows={3}
                    placeholder="Situation details..."
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    style={{ padding: 8, borderRadius: 6 }}
                />

                <input
                    placeholder="Photo URL (Supabase Storage)"
                    value={form.photo_url}
                    onChange={(e) => setForm({ ...form, photo_url: e.target.value })}
                    style={{ padding: 8, borderRadius: 6 }}
                />

                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <input
                        type="number"
                        step="any"
                        value={form.latitude}
                        onChange={(e) => setForm({ ...form, latitude: parseFloat(e.target.value) })}
                        style={{ flex: 1, padding: 6, borderRadius: 6 }}
                    />
                    <input
                        type="number"
                        step="any"
                        value={form.longitude}
                        onChange={(e) => setForm({ ...form, longitude: parseFloat(e.target.value) })}
                        style={{ flex: 1, padding: 6, borderRadius: 6 }}
                    />
                    <button type="button" onClick={useGPS} style={{ padding: "6px 10px", cursor: "pointer" }}>
                        GPS
                    </button>
                </div>

                <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                    <button type="button" onClick={onClose} style={{ flex: 1, padding: 8, cursor: "pointer" }}>
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={submitting}
                        style={{
                            flex: 1,
                            padding: 8,
                            background: "#0ea5e9",
                            color: "#fff",
                            border: "none",
                            borderRadius: 6,
                            fontWeight: 600,
                            cursor: "pointer",
                        }}
                    >
                        {submitting ? "Saving..." : "Submit"}
                    </button>
                </div>
            </form>
        </div>
    );
}