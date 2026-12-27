import csv
import io
import os
from datetime import datetime, timezone
from typing import Optional

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Header, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import create_engine, text

load_dotenv()

app = FastAPI(title="Tanggulan - Pio Duran DRR API")

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")
CRON_SECRET = os.getenv("CRON_SECRET", "")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_URL, "http://localhost:5173"],
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=500)

engine = create_engine(os.getenv("DATABASE_URL"), pool_pre_ping=True)

MDRRMO_PIN = os.getenv("MDRRMO_PIN", "2026-MDRRMO")
BARANGAY_PIN = os.getenv("BARANGAY_PIN", "2026-BRGY")


class PinAuthRequest(BaseModel):
    pin: str
    barangay: Optional[str] = None


class EvacuateRequest(BaseModel):
    start_lat: float
    start_lon: float


# --- Role-Based PIN Verification ---
@app.post("/api/auth/verify-pin")
def verify_pin(payload: PinAuthRequest):
    pin = payload.pin.strip()
    if pin == MDRRMO_PIN:
        return {"authorized": True, "role": "MDRRMO", "barangay": "ALL"}
    if pin == BARANGAY_PIN:
        if not payload.barangay:
            raise HTTPException(status_code=400, detail="Please select your barangay.")
        return {"authorized": True, "role": "BARANGAY", "barangay": payload.barangay}
    raise HTTPException(status_code=401, detail="Invalid LGU / Barangay PIN.")


# --- Roads, Rivers & Natural Features (for Satellite Mode & Bottom Panel) ---
@app.get("/api/features")
def get_natural_features(response: Response):
    response.headers["Cache-Control"] = "public, s-maxage=3600, stale-while-revalidate=86400"
    sql = text("""
        SELECT jsonb_build_object(
            'type', 'FeatureCollection',
            'features', COALESCE(jsonb_agg(
                jsonb_build_object(
                    'type', 'Feature',
                    'geometry', extensions.ST_AsGeoJSON(geom, 5)::jsonb,
                    'properties', jsonb_build_object(
                        'osm_id', osm_id,
                        'name', name,
                        'category', category,
                        'sub_type', sub_type,
                        'elevation_m', elevation_m,
                        'length_km', CASE
                            WHEN extensions.ST_GeometryType(geom) = 'ST_LineString'
                            THEN ROUND((extensions.ST_Length(geom::extensions.geography) / 1000.0)::numeric, 2)
                            ELSE NULL
                        END
                    )
                )
            ), '[]'::jsonb)
        ) AS geojson
        FROM public.pio_duran_features;
    """)
    with engine.connect() as conn:
        return conn.execute(sql).scalar()


# --- Barangay Public Profile (Area + Population + Topography) ---
@app.get("/api/barangay-profile/{name}")
def get_barangay_profile(name: str):
    sql = text("""
        SELECT
            b.name,
            ROUND((extensions.ST_Area(b.geom::extensions.geography) / 1000000.0)::numeric, 2) AS area_sqkm,
            p.population_2020,
            COALESCE(p.terrain_type, 'Albay Coastal / Upland Terrain') AS terrain_type,
            COALESCE(p.elevation_range, 'Data pending NAMRIA DEM') AS elevation_range,
            p.notes,
            (SELECT COUNT(*) FROM public.localized_hazards h WHERE LOWER(h.barangay) = LOWER(b.name)) AS hazard_count,
            (SELECT COUNT(*) FROM public.field_reports r WHERE LOWER(r.barangay) = LOWER(b.name)) AS report_count
        FROM public.pio_duran_boundaries b
        LEFT JOIN public.barangay_profiles p ON LOWER(p.barangay_name) = LOWER(b.name)
        WHERE LOWER(b.name) = LOWER(:bname)
        LIMIT 1;
    """)
    with engine.connect() as conn:
        row = conn.execute(sql, {"bname": name}).mappings().first()
    if not row:
        raise HTTPException(status_code=404, detail="Barangay not found")
    return dict(row)


