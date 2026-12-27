import { useEffect, useMemo, useRef, useState } from "react";
import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import MapCanvas, { Source, Layer, NavigationControl, Popup } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import LayerSidebar from "./LayerSidebar";
import ReportModal from "./ReportModal";

setWorkerUrl(workerUrl);

const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

const BASEMAP_STYLES = {
    street: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
    night: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
    satellite: {
        version: 8,
        glyphs: "https://tiles.basemaps.cartocdn.com/fonts/{fontstack}/{range}.pbf",
        sources: {
            "esri-satellite": {
                type: "raster",
                tiles: [
                    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
                ],
                tileSize: 256,
                attribution: "Tiles © Esri",
            },
            "carto-labels": {
                type: "raster",
                tiles: [
                    "https://a.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}.png",
                ],
                tileSize: 256,
            },
        },
        layers: [
            { id: "esri-satellite-layer", type: "raster", source: "esri-satellite" },
            { id: "carto-labels-layer", type: "raster", source: "carto-labels" },
        ],
    },
};

const INITIAL_VIEW = {
    longitude: 123.4439,
    latitude: 13.0289,
    zoom: 12,
};

const ALBAY_BOUNDS = [
    [123.15, 12.80],
    [123.75, 13.30],
];

const INTERACTIVE_LAYERS = [
    "barangay-fill",
    "localized-hazard-fill",
    "infrastructure-points",
    "telemetry-points",
    "report-points",
];

