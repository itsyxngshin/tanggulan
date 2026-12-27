import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import { Protocol } from "pmtiles";
import MapCanvas, { Source, Layer, NavigationControl, Popup } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import LayerSidebar from "./LayerSidebar";
import ReportModal from "./ReportModal";

const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");
const NOAH_FLOOD_PMTILES = import.meta.env.VITE_NOAH_FLOOD_PMTILES || ""; // e.g. pmtiles://https://.../noah_flood_100yr.pmtiles

const INITIAL_VIEW = {
    longitude: 123.4439,
    latitude: 13.0289,
    zoom: 12,
};

export default function TanggulanMap() {
    const mapRef = useRef(null);
    const [boundaries, setBoundaries] = useState(null);
    const [infrastructure, setInfrastructure] = useState(null);
    const [telemetry, setTelemetry] = useState(null);
    const [reports, setReports] = useState(null);
    const [popupInfo, setPopupInfo] = useState(null);
    const [showReportModal, setShowReportModal] = useState(false);

    const [layers, setLayers] = useState({
        boundaries: { label: "Barangay Boundaries", visible: true, hasOpacity: true, opacity: 0.15 },
        infrastructure: { label: "Critical Infrastructure", visible: true, hasOpacity: false, opacity: 1 },
        floodHazard: { label: "UP NOAH 100-Yr Flood (PMTiles)", visible: Boolean(NOAH_FLOOD_PMTILES), hasOpacity: true, opacity: 0.55 },
        telemetry: { label: "Live Weather / River Sensors", visible: true, hasOpacity: false, opacity: 1 },
        reports: { label: "Field Incident Reports", visible: true, hasOpacity: false, opacity: 1 },
    });

    // Register PMTiles protocol once
    useEffect(() => {
        const protocol = new Protocol();
        maplibregl.addProtocol("pmtiles", protocol.tile);
        return () => maplibregl.removeProtocol("pmtiles");
    }, []);

    const loadAllData = async () => {
        try {
            const [bRes, iRes, tRes, rRes] = await Promise.all([
                fetch(`${API_BASE}/api/boundaries`),
                fetch(`${API_BASE}/api/infrastructure`),
                fetch(`${API_BASE}/api/telemetry`),
                fetch(`${API_BASE}/api/reports`),
            ]);
            if (bRes.ok) setBoundaries(await bRes.json());
            if (iRes.ok) setInfrastructure(await iRes.json());
            if (tRes.ok) setTelemetry(await tRes.json());
            if (rRes.ok) setReports(await rRes.json());
        } catch (err) {
            console.error("Failed to fetch DRR layers:", err);
        }
    };

    useEffect(() => {
        loadAllData();
    }, []);

    const barangayList =
        boundaries?.features?.map((f) => f.properties).sort((a, b) => a.name.localeCompare(b.name)) || [];

    const criticalCount =
        telemetry?.features?.filter((f) => f.properties.alert_level === "CRITICAL").length || 0;

    const handleSelectBarangay = (osmId) => {
        const target = barangayList.find((b) => String(b.osm_id) === String(osmId));
        if (target?.centroid_lon && target?.centroid_lat) {
            mapRef.current?.flyTo({ center: [target.centroid_lon, target.centroid_lat], zoom: 14, duration: 1200 });
        }
    };

    const handleMapClick = (event) => {
        const feature = event.features?.[0];
        if (!feature) {
            setPopupInfo(null);
            return;
        }
        setPopupInfo({
            longitude: event.lngLat.lng,
            latitude: event.lngLat.lat,
            layerId: feature.layer.id,
            properties: feature.properties,
        });
    };

    const validateReport = async (id, status) => {
        await fetch(`${API_BASE}/api/reports/${id}/validate`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ validation_status: status }),
        });
        setPopupInfo(null);
        loadAllData();
    };

    return (
        <div style={{ width: "100vw", height: "100vh", position: "relative" }}>
            <LayerSidebar
                layers={layers}
                setLayers={setLayers}
                barangays={barangayList}
                onSelectBarangay={handleSelectBarangay}
                onResetView={() => mapRef.current?.flyTo({ center: [INITIAL_VIEW.longitude, INITIAL_VIEW.latitude], zoom: INITIAL_VIEW.zoom })}
                onOpenReportModal={() => setShowReportModal(true)}
                apiBase={API_BASE}
                criticalCount={criticalCount}
            />

            <MapCanvas
                ref={mapRef}
                initialViewState={INITIAL_VIEW}
                style={{ width: "100%", height: "100%" }}
                mapStyle="https://tiles.openfreemap.org/styles/liberty"
                interactiveLayerIds={["barangay-fill", "infrastructure-points", "telemetry-points", "report-points"]}
                onClick={handleMapClick}
            >
                <NavigationControl position="top-right" />

                {/* Module 1: Barangay Boundaries */}
                {boundaries && layers.boundaries.visible && (
                    <Source id="pio-duran-boundaries" type="geojson" data={boundaries}>
                        <Layer
                            id="barangay-fill"
                            type="fill"
                            paint={{ "fill-color": "#0ea5e9", "fill-opacity": layers.boundaries.opacity }}
                        />
                        <Layer id="barangay-outline" type="line" paint={{ "line-color": "#0369a1", "line-width": 1.5 }} />
                    </Source>
                )}

                {/* Module 2: UP NOAH 100-Yr Flood PMTiles Overlay */}
                {NOAH_FLOOD_PMTILES && layers.floodHazard.visible && (
                    <Source id="noah-flood" type="vector" url={NOAH_FLOOD_PMTILES}>
                        <Layer
                            id="noah-flood-fill"
                            type="fill"
                            source-layer="flood_100yr"
                            paint={{
                                "fill-color": ["match", ["get", "Var"], 1, "#fde047", 2, "#f97316", 3, "#dc2626", "#38bdf8"],
                                "fill-opacity": layers.floodHazard.opacity,
                            }}
                        />
                    </Source>
                )}

                {/* Module 1: Critical Infrastructure */}
                {infrastructure && layers.infrastructure.visible && (
                    <Source id="pio-duran-infrastructure" type="geojson" data={infrastructure}>
                        <Layer
                            id="infrastructure-points"
                            type="circle"
                            paint={{ "circle-radius": 6, "circle-color": "#2563eb", "circle-stroke-width": 1.5, "circle-stroke-color": "#fff" }}
                        />
                    </Source>
                )}

                {/* Module 3: Live Weather & River Sensors */}
                {telemetry && layers.telemetry.visible && (
                    <Source id="telemetry-sensors" type="geojson" data={telemetry}>
                        <Layer
                            id="telemetry-points"
                            type="circle"
                            paint={{
                                "circle-radius": 8,
                                "circle-color": [
                                    "match",
                                    ["get", "alert_level"],
                                    "CRITICAL", "#dc2626",
                                    "ADVISORY", "#f59e0b",
                                    "#10b981",
                                ],
                                "circle-stroke-width": 2,
                                "circle-stroke-color": "#fff",
                            }}
                        />
                    </Source>
                )}

                {/* Module 4: Field Incident Reports */}
                {reports && layers.reports.visible && (
                    <Source id="field-reports" type="geojson" data={reports}>
                        <Layer
                            id="report-points"
                            type="circle"
                            paint={{
                                "circle-radius": 7,
                                "circle-color": [
                                    "match",
                                    ["get", "validation_status"],
                                    "VERIFIED", "#7c3aed",
                                    "DISMISSED", "#64748b",
                                    "#ec4899",
                                ],
                                "circle-stroke-width": 2,
                                "circle-stroke-color": "#fff",
                            }}
                        />
                    </Source>
                )}

                {/* Click Popup */}
                {popupInfo && (
                    <Popup
                        longitude={popupInfo.longitude}
                        latitude={popupInfo.latitude}
                        anchor="bottom"
                        onClose={() => setPopupInfo(null)}
                    >
                        <div style={{ fontSize: 12, color: "#0f172a", maxWidth: 220 }}>
                            {popupInfo.layerId === "barangay-fill" && (
                                <>
                                    <strong>{popupInfo.properties.name}</strong>
                                    <div>Admin Level: {popupInfo.properties.admin_level}</div>
                                </>
                            )}
                            {popupInfo.layerId === "infrastructure-points" && (
                                <>
                                    <strong>{popupInfo.properties.name}</strong>
                                    <div>Type: {popupInfo.properties.amenity_type}</div>
                                </>
                            )}
                            {popupInfo.layerId === "telemetry-points" && (
                                <>
                                    <strong>{popupInfo.properties.station_name}</strong>
                                    <div>Alert: <b>{popupInfo.properties.alert_level}</b></div>
                                    <div>Rainfall: {popupInfo.properties.rainfall_mm_hr} mm/hr</div>
                                    <div>Water Level: {popupInfo.properties.water_level_m} m</div>
                                </>
                            )}
                            {popupInfo.layerId === "report-points" && (
                                <>
                                    <strong>{popupInfo.properties.hazard_type.toUpperCase()} Report</strong>
                                    <div>By: {popupInfo.properties.reporter_name}</div>
                                    <div>Depth: {popupInfo.properties.flood_depth_m} m</div>
                                    <div>Status: <b>{popupInfo.properties.validation_status}</b></div>
                                    {popupInfo.properties.description && <p style={{ margin: "4px 0" }}>{popupInfo.properties.description}</p>}
                                    <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                                        <button onClick={() => validateReport(popupInfo.properties.id, "VERIFIED")}>Verify</button>
                                        <button onClick={() => validateReport(popupInfo.properties.id, "DISMISSED")}>Dismiss</button>
                                    </div>
                                </>
                            )}
                        </div>
                    </Popup>
                )}
            </MapCanvas>

            {showReportModal && (
                <ReportModal
                    apiBase={API_BASE}
                    onClose={() => setShowReportModal(false)}
                    onSubmitted={loadAllData}
                />
            )}
        </div>
    );
}