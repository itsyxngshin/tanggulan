import { useEffect, useState } from "react";
import MapCanvas, { Source, Layer, NavigationControl } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";

const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

const INITIAL_VIEW = {
    longitude: 123.4439,
    latitude: 13.0289,
    zoom: 12,
};

const MAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";

const LAYERS = {
    boundaryFill: {
        id: "barangay-fill",
        type: "fill",
        paint: {
            "fill-color": "#0ea5e9",
            "fill-opacity": 0.12,
        },
    },
    boundaryOutline: {
        id: "barangay-outline",
        type: "line",
        paint: {
            "line-color": "#0369a1",
            "line-width": 1.5,
        },
    },
    infrastructure: {
        id: "infrastructure-points",
        type: "circle",
        paint: {
            "circle-radius": 6,
            "circle-color": "#ef4444",
            "circle-stroke-width": 1.5,
            "circle-stroke-color": "#ffffff",
        },
    },
};

export default function TanggulanMap() {
    const [boundaries, setBoundaries] = useState(null);
    const [infrastructure, setInfrastructure] = useState(null);

    useEffect(() => {
        const controller = new AbortController();

        async function loadLayers() {
            try {
                const [boundaryRes, infraRes] = await Promise.all([
                    fetch(`${API_BASE}/api/boundaries`, { signal: controller.signal }),
                    fetch(`${API_BASE}/api/infrastructure`, { signal: controller.signal }),
                ]);

                if (boundaryRes.ok) setBoundaries(await boundaryRes.json());
                if (infraRes.ok) setInfrastructure(await infraRes.json());
            } catch (err) {
                if (err.name !== "AbortError") {
                    console.error("Failed to load map layers:", err);
                }
            }
        }

        loadLayers();
        return () => controller.abort();
    }, []);

    return (
        <div style={{ width: "100vw", height: "100vh" }}>
            <MapCanvas
                initialViewState={INITIAL_VIEW}
                style={{ width: "100%", height: "100%" }}
                mapStyle={MAP_STYLE}
            >
                <NavigationControl position="top-right" />

                {boundaries && (
                    <Source id="pio-duran-boundaries" type="geojson" data={boundaries}>
                        <Layer {...LAYERS.boundaryFill} />
                        <Layer {...LAYERS.boundaryOutline} />
                    </Source>
                )}

                {infrastructure && (
                    <Source id="pio-duran-infrastructure" type="geojson" data={infrastructure}>
                        <Layer {...LAYERS.infrastructure} />
                    </Source>
                )}
            </MapCanvas>
        </div>
    );
}