# --- Hazard-Aware Evacuation Route Optimization (OSRM + PostGIS) ---
@app.post("/api/evacuate")
async def compute_safe_evacuation_route(req: EvacuateRequest):
    # 1. Find top 4 nearest evacuation centers (schools/townhalls/civic) NOT inside a HIGH-risk hazard zone
    sql_centers = text("""
        SELECT
            i.name,
            i.amenity_type,
            extensions.ST_X(i.geom) AS lon,
            extensions.ST_Y(i.geom) AS lat,
            ROUND(extensions.ST_Distance(
                i.geom::extensions.geography,
                extensions.ST_SetSRID(extensions.ST_MakePoint(:lon, :lat), 4326)::extensions.geography
            )::numeric, 0) AS straight_m
        FROM public.pio_duran_infrastructure i
        WHERE i.amenity_type IN ('school', 'townhall', 'civic', 'hospital')
          AND NOT EXISTS (
              SELECT 1 FROM public.localized_hazards h
              WHERE h.risk_level = 'HIGH'
                AND extensions.ST_DWithin(i.geom::extensions.geography, h.geom::extensions.geography, h.radius_m)
          )
        ORDER BY straight_m ASC
        LIMIT 4;
    """)
    with engine.connect() as conn:
        centers = conn.execute(sql_centers, {"lat": req.start_lat, "lon": req.start_lon}).mappings().all()

    if not centers:
        raise HTTPException(status_code=404, detail="No safe evacuation centers found nearby.")

    best_option = None
    async with httpx.AsyncClient(timeout=15) as client:
        for center in centers:
            osrm_url = (
                f"https://router.project-osrm.org/route/v1/driving/"
                f"{req.start_lon},{req.start_lat};{center['lon']},{center['lat']}"
                f"?overview=full&geometries=geojson&alternatives=true"
            )
            r = await client.get(osrm_url)
            if not r.is_success:
                continue
            for route in r.json().get("routes", []):
                # 2. Check if this road polyline intersects any localized hazard zone in PostGIS
                check_sql = text("""
                    SELECT COUNT(*) FROM public.localized_hazards h
                    WHERE extensions.ST_Intersects(
                        extensions.ST_SetSRID(extensions.ST_GeomFromGeoJSON(:route_geom), 4326),
                        extensions.ST_Buffer(h.geom::extensions.geography, h.radius_m)::extensions.geometry
                    );
                """)
                import json
                with engine.connect() as conn:
                    hazard_hits = conn.execute(check_sql, {"route_geom": json.dumps(route["geometry"])}).scalar()

                candidate = {
                    "destination_name": center["name"],
                    "destination_type": center["amenity_type"],
                    "destination_coords": [center["lon"], center["lat"]],
                    "distance_km": round(route["distance"] / 1000.0, 2),
                    "duration_min": max(1, round(route["duration"] / 60.0)),
                    "hazard_intersections": int(hazard_hits),
                    "safety_status": "SAFE ROUTE" if hazard_hits == 0 else f"CAUTION ({hazard_hits} hazard zone crossed)",
                    "geometry": route["geometry"],
                }

                # Prioritize 0 hazard intersections first, then shortest duration
                if best_option is None or (
                    (candidate["hazard_intersections"], candidate["duration_min"])
                    < (best_option["hazard_intersections"], best_option["duration_min"])
                ):
                    best_option = candidate

    if not best_option:
        raise HTTPException(status_code=502, detail="Routing service unavailable. Try again.")
    return best_option


# --- Pydantic Models ---
class LocalizedHazardCreate(BaseModel):
    title: str
    barangay: Optional[str] = ""
    hazard_type: str  # 'flood' | 'landslide' | 'storm_surge' | 'fault'
    risk_level: str = "HIGH"  # 'LOW' | 'MODERATE' | 'HIGH'
    radius_m: int = 250
    notes: Optional[str] = ""
    latitude: float
    longitude: float


class FieldReportCreate(BaseModel):
    reporter_name: str
    barangay: Optional[str] = ""
    hazard_type: str
    flood_depth_m: float = 0.0
    description: Optional[str] = ""
    photo_url: Optional[str] = None
    latitude: float
    longitude: float


class ValidationUpdate(BaseModel):
    validation_status: str  # 'VERIFIED' | 'DISMISSED' | 'PENDING'


# --- Health ---
@app.get("/api/health")
def health_check():
    return {"project": "Tanggulan", "status": "Active", "location": "Pio Duran"}


# --- Module 1: Boundaries & Infrastructure ---
@app.get("/api/boundaries")
def get_boundaries(response: Response):
    response.headers["Cache-Control"] = "public, s-maxage=3600, stale-while-revalidate=86400"
    sql = text("""
        SELECT jsonb_build_object(
            'type', 'FeatureCollection',
            'features', COALESCE(jsonb_agg(
                jsonb_build_object(
                    'type', 'Feature',
                    'geometry', extensions.ST_AsGeoJSON(
                        extensions.ST_SimplifyPreserveTopology(geom, 0.0001),
                        5
                    )::jsonb,
                    'properties', jsonb_build_object(
                        'osm_id', osm_id,
                        'name', name,
                        'admin_level', admin_level,
                        'centroid_lon', ROUND(extensions.ST_X(extensions.ST_Centroid(geom))::numeric, 5),
                        'centroid_lat', ROUND(extensions.ST_Y(extensions.ST_Centroid(geom))::numeric, 5)
                    )
                )
            ), '[]'::jsonb)
        ) AS geojson
        FROM public.pio_duran_boundaries;
    """)
    with engine.connect() as conn:
        return conn.execute(sql).scalar()