export default function TanggulanMap() {
    const mapRef = useRef(null);
    const [basemap, setBasemap] = useState("street");
    const [boundaries, setBoundaries] = useState(null);
    const [hazards, setHazards] = useState(null);
    const [infrastructure, setInfrastructure] = useState(null);
    const [telemetry, setTelemetry] = useState(null);
    const [reports, setReports] = useState(null);
    const [popupInfo, setPopupInfo] = useState(null);
    const [showReportModal, setShowReportModal] = useState(false);

    const [layers, setLayers] = useState({
        boundaries: { label: "Barangay Boundaries", visible: true, hasOpacity: true, opacity: 0.14 },
        localizedHazards: { label: "Localized Hazard Zones", visible: true, hasOpacity: true, opacity: 0.45 },
        infrastructure: { label: "Critical Infrastructure", visible: true, hasOpacity: false, opacity: 1 },
        telemetry: { label: "Live Weather / River Sensors", visible: true, hasOpacity: false, opacity: 1 },
        reports: { label: "Field Incident Reports", visible: true, hasOpacity: false, opacity: 1 },
    });

    const isDark = basemap === "night" || basemap === "satellite";

    const loadAllData = async (signal) => {
        try {
            const [bRes, hRes, iRes, tRes, rRes] = await Promise.all([
                fetch(`${API_BASE}/api/boundaries`, { signal }),
                fetch(`${API_BASE}/api/hazards`, { signal }),
                fetch(`${API_BASE}/api/infrastructure`, { signal }),
                fetch(`${API_BASE}/api/telemetry`, { signal }),
                fetch(`${API_BASE}/api/reports`, { signal }),
            ]);
            if (bRes.ok) setBoundaries(await bRes.json());
            if (hRes.ok) setHazards(await hRes.json());
            if (iRes.ok) setInfrastructure(await iRes.json());
            if (tRes.ok) setTelemetry(await tRes.json());
            if (rRes.ok) setReports(await rRes.json());
        } catch (err) {
            if (err.name !== "AbortError") console.error("Failed to fetch DRR layers:", err);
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

    const barangayLabels = useMemo(() => {
        if (!boundaries?.features?.length) return null;
        return {
            type: "FeatureCollection",
            features: boundaries.features
                .filter((f) => f.properties.centroid_lon && f.properties.centroid_lat)
                .map((f) => ({
                    type: "Feature",
                    geometry: {
                        type: "Point",
                        coordinates: [Number(f.properties.centroid_lon), Number(f.properties.centroid_lat)],
                    },
                    properties: {
                        name: f.properties.name,
                    },
                })),
        };
    }, [boundaries]);

    const criticalCount = useMemo(
        () => telemetry?.features?.filter((f) => f.properties.alert_level === "CRITICAL").length || 0,
        [telemetry]
    );

    const handleSelectBarangay = (osmId) => {
        const target = barangayList.find((b) => String(b.osm_id) === String(osmId));
        if (target?.centroid_lon && target?.centroid_lat) {
            mapRef.current?.flyTo({
                center: [target.centroid_lon, target.centroid_lat],
                zoom: 13.8,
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
                basemap={basemap}
                setBasemap={setBasemap}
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
                style={{ width: "100%", height: "100%" }}
                mapStyle={BASEMAP_STYLES[basemap]}
                interactiveLayerIds={INTERACTIVE_LAYERS}
                onClick={handleMapClick}
            >
                <NavigationControl position="top-right" />

                {/* Module 1: Official PSA/NAMRIA Pio Duran Barangay Boundaries */}
                {boundaries && layers.boundaries.visible && (
                    <Source id="pio-duran-boundaries" type="geojson" data={boundaries}>
                        <Layer
                            id="barangay-fill"
                            type="fill"
                            paint={{
                                "fill-color": "#0ea5e9",
                                "fill-opacity": layers.boundaries.opacity,
                            }}
                        />
                        <Layer
                            id="barangay-outline"
                            type="line"
                            paint={{
                                "line-color": isDark ? "#38bdf8" : "#0369a1",
                                "line-width": 1.8,
                            }}
                        />
                    </Source>
                )}

                {/* Permanent Barangay Nameplates (visible when zoomed into vicinity) */}
                {barangayLabels && layers.boundaries.visible && (
                    <Source id="barangay-label-points" type="geojson" data={barangayLabels}>
                        <Layer
                            id="barangay-labels"
                            type="symbol"
                            minzoom={12.5}
                            layout={{
                                "text-field": ["upcase", ["get", "name"]],
                                "text-font": ["Open Sans Bold", "Arial Unicode MS Bold"],
                                "text-size": ["interpolate", ["linear"], ["zoom"], 12.5, 10, 15, 13.5],
                                "text-letter-spacing": 0.06,
                                "text-max-width": 10,
                                "text-allow-overlap": false,
                                "text-padding": 4,
                            }}
                            paint={{
                                "text-color": isDark ? "#f8fafc" : "#0c4a6e",
                                "text-halo-color": isDark ? "rgba(15, 23, 42, 0.92)" : "rgba(255, 255, 255, 0.92)",
                                "text-halo-width": 2,
                                "text-halo-blur": 0.5,
                            }}
                        />
                    </Source>
                )}

                {/* Module 2: Localized Pio Duran Hazard Zones */}
                {hazards && layers.localizedHazards.visible && (
                    <Source id="localized-hazards" type="geojson" data={hazards}>
                        <Layer
                            id="localized-hazard-fill"
                            type="fill"
                            paint={{
                                "fill-color": [
                                    "match",
                                    ["get", "hazard_type"],
                                    "flood", "#0284c7",
                                    "landslide", "#ea580c",
                                    "storm_surge", "#7c3aed",
                                    "#dc2626",
                                ],
                                "fill-opacity": layers.localizedHazards.opacity,
                            }}
                        />
                        <Layer
                            id="localized-hazard-outline"
                            type="line"
                            paint={{
                                "line-color": [
                                    "match",
                                    ["get", "risk_level"],
                                    "HIGH", "#ef4444",
                                    "MODERATE", "#f59e0b",
                                    "#22c55e",
                                ],
                                "line-width": 2,
                                "line-dasharray": [2, 1.5],
                            }}
                        />
                    </Source>
                )}

                {/* Module 1: Color-Coded Critical Infrastructure + Labels */}
                {infrastructure && layers.infrastructure.visible && (
                    <Source id="pio-duran-infrastructure" type="geojson" data={infrastructure}>
                        <Layer
                            id="infrastructure-points"
                            type="circle"
                            paint={{
                                "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 5, 15, 9],
                                "circle-color": [
                                    "match",
                                    ["get", "amenity_type"],
                                    "hospital", "#ef4444",
                                    "clinic", "#f43f5e",
                                    "school", "#f59e0b",
                                    "townhall", "#0ea5e9",
                                    "police", "#6366f1",
                                    "fire_station", "#ea580c",
                                    "#2563eb",
                                ],
                                "circle-stroke-width": 2,
                                "circle-stroke-color": "#ffffff",
                            }}
                        />
                        <Layer
                            id="infrastructure-labels"
                            type="symbol"
                            minzoom={13}
                            layout={{
                                "text-field": ["get", "name"],
                                "text-size": 11,
                                "text-offset": [0, 1.3],
                                "text-anchor": "top",
                            }}
                            paint={{
                                "text-color": isDark ? "#f8fafc" : "#0f172a",
                                "text-halo-color": isDark ? "#0f172a" : "#ffffff",
                                "text-halo-width": 1.5,
                            }}
                        />
                    </Source>
                )}

                {/* Module 3: Live Weather & River Sensors with Halo */}
                {telemetry && layers.telemetry.visible && (
                    <Source id="telemetry-sensors" type="geojson" data={telemetry}>
                        <Layer
                            id="telemetry-halo"
                            type="circle"
                            paint={{
                                "circle-radius": 15,
                                "circle-color": [
                                    "match",
                                    ["get", "alert_level"],
                                    "CRITICAL", "#dc2626",
                                    "ADVISORY", "#f59e0b",
                                    "#10b981",
                                ],
                                "circle-opacity": 0.25,
                            }}
                        />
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
                                "circle-stroke-width": 2.5,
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
                                "circle-radius": 7.5,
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

                {/* Styled Dark Click Popup */}
                {popupInfo && (
                    <Popup
                        longitude={popupInfo.longitude}
                        latitude={popupInfo.latitude}
                        anchor="bottom"
                        onClose={() => setPopupInfo(null)}
                    >
                        <div style={{ fontSize: 12.5, color: "#f8fafc", minWidth: 185, maxWidth: 245 }}>
                            {popupInfo.layerId === "barangay-fill" && (
                                <>
                                    <div style={{ fontSize: 10, textTransform: "uppercase", color: "#38bdf8", fontWeight: 700 }}>
                                        Barangay Boundary
                                    </div>
                                    <div style={{ fontSize: 14, fontWeight: 700, marginTop: 2 }}>
                                        {popupInfo.properties.name}
                                    </div>
                                    <div style={{ color: "#94a3b8", marginTop: 4 }}>
                                        Pio Duran, Albay
                                    </div>
                                </>
                            )}

                            {popupInfo.layerId === "localized-hazard-fill" && (
                                <>
                                    <div style={{ fontSize: 10, textTransform: "uppercase", color: "#fb923c", fontWeight: 700 }}>
                                        {popupInfo.properties.hazard_type.replace("_", " ")} • {popupInfo.properties.risk_level} RISK
                                    </div>
                                    <div style={{ fontSize: 14, fontWeight: 700, marginTop: 2 }}>
                                        {popupInfo.properties.title}
                                    </div>
                                    <div style={{ color: "#94a3b8", marginTop: 4 }}>
                                        Brgy. {popupInfo.properties.barangay} ({popupInfo.properties.radius_m}m zone)
                                    </div>
                                    {popupInfo.properties.notes && (
                                        <p style={{ margin: "6px 0 0", color: "#cbd5e1" }}>{popupInfo.properties.notes}</p>
                                    )}
                                </>
                            )}

                            {popupInfo.layerId === "infrastructure-points" && (
                                <>
                                    <span
                                        style={{
                                            display: "inline-block",
                                            fontSize: 10,
                                            textTransform: "uppercase",
                                            fontWeight: 700,
                                            padding: "2px 7px",
                                            borderRadius: 999,
                                            background: "rgba(14, 165, 233, 0.2)",
                                            color: "#38bdf8",
                                            marginBottom: 4,
                                        }}
                                    >
                                        {popupInfo.properties.amenity_type}
                                    </span>
                                    <div style={{ fontSize: 14, fontWeight: 700 }}>
                                        {popupInfo.properties.name}
                                    </div>
                                </>
                            )}

                            {popupInfo.layerId === "telemetry-points" && (
                                <>
                                    <div style={{ fontSize: 10, textTransform: "uppercase", color: "#10b981", fontWeight: 700 }}>
                                        Live Telemetry Station
                                    </div>
                                    <div style={{ fontSize: 14, fontWeight: 700, marginTop: 2 }}>
                                        {popupInfo.properties.station_name}
                                    </div>
                                    <div style={{ marginTop: 6, display: "grid", gap: 3, color: "#cbd5e1" }}>
                                        <div>Alert: <b style={{ color: "#f8fafc" }}>{popupInfo.properties.alert_level}</b></div>
                                        <div>Rainfall: {popupInfo.properties.rainfall_mm_hr} mm/hr</div>
                                        <div>Water Level: {popupInfo.properties.water_level_m} m</div>
                                    </div>
                                </>
                            )}

                            {popupInfo.layerId === "report-points" && (
                                <>
                                    <div style={{ fontSize: 10, textTransform: "uppercase", color: "#f472b6", fontWeight: 700 }}>
                                        {popupInfo.properties.hazard_type} Report
                                    </div>
                                    <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 2 }}>
                                        Reported by {popupInfo.properties.reporter_name}
                                    </div>
                                    <div style={{ color: "#cbd5e1", marginTop: 4 }}>
                                        Depth: {popupInfo.properties.flood_depth_m} m • <b>{popupInfo.properties.validation_status}</b>
                                    </div>
                                    {popupInfo.properties.description && (
                                        <p style={{ margin: "6px 0", color: "#94a3b8" }}>{popupInfo.properties.description}</p>
                                    )}
                                    {popupInfo.properties.photo_url && (
                                        <img
                                            src={popupInfo.properties.photo_url}
                                            alt="Incident"
                                            style={{ width: "100%", borderRadius: 6, marginTop: 6 }}
                                        />
                                    )}
                                    <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                                        <button
                                            onClick={() => validateReport(popupInfo.properties.id, "VERIFIED")}
                                            style={{
                                                flex: 1,
                                                padding: "5px 8px",
                                                background: "#10b981",
                                                color: "#fff",
                                                border: "none",
                                                borderRadius: 6,
                                                fontSize: 11.5,
                                                fontWeight: 600,
                                                cursor: "pointer",
                                            }}
                                        >
                                            Verify
                                        </button>
                                        <button
                                            onClick={() => validateReport(popupInfo.properties.id, "DISMISSED")}
                                            style={{
                                                flex: 1,
                                                padding: "5px 8px",
                                                background: "#475569",
                                                color: "#fff",
                                                border: "none",
                                                borderRadius: 6,
                                                fontSize: 11.5,
                                                fontWeight: 600,
                                                cursor: "pointer",
                                            }}
                                        >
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