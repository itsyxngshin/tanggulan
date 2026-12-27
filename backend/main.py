import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import create_engine, text
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="Tanggulan - Pio Duran DRR API")

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_URL, "http://localhost:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

DATABASE_URL = os.getenv("DATABASE_URL")
engine = create_engine(DATABASE_URL, pool_pre_ping=True)


@app.get("/api/health")
def health_check():
    return {
        "project": "Tanggulan",
        "status": "Active",
        "location": "Pio Duran",
    }


@app.get("/api/boundaries")
def get_boundaries():
    sql = text("""
        SELECT jsonb_build_object(
            'type', 'FeatureCollection',
            'features', COALESCE(jsonb_agg(
                jsonb_build_object(
                    'type', 'Feature',
                    'geometry', extensions.ST_AsGeoJSON(geom)::jsonb,
                    'properties', jsonb_build_object(
                        'osm_id', osm_id,
                        'name', name,
                        'admin_level', admin_level
                    )
                )
            ), '[]'::jsonb)
        ) AS geojson
        FROM public.pio_duran_boundaries;
    """)
    with engine.connect() as conn:
        result = conn.execute(sql).scalar()
    return result


@app.get("/api/infrastructure")
def get_infrastructure():
    sql = text("""
        SELECT jsonb_build_object(
            'type', 'FeatureCollection',
            'features', COALESCE(jsonb_agg(
                jsonb_build_object(
                    'type', 'Feature',
                    'geometry', extensions.ST_AsGeoJSON(geom)::jsonb,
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
        result = conn.execute(sql).scalar()
    return result