@app.get("/api/infrastructure")
def get_infrastructure(response: Response):
    response.headers["Cache-Control"] = "public, s-maxage=3600, stale-while-revalidate=86400"
    sql = text("""
        SELECT jsonb_build_object(
            'type', 'FeatureCollection',
            'features', COALESCE(jsonb_agg(
                jsonb_build_object(
                    'type', 'Feature',
                    'geometry', extensions.ST_AsGeoJSON(geom, 5)::jsonb,
                    'properties', jsonb_build_object(
                        'osm_id', osm_id,
                        'name', name,
                        'amenity_type', amenity_type
                    )
                )
            ), '[]'::jsonb)
        ) AS geojson
        FROM public.pio_duran_infrastructure;
    """)
    with engine.connect() as conn:
        return conn.execute(sql).scalar()


# --- Module 2: Localized Hazard Zones (PostGIS ST_Buffer) ---
@app.get("/api/hazards")
def get_localized_hazards():
    sql = text("""
        SELECT jsonb_build_object(
            'type', 'FeatureCollection',
            'features', COALESCE(jsonb_agg(
                jsonb_build_object(
                    'type', 'Feature',
                    'geometry', extensions.ST_AsGeoJSON(
                        extensions.ST_Buffer(geom::extensions.geography, radius_m)::extensions.geometry,
                        5
                    )::jsonb,
                    'properties', jsonb_build_object(
                        'id', id,
                        'title', title,
                        'barangay', barangay,
                        'hazard_type', hazard_type,
                        'risk_level', risk_level,
                        'radius_m', radius_m,
                        'notes', notes,
                        'center_lon', ROUND(extensions.ST_X(geom)::numeric, 6),
                        'center_lat', ROUND(extensions.ST_Y(geom)::numeric, 6)
                    )
                )
            ), '[]'::jsonb)
        ) AS geojson
        FROM public.localized_hazards;
    """)
    with engine.connect() as conn:
        return conn.execute(sql).scalar()

@app.post("/api/hazards")
def create_localized_hazard(hazard: LocalizedHazardCreate):
    sql = text("""
        INSERT INTO public.localized_hazards
            (title, barangay, hazard_type, risk_level, radius_m, notes, geom)
        VALUES
            (:title, :barangay, :hazard_type, :risk_level, :radius_m, :notes,
             extensions.ST_SetSRID(extensions.ST_MakePoint(:lon, :lat), 4326))
        RETURNING id;
    """)
    with engine.begin() as conn:
        new_id = conn.execute(sql, {
            **hazard.model_dump(exclude={"latitude", "longitude"}),
            "lat": hazard.latitude,
            "lon": hazard.longitude,
        }).scalar()
    return {"id": new_id, "status": "created"}


# --- Module 3: Live Weather & Telemetry (Cron + GeoJSON) ---
def compute_alert_level(rainfall_mm_hr: float, water_level_m: float) -> str:
    if rainfall_mm_hr >= 30.0 or water_level_m >= 3.5:
        return "CRITICAL"
    if rainfall_mm_hr >= 15.0 or water_level_m >= 2.0:
        return "ADVISORY"
    return "NORMAL"


@app.get("/api/cron/ingest-telemetry")
async def ingest_telemetry(authorization: Optional[str] = Header(default=None)):
    if CRON_SECRET and authorization != f"Bearer {CRON_SECRET}":
        raise HTTPException(status_code=401, detail="Unauthorized cron call")

    stations = [
        {"id": "PD-POB-01", "name": "Pio Duran Poblacion AWS", "type": "weather_station", "lat": 13.0289, "lon": 123.4439},
        {"id": "PD-PORT-02", "name": "Pio Duran Port Tide/Rain", "type": "water_level", "lat": 13.0235, "lon": 123.4412},
        {"id": "PD-UP-03", "name": "Brgy. Malapay Upland Gauge", "type": "rain_gauge", "lat": 13.0620, "lon": 123.4610},
    ]

    inserted = 0
    async with httpx.AsyncClient(timeout=15) as client:
        for st in stations:
            resp = await client.get(
                "https://api.open-meteo.com/v1/forecast",
                params={"latitude": st["lat"], "longitude": st["lon"], "current": "rain"},
            )
            rain = float(resp.json().get("current", {}).get("rain", 0.0)) if resp.is_success else 0.0
            water_level = round(0.8 + (rain * 0.05), 2) if st["type"] == "water_level" else 0.0
            alert = compute_alert_level(rain, water_level)

            sql = text("""
                INSERT INTO public.telemetry_readings
                    (station_id, station_name, sensor_type, rainfall_mm_hr, water_level_m, alert_level, recorded_at, geom)
                VALUES
                    (:sid, :sname, :stype, :rain, :wl, :alert, :ts,
                     extensions.ST_SetSRID(extensions.ST_MakePoint(:lon, :lat), 4326))
            """)
            with engine.begin() as conn:
                conn.execute(sql, {
                    "sid": st["id"], "sname": st["name"], "stype": st["type"],
                    "rain": rain, "wl": water_level, "alert": alert,
                    "ts": datetime.now(timezone.utc), "lon": st["lon"], "lat": st["lat"],
                })
            inserted += 1

    return {"status": "ok", "stations_ingested": inserted}


