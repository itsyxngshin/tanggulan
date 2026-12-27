import { useEffect, useState } from "react";
import Map, { Source, Layer, NavigationControl } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";

const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

const boundaryFillLayer = {
    id: "barangay-fill",
    type: "fill",
    paint: {
        "fill-color": "#0ea5e9",
        "fill-opacity": 0.12,
    },
};

const boundaryLineLayer = {
    id: "barangay-outline",
    type: "line",
    paint: {
        "line-color": "#0369a1",
        "line-width": 1.5,
    },
};

const infrastructureLayer = {
    id: "infrastructure-points",
    type: "circle",
    paint: {
        "circle-radius": 6,
        "circle-color": "#ef4444",
        "circle-stroke-width": 1.5,
        "circle-stroke-color": "#ffffff",
    },
};

export default function TanggulanMap() {
    const [boundaries, setBoundaries] = useState(null);
    const [infrastructure, setInfrastructure] = useState(null);

    useEffect(() => {
        fetch(`${API_BASE}/api/boundaries`)
            .then((res) => res.json())
            .then(setBoundaries)
            .catch((err) => console.error("Failed to load boundaries:", err));

        fetch(`${API_BASE}/api/infrastructure`)
            .then((res) => res.json())
            .then(setInfrastructure)
            .catch((err) => console.error("Failed to load infrastructure:", err));
    }, []);

    return (
        <div style={{ width: "100vw", height: "100vh" }}>
            <NavigationControl position="top-right" />

            {boundaries && (
                <Source id="pio-duran-boundaries" type="geojson" data={boundaries}>
                    <Layer {...boundaryFillLayer} />
                    <Layer {...boundaryLineLayer} />
                </Source>
            )}

            {infrastructure && (
                <Source id="pio-duran-infrastructure" type="geojson" data={infrastructure}>
                    <Layer {...infrastructureLayer} />
                </Source>
            )}
        </Map>
    </div >
  );
}