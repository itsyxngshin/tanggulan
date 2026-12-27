import { useEffect, useMemo, useRef, useState } from "react";
import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import MapCanvas, { Source, Layer, NavigationControl, Popup, Marker } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import LayerSidebar from "./LayerSidebar";
import ReportModal from "./ReportModal";
import HazardModal from "./HazardModal";
import ManagementPortal from "./ManagementPortal";
import AuthModal from "./AuthModal";
import BottomInfoPanel from "./BottomInfoPanel";
import { HAZARD_META, HazardIcon } from "./HazardIcons";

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
  "feature-roads",
  "feature-rivers",
  "feature-peaks",
  "infrastructure-points",
  "telemetry-points",
  "report-points",
];

export default function TanggulanMap() {
  const mapRef = useRef(null);
  const [basemap, setBasemap] = useState("street");
  const [boundaries, setBoundaries] = useState(null);
  const [hazards, setHazards] = useState(null);
  const [features, setFeatures] = useState(null);
  const [infrastructure, setInfrastructure] = useState(null);
  const [telemetry, setTelemetry] = useState(null);
  const [reports, setReports] = useState(null);
  const [popupInfo, setPopupInfo] = useState(null);

  // Bottom Public Data Panel & Evacuation Route
  const [bottomInfo, setBottomInfo] = useState(null);
  const [evacuationRoute, setEvacuationRoute] = useState(null);
  const [userCoords, setUserCoords] = useState(null);
  const [evacuating, setEvacuating] = useState(false);

  // Role-Based PIN Auth & Modals
  const [authSession, setAuthSession] = useState(null);
  const [pendingAuthAction, setPendingAuthAction] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [pickMode, setPickMode] = useState(null);
  const [pickedLocation, setPickedLocation] = useState(null);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showHazardModal, setShowHazardModal] = useState(false);
  const [showPortal, setShowPortal] = useState(false);

  const [layers, setLayers] = useState({
    boundaries: { label: "Barangay Boundaries", visible: true, hasOpacity: true, opacity: 0.14 },
    localizedHazards: { label: "Localized Hazard Zones", visible: true, hasOpacity: true, opacity: 0.35 },
    naturalFeatures: { label: "Roads, Rivers & Peaks", visible: true, hasOpacity: false, opacity: 1 },
    infrastructure: { label: "Critical Infrastructure", visible: true, hasOpacity: false, opacity: 1 },
    telemetry: { label: "Live Weather / River Sensors", visible: true, hasOpacity: false, opacity: 1 },
    reports: { label: "Field Incident Reports", visible: true, hasOpacity: false, opacity: 1 },
  });

  const isDark = basemap === "night" || basemap === "satellite";

  const loadAllData = async (signal) => {
    try {
      const [bRes, hRes, fRes, iRes, tRes, rRes] = await Promise.all([
        fetch(`${API_BASE}/api/boundaries`, { signal }),
        fetch(`${API_BASE}/api/hazards`, { signal }),
        fetch(`${API_BASE}/api/features`, { signal }),
        fetch(`${API_BASE}/api/infrastructure`, { signal }),
        fetch(`${API_BASE}/api/telemetry`, { signal }),
        fetch(`${API_BASE}/api/reports`, { signal }),
      ]);
      if (bRes.ok) setBoundaries(await bRes.json());
      if (hRes.ok) setHazards(await hRes.json());
      if (fRes.ok) setFeatures(await fRes.json());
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
          properties: { name: f.properties.name },
        })),
    };
  }, [boundaries]);

  const criticalCount = useMemo(
    () => telemetry?.features?.filter((f) => f.properties.alert_level === "CRITICAL").length || 0,
    [telemetry]
  );

  const pendingReportCount = useMemo(
    () => reports?.features?.filter((f) => f.properties.validation_status === "PENDING").length || 0,
    [reports]
  );

  const requireAuth = (actionFn) => {
    if (authSession) {
      actionFn();
    } else {
      setPendingAuthAction(() => actionFn);
      setShowAuthModal(true);
    }
  };

  const fetchBarangayProfile = async (name) => {
    try {
      const res = await fetch(`${API_BASE}/api/barangay-profile/${encodeURIComponent(name)}`);
      if (res.ok) {
        const data = await res.json();
        setBottomInfo({ type: "barangay", ...data });
      }
    } catch (err) {
      console.error("Failed to load barangay profile:", err);
    }
  };

  const handleSelectBarangay = (osmIdOrName) => {
    const target = barangayList.find(
      (b) =>
        String(b.osm_id) === String(osmIdOrName) ||
        b.name.toLowerCase() === String(osmIdOrName).toLowerCase()
    );
    if (target?.centroid_lon && target?.centroid_lat) {
      mapRef.current?.flyTo({
        center: [target.centroid_lon, target.centroid_lat],
        zoom: 13.8,
        duration: 1200,
      });
      fetchBarangayProfile(target.name);
    }
  };

  const handleEvacuateGPS = () => {
    if (!navigator.geolocation) {
      alert("Geolocation is not supported on this device.");
      return;
    }
    setEvacuating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const start_lat = pos.coords.latitude;
        const start_lon = pos.coords.longitude;
        setUserCoords({ lat: start_lat, lon: start_lon });
        try {
          const res = await fetch(`${API_BASE}/api/evacuate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ start_lat, start_lon }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.detail || "Could not compute evacuation route.");
          setEvacuationRoute(data);
          mapRef.current?.flyTo({ center: [start_lon, start_lat], zoom: 14, duration: 1200 });
        } catch (err) {
          alert(err.message);
        } finally {
          setEvacuating(false);
        }
      },
      () => {
        setEvacuating(false);
        alert("Location access denied. Please enable GPS to compute your evacuation route.");
      }
    );
  };

  const handleFocusLocation = (lon, lat, layerId, properties) => {
    mapRef.current?.flyTo({ center: [lon, lat], zoom: 15, duration: 1100 });
    setPopupInfo({ longitude: lon, latitude: lat, layerId, properties });
  };

  const handleMapClick = (event) => {
    if (pickMode) {
      const brgyFeature = event.features?.find((f) => f.layer.id === "barangay-fill");
      setPickedLocation({
        lat: event.lngLat.lat,
        lon: event.lngLat.lng,
        barangay: brgyFeature?.properties?.name || pickedLocation?.barangay || "",
      });
      return;
    }

    const feature = event.features?.[0];
    if (!feature) {
      setPopupInfo(null);
      return;
    }

    // Open Bottom Public Data Panel for natural features (roads, rivers, peaks)
    if (["feature-roads", "feature-rivers", "feature-peaks"].includes(feature.layer.id)) {
      setBottomInfo({ type: "feature", ...feature.properties });
      setPopupInfo(null);
      return;
    }

    // Open Bottom Public Data Panel for barangays (population + topography)
    if (feature.layer.id === "barangay-fill") {
      fetchBarangayProfile(feature.properties.name);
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

  const confirmPickedLocation = () => {
    if (pickMode === "report") setShowReportModal(true);
    if (pickMode === "hazard") setShowHazardModal(true);
    setPickMode(null);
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
        onStartReportPin={() => {
          setPopupInfo(null);
          setPickMode("report");
        }}
        onStartHazardPin={() =>
          requireAuth(() => {
            setPopupInfo(null);
            setPickMode("hazard");
          })
        }
        onOpenPortal={() => requireAuth(() => setShowPortal(true))}
        onEvacuateGPS={handleEvacuateGPS}
        evacuating={evacuating}
        authSession={authSession}
        onLogout={() => setAuthSession(null)}
        pendingReportCount={pendingReportCount}
        apiBase={API_BASE}
        criticalCount={criticalCount}
      />

      {/* Floating Pinpoint Banner */}
      {pickMode && (
        <div
          style={{
            position: "absolute",
            top: 14,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 35,
            background: "rgba(15, 23, 42, 0.94)",
            backdropFilter: "blur(10px)",
            color: "#f8fafc",
            padding: "10px 16px",
            borderRadius: 12,
            border: `1.5px solid ${pickMode === "hazard" ? "#f97316" : "#0ea5e9"}`,
            boxShadow: "0 10px 28px rgba(0,0,0,0.45)",
            display: "flex",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
            fontFamily: "system-ui, -apple-system, sans-serif",
            fontSize: 13,
          }}
        >
          <span>
            {pickedLocation
              ? `Pinned: ${pickedLocation.lat.toFixed(5)}, ${pickedLocation.lon.toFixed(5)}${
                  pickedLocation.barangay ? ` (Brgy. ${pickedLocation.barangay})` : ""
                }`
              : `Click on the map to pinpoint the ${pickMode === "hazard" ? "hazard zone" : "incident"} location`}
          </span>
          <div style={{ display: "flex", gap: 6 }}>
            {pickedLocation && (
              <button
                onClick={confirmPickedLocation}
                style={{
                  padding: "6px 12px",
                  borderRadius: 7,
                  border: "none",
                  background: pickMode === "hazard" ? "#f97316" : "#0ea5e9",
                  color: "#fff",
                  fontWeight: 700,
                  fontSize: 12,
                  cursor: "pointer",
                }}
              >
                Confirm Pin
              </button>
            )}
            <button
              onClick={() => {
                setPickMode(null);
                setPickedLocation(null);
              }}
              style={{
                padding: "6px 10px",
                borderRadius: 7,
                border: "none",
                background: "#334155",
                color: "#e2e8f0",
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <MapCanvas
        ref={mapRef}
        initialViewState={INITIAL_VIEW}
        minZoom={10}
        maxZoom={17}
        maxBounds={ALBAY_BOUNDS}
        fadeDuration={0}
        cursor={pickMode ? "crosshair" : "grab"}
        style={{ width: "100%", height: "100%" }}
        mapStyle={BASEMAP_STYLES[basemap]}
        interactiveLayerIds={INTERACTIVE_LAYERS}
        onClick={handleMapClick}
      >
        <NavigationControl position="top-right" />

        {/* Official PSA/NAMRIA Pio Duran Barangay Boundaries */}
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
              paint={{ "line-color": isDark ? "#38bdf8" : "#0369a1", "line-width": 1.8 }}
            />
          </Source>
        )}

        {/* Roads, Rivers & Natural Features (Prominent in Satellite Mode) */}
        {features && layers.naturalFeatures.visible && (
          <Source id="pio-duran-features" type="geojson" data={features}>
            <Layer
              id="feature-roads"
              type="line"
              filter={["==", ["get", "category"], "road"]}
              paint={{
                "line-color": basemap === "satellite" ? "#facc15" : "#64748b",
                "line-width": basemap === "satellite" ? 2.4 : 1.2,
                "line-opacity": basemap === "satellite" ? 0.9 : 0.45,
              }}
            />
            <Layer
              id="feature-rivers"
              type="line"
              filter={["==", ["get", "category"], "river"]}
              paint={{
                "line-color": "#22d3ee",
                "line-width": basemap === "satellite" ? 2.8 : 1.8,
                "line-opacity": 0.9,
              }}
            />
            <Layer
              id="feature-peaks"
              type="circle"
              filter={["==", ["get", "category"], "peak"]}
              paint={{
                "circle-radius": 6,
                "circle-color": "#10b981",
                "circle-stroke-width": 2,
                "circle-stroke-color": "#ffffff",
              }}
            />
            <Layer
              id="feature-peak-labels"
              type="symbol"
              minzoom={12}
              filter={["==", ["get", "category"], "peak"]}
              layout={{
                "text-field": ["get", "name"],
                "text-size": 11,
                "text-offset": [0, 1.2],
                "text-anchor": "top",
              }}
              paint={{
                "text-color": "#6ee7b7",
                "text-halo-color": "#0f172a",
                "text-halo-width": 1.5,
              }}
            />
          </Source>
        )}

        {/* Permanent Barangay Nameplates */}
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

        {/* Localized Pio Duran Hazard Zones */}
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

        {/* Active Hazard-Aware Evacuation Route */}
        {evacuationRoute?.geometry && (
          <Source id="evacuation-route" type="geojson" data={evacuationRoute.geometry}>
            <Layer
              id="evacuation-route-casing"
              type="line"
              paint={{ "line-color": "#064e3b", "line-width": 8, "line-opacity": 0.85 }}
            />
            <Layer
              id="evacuation-route-line"
              type="line"
              paint={{
                "line-color": evacuationRoute.hazard_intersections === 0 ? "#22c55e" : "#f59e0b",
                "line-width": 4.5,
              }}
            />
          </Source>
        )}

        {/* User Current GPS Marker when Evacuation Route is Active */}
        {userCoords && evacuationRoute && (
          <Marker longitude={userCoords.lon} latitude={userCoords.lat} anchor="center">
            <div
              title="Your Current Location"
              style={{
                width: 16,
                height: 16,
                borderRadius: "50%",
                background: "#22c55e",
                border: "3px solid #ffffff",
                boxShadow: "0 0 0 6px rgba(34, 197, 94, 0.35)",
              }}
            />
          </Marker>
        )}

        {/* Custom Hazard Logo Markers */}
        {hazards &&
          layers.localizedHazards.visible &&
          hazards.features.map((feat) => {
            const p = feat.properties;
            if (!p.center_lon || !p.center_lat) return null;
            const meta = HAZARD_META[p.hazard_type] || HAZARD_META.flood;
            return (
              <Marker
                key={`hz-${p.id}`}
                longitude={Number(p.center_lon)}
                latitude={Number(p.center_lat)}
                anchor="center"
                onClick={(e) => {
                  e.originalEvent.stopPropagation();
                  setPopupInfo({
                    longitude: Number(p.center_lon),
                    latitude: Number(p.center_lat),
                    layerId: "localized-hazard-fill",
                    properties: p,
                  });
                }}
              >
                <div
                  title={`${p.title} (${meta.label})`}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: "50%",
                    background: meta.color,
                    border: "2px solid #ffffff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    boxShadow: "0 3px 10px rgba(0,0,0,0.45)",
                    cursor: "pointer",
                  }}
                >
                  <HazardIcon type={p.hazard_type} size={14} />
                </div>
              </Marker>
            );
          })}

        {/* Draggable Pinpoint Marker */}
        {pickMode && pickedLocation && (
          <Marker
            longitude={pickedLocation.lon}
            latitude={pickedLocation.lat}
            anchor="bottom"
            draggable
            onDragEnd={(e) =>
              setPickedLocation((prev) => ({
                ...prev,
                lat: e.lngLat.lat,
                lon: e.lngLat.lng,
              }))
            }
          >
            <div
              style={{
                width: 30,
                height: 30,
                borderRadius: "50% 50% 50% 0",
                transform: "rotate(-45deg)",
                background: pickMode === "hazard" ? "#f97316" : "#0ea5e9",
                border: "3px solid #ffffff",
                boxShadow: "0 4px 14px rgba(0,0,0,0.5)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#ffffff" }} />
            </div>
          </Marker>
        )}

        {/* Critical Infrastructure */}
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

        {/* Live Telemetry Sensors */}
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

        {/* Field Incident Reports */}
        {reports && layers.reports.visible && (
          <Source id="field-reports" type="geojson" data={reports}>
            <Layer
              id="report-points"
              type="circle"
              paint={{
                "circle-radius": 8,
                "circle-color": [
                  "match",
                  ["get", "validation_status"],
                  "VERIFIED", "#10b981",
                  "DISMISSED", "#64748b",
                  "#ec4899",
                ],
                "circle-stroke-width": 2.5,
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
            <div style={{ fontSize: 12.5, color: "#f8fafc", minWidth: 190, maxWidth: 250 }}>
              {popupInfo.layerId === "localized-hazard-fill" && (
                <>
                  <div style={{ fontSize: 10, textTransform: "uppercase", color: "#fb923c", fontWeight: 700 }}>
                    {(HAZARD_META[popupInfo.properties.hazard_type]?.label || popupInfo.properties.hazard_type)} •{" "}
                    {popupInfo.properties.risk_level} RISK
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
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{popupInfo.properties.name}</div>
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
                    {HAZARD_META[popupInfo.properties.hazard_type]?.label || popupInfo.properties.hazard_type} Report
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 2 }}>
                    Reported by {popupInfo.properties.reporter_name}
                  </div>
                  <div style={{ color: "#cbd5e1", marginTop: 4 }}>
                    Brgy. {popupInfo.properties.barangay || "Unspecified"} • <b>{popupInfo.properties.validation_status}</b>
                  </div>
                  {Number(popupInfo.properties.flood_depth_m) > 0 && (
                    <div style={{ color: "#cbd5e1", marginTop: 2 }}>
                      Depth: {popupInfo.properties.flood_depth_m} m
                    </div>
                  )}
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
                  {authSession && (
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
                  )}
                </>
              )}
            </div>
          </Popup>
        )}
      </MapCanvas>

      {/* Bottom Public Data & Evacuation Route Panel */}
      <BottomInfoPanel
        info={bottomInfo}
        evacuationRoute={evacuationRoute}
        onClearRoute={() => {
          setEvacuationRoute(null);
          setUserCoords(null);
        }}
        onClose={() => setBottomInfo(null)}
      />

      {/* Role-Based PIN Auth Modal */}
      {showAuthModal && (
        <AuthModal
          apiBase={API_BASE}
          barangays={barangayList}
          onAuthenticated={(session) => {
            setAuthSession(session);
            if (pendingAuthAction) {
              pendingAuthAction();
              setPendingAuthAction(null);
            }
          }}
          onClose={() => {
            setShowAuthModal(false);
            setPendingAuthAction(null);
          }}
        />
      )}

      {/* Ground-Truth Report Modal */}
      {showReportModal && (
        <ReportModal
          apiBase={API_BASE}
          barangays={barangayList}
          pickedLocation={pickedLocation}
          onPickOnMap={() => {
            setShowReportModal(false);
            setPickMode("report");
          }}
          onClose={() => {
            setShowReportModal(false);
            setPickedLocation(null);
          }}
          onSubmitted={() => {
            setPickedLocation(null);
            loadAllData();
          }}
        />
      )}

      {/* Localized Hazard Modal */}
      {showHazardModal && (
        <HazardModal
          apiBase={API_BASE}
          barangays={barangayList}
          pickedLocation={pickedLocation}
          onPickOnMap={() => {
            setShowHazardModal(false);
            setPickMode("hazard");
          }}
          onClose={() => {
            setShowHazardModal(false);
            setPickedLocation(null);
          }}
          onSubmitted={() => {
            setPickedLocation(null);
            loadAllData();
          }}
        />
      )}

      {/* DRR Management Portal */}
      {showPortal && (
        <ManagementPortal
          barangays={barangayList}
          reports={reports}
          hazards={hazards}
          apiBase={API_BASE}
          onClose={() => setShowPortal(false)}
          onValidateReport={validateReport}
          onFocusLocation={handleFocusLocation}
          onFocusBarangay={handleSelectBarangay}
        />
      )}
    </div>
  );
}