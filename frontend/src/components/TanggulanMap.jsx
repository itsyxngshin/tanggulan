import { useEffect, useMemo, useRef, useState } from "react";
import { addProtocol, removeProtocol } from "maplibre-gl";
import { addProtocol, removeProtocol, setWorkerUrl } from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-csp-worker.js?url";
import { Protocol } from "pmtiles";
import MapCanvas, { Source, Layer, NavigationControl, Popup } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import LayerSidebar from "./LayerSidebar";
import ReportModal from "./ReportModal";

setWorkerUrl(maplibreWorkerUrl);

const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");
const NOAH_FLOOD_PMTILES = import.meta.env.VITE_NOAH_FLOOD_PMTILES || "";

// CARTO Positron via Fastly CDN (Asia-Pacific edge nodes, no API key required)
// Alternative colorful street map: "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json"
const BASEMAP_STYLE = "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json";

const INITIAL_VIEW = {
    longitude: 123.4439,
    latitude: 13.0289,
    zoom: 12,
};

const ALBAY_BOUNDS = [
    [123.15, 12.80], // Southwest (Burias Pass / Albay coast)
    [123.75, 13.30], // Northeast (Ligao / Polangui)
];

const INTERACTIVE_LAYERS = [
    "barangay-fill",
    "infrastructure-points",
    "telemetry-points",
    "report-points",
];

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
        floodHazard: {
            label: "UP NOAH 100-Yr Flood (PMTiles)",
            visible: Boolean(NOAH_FLOOD_PMTILES),
            hasOpacity: true,
            opacity: 0.55,
        },
        telemetry: { label: "Live Weather / River Sensors", visible: true, hasOpacity: false, opacity: 1 },
        reports: { label: "Field Incident Reports", visible: true, hasOpacity: false, opacity: 1 },
    });

    // Register PMTiles protocol once
    useEffect(() => {
        const protocol = new Protocol();
        addProtocol("pmtiles", protocol.tile);
        return () => removeProtocol("pmtiles");
    }, []);

    const loadAllData = async (signal) => {
        try {
            const [bRes, iRes, tRes, rRes] = await Promise.all([
                fetch(`${API_BASE}/api/boundaries`, { signal }),
                fetch(`${API_BASE}/api/infrastructure`, { signal }),
                fetch(`${API_BASE}/api/telemetry`, { signal }),
                fetch(`${API_BASE}/api/reports`, { signal }),
            ]);
            if (bRes.ok) setBoundaries(await bRes.json());
            if (iRes.ok) setInfrastructure(await iRes.json());
            if (tRes.ok) setTelemetry(await tRes.json());
            if (rRes.ok) setReports(await rRes.json());
        } catch (err) {
            if (err.name !== "AbortError") {
                console.error("Failed to fetch DRR layers:", err);
            }
        }
    };

    useEffect(() => {
        const controller = new AbortController();
        loadAllData(controller.signal);
        return () => controller.abort();
    }, []);

    const barangayList = useMemo(
        () =>
            boundaries?.features
                ?.map((f) => f.properties)
                .sort((a, b) => a.name.localeCompare(b.name)) || [],
        [boundaries]
    );

    const criticalCount = useMemo(
        () =>
            telemetry?.features?.filter((f) => f.properties.alert_level === "CRITICAL").length || 0,
        [telemetry]
    );

    const handleSelectBarangay = (osmId) => {
        const target = barangayList.find((b) => String(b.osm_id) === String(osmId));
        if (target?.centroid_lon && target?.centroid_lat) {
            mapRef.current?.flyTo({
                center: [target.centroid_lon, target.centroid_lat],
                zoom: 14,
                duration: 1200,
            });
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
                onResetView={() =>
                    mapRef.current?.flyTo({
                        center: [INITIAL_VIEW.longitude, INITIAL_VIEW.latitude],
                        zoom: INITIAL_VIEW.zoom,
                    })
                }
                onOpenReportModal={() => setShowReportModal(true)}
                apiBase={API_BASE}
                criticalCount={criticalCount}
            />

            <MapCanvas
                ref={mapRef}
                initialViewState={INITIAL_VIEW}
                minZoom={10}
                maxZoom={17}
                maxBounds={ALBAY_BOUNDS}
                fadeDuration={0}
                reuseMaps
                style={{ width: "100%", height: "100%" }}
                mapStyle={BASEMAP_STYLE}
                interactiveLayerIds={INTERACTIVE_LAYERS}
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
                        <Layer
                            id="barangay-outline"
                            type="line"
                            paint={{ "line-color": "#0369a1", "line-width": 1.5 }}
                        />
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
                                "fill-color": [
                                    "match",
                                    ["get", "Var"],
                                    1, "#fde047",
                                    2, "#f97316",
                                    3, "#dc2626",
                                    "#38bdf8",
                                ],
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
                            paint={{
                                "circle-radius": 6,
                                "circle-color": "#2563eb",
                                "circle-stroke-width": 1.5,
                                "circle-stroke-color": "#ffffff",
                            }}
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
                                "circle-stroke-color": "#ffffff",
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
                                "circle-stroke-color": "#ffffff",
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
                                    {popupInfo.properties.description && (
                                        <p style={{ margin: "4px 0" }}>{popupInfo.properties.description}</p>
                                    )}
                                    <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                                        <button onClick={() => validateReport(popupInfo.properties.id, "VERIFIED")}>
                                            Verify
                                        </button>
                                        <button onClick={() => validateReport(popupInfo.properties.id, "DISMISSED")}>
                                            Dismiss
                                        </button>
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
                    onSubmitted={() => loadAllData()}
                />
            )}
        </div>
    );
}