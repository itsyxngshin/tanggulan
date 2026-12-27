import os
import json
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import create_engine, text
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="Tanggulan - Pio Duran DRR API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["GET"],
    allow_headers=["*"],
)

engine = create_engine(os.getenv("DATABASE_URL"))


@app.get("/api/health")
def health_check():
    return {"project": "Tanggulan", "status": "Active", "location": "Pio Duran"}


@app.get("/api/boundaries")
def get_boundaries():
    sql = text("""
        SELECT jsonb_build_object(
            'type', 'FeatureCollection',
            'features', COALESCE(jsonb_agg(
                jsonb_build_object(
                    'type', 'Feature',
                    'geometry', extensions.ST_AsGeoJSON(geom)::jsonb,
                    'properties', jsonb_build_object('osm_id', osm_id, 'name', name)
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