@app.get("/api/telemetry")
def get_latest_telemetry():
    sql = text("""
        WITH latest AS (
            SELECT DISTINCT ON (station_id)
                station_id, station_name, sensor_type, rainfall_mm_hr, water_level_m, alert_level, recorded_at, geom
            FROM public.telemetry_readings
            ORDER BY station_id, recorded_at DESC
        )
        SELECT jsonb_build_object(
            'type', 'FeatureCollection',
            'features', COALESCE(jsonb_agg(
                jsonb_build_object(
                    'type', 'Feature',
                    'geometry', extensions.ST_AsGeoJSON(geom, 5)::jsonb,
                    'properties', jsonb_build_object(
                        'station_id', station_id,
                        'station_name', station_name,
                        'sensor_type', sensor_type,
                        'rainfall_mm_hr', rainfall_mm_hr,
                        'water_level_m', water_level_m,
                        'alert_level', alert_level,
                        'recorded_at', recorded_at
                    )
                )
            ), '[]'::jsonb)
        ) AS geojson
        FROM latest;
    """)
    with engine.connect() as conn:
        return conn.execute(sql).scalar()


# --- Module 4: Field Reporting, Validation & CSV Export ---
@app.get("/api/reports")
def get_field_reports():
    sql = text("""
        SELECT jsonb_build_object(
            'type', 'FeatureCollection',
            'features', COALESCE(jsonb_agg(
                jsonb_build_object(
                    'type', 'Feature',
                    'geometry', extensions.ST_AsGeoJSON(geom, 5)::jsonb,
                    'properties', jsonb_build_object(
                        'id', id,
                        'reporter_name', reporter_name,
                        'barangay', barangay,
                        'hazard_type', hazard_type,
                        'flood_depth_m', flood_depth_m,
                        'description', description,
                        'photo_url', photo_url,
                        'validation_status', validation_status,
                        'created_at', created_at
                    )
                )
            ), '[]'::jsonb)
        ) AS geojson
        FROM public.field_reports;
    """)
    with engine.connect() as conn:
        return conn.execute(sql).scalar()


@app.post("/api/reports")
def create_field_report(report: FieldReportCreate):
    sql = text("""
        INSERT INTO public.field_reports
            (reporter_name, barangay, hazard_type, flood_depth_m, description, photo_url, geom)
        VALUES
            (:reporter_name, :barangay, :hazard_type, :flood_depth_m, :description, :photo_url,
             extensions.ST_SetSRID(extensions.ST_MakePoint(:lon, :lat), 4326))
        RETURNING id;
    """)
    with engine.begin() as conn:
        new_id = conn.execute(sql, {
            **report.model_dump(exclude={"latitude", "longitude"}),
            "lat": report.latitude,
            "lon": report.longitude,
        }).scalar()
    return {"id": new_id, "status": "created"}


@app.patch("/api/reports/{report_id}/validate")
def validate_field_report(report_id: int, payload: ValidationUpdate):
    if payload.validation_status not in {"VERIFIED", "DISMISSED", "PENDING"}:
        raise HTTPException(status_code=400, detail="Invalid validation status")
    sql = text("""
        UPDATE public.field_reports
        SET validation_status = :status
        WHERE id = :rid
        RETURNING id;
    """)
    with engine.begin() as conn:
        updated = conn.execute(sql, {"status": payload.validation_status, "rid": report_id}).scalar()
    if not updated:
        raise HTTPException(status_code=404, detail="Report not found")
    return {"id": updated, "validation_status": payload.validation_status}


@app.get("/api/reports/export.csv")
def export_reports_csv():
    sql = text("""
        SELECT id, created_at, reporter_name, barangay, hazard_type, flood_depth_m,
               validation_status, description,
               extensions.ST_Y(geom) AS lat, extensions.ST_X(geom) AS lon
        FROM public.field_reports
        ORDER BY created_at DESC;
    """)
    with engine.connect() as conn:
        rows = conn.execute(sql).fetchall()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["ID", "Timestamp", "Reporter", "Barangay", "Hazard", "Flood Depth (m)", "Status", "Description", "Lat", "Lon"])
    for r in rows:
        writer.writerow(list(r))
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=tanggulan_drr_reports.csv"},
    )