import os
import requests
import geopandas as gpd
from shapely.geometry import Point, MultiPolygon, Polygon, shape
from sqlalchemy import create_engine
from dotenv import load_dotenv

load_dotenv()

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
HEADERS = {
    "User-Agent": "Tanggulan-PioDuran-DRR/1.0",
    "Accept": "application/json",
}
PIO_DURAN_BBOX = "12.97,123.36,13.15,123.56"

# Official PSA/NAMRIA barangay GeoJSON for Pio Duran, Albay (PSGC: 0500513000)
PSGC_URLS = [
    "https://raw.githubusercontent.com/faeldon/philippines-json-maps/master/latest/geojson/municities/medres/bgysubmuns-municity-0500513000.0.01.json",
    "https://raw.githubusercontent.com/faeldon/philippines-json-maps/master/latest/geojson/municities/medres/bgysubmuns-municity-500513000.0.01.json",
    "https://raw.githubusercontent.com/faeldon/philippines-json-maps/master/2023/geojson/municities/medres/bgysubmuns-municity-0500513000.0.01.json",
]

DATABASE_URL = os.getenv("DATABASE_URL")
engine = create_engine(
    DATABASE_URL,
    connect_args={"options": "-csearch_path=public,extensions"},
)


def ingest_boundaries():
    geojson = None
    for url in PSGC_URLS:
        print(f"Trying {url}...", flush=True)
        resp = requests.get(url, timeout=30)
        if resp.ok:
            geojson = resp.json()
            break

    if not geojson:
        print("ERROR: Could not fetch Pio Duran PSGC GeoJSON.", flush=True)
        return

    records = []
    for idx, feat in enumerate(geojson.get("features", []), start=1):
        props = feat.get("properties", {})
        geom = shape(feat["geometry"])
        if isinstance(geom, Polygon):
            geom = MultiPolygon([geom])

        name = props.get("adm4_en") or props.get("ADM4_EN") or props.get("name") or f"Barangay {idx}"
        psgc = props.get("adm4_psgc") or props.get("ADM4_PCODE") or str(4516000 + idx)
        numeric_id = int("".join(filter(str.isdigit, str(psgc))) or (4516000 + idx))

        records.append({
            "osm_id": numeric_id,
            "name": name.strip(),
            "admin_level": 10,
            "geom": geom,
        })

    gdf = gpd.GeoDataFrame(records, geometry="geom", crs="EPSG:4326")
    gdf.to_postgis(
        "pio_duran_boundaries",
        engine,
        schema="public",
        if_exists="replace",
        index=False,
    )
    print(f"SUCCESS: Loaded {len(gdf)} official NAMRIA/PSA barangays for Pio Duran.", flush=True)


def ingest_infrastructure():
    print("Fetching Pio Duran critical infrastructure from Overpass...", flush=True)
    query = f"""
    [out:json][timeout:60];
    (
      nwr["amenity"~"hospital|clinic|school|townhall|fire_station|police"]({PIO_DURAN_BBOX});
      nwr["building"~"civic|school|hospital"]({PIO_DURAN_BBOX});
    );
    out center;
    """
    resp = requests.post(OVERPASS_URL, data={"data": query}, headers=HEADERS, timeout=90)
    resp.raise_for_status()
    elements = resp.json().get("elements", [])

    records = []
    for el in elements:
        lat = el.get("lat") or el.get("center", {}).get("lat")
        lon = el.get("lon") or el.get("center", {}).get("lon")
        if lat is None or lon is None:
            continue

        tags = el.get("tags", {})
        records.append({
            "osm_id": el["id"],
            "name": tags.get("name", "Unnamed Facility"),
            "amenity_type": tags.get("amenity") or tags.get("building", "civic"),
            "geom": Point(lon, lat),
        })

    if not records:
        print("No infrastructure points found.", flush=True)
        return

    gdf = gpd.GeoDataFrame(records, geometry="geom", crs="EPSG:4326")
    gdf.to_postgis(
        "pio_duran_infrastructure",
        engine,
        schema="public",
        if_exists="replace",
        index=False,
    )
    print(f"SUCCESS: Ingested {len(gdf)} infrastructure points into Supabase.", flush=True)


if __name__ == "__main__":
    ingest_boundaries()
    ingest_infrastructure()