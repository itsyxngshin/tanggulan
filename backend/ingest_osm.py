import os
import requests
import geopandas as gpd
from shapely.geometry import MultiPolygon, Polygon, shape
from sqlalchemy import create_engine
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")
engine = create_engine(
    DATABASE_URL,
    connect_args={"options": "-csearch_path=public,extensions"},
)

# Official PSA/NAMRIA barangay GeoJSON for Pio Duran, Albay (PSGC: 0500513000)
URLS = [
    "https://raw.githubusercontent.com/faeldon/philippines-json-maps/master/latest/geojson/municities/medres/bgysubmuns-municity-0500513000.0.01.json",
    "https://raw.githubusercontent.com/faeldon/philippines-json-maps/master/latest/geojson/municities/medres/bgysubmuns-municity-500513000.0.01.json",
    "https://raw.githubusercontent.com/faeldon/philippines-json-maps/master/2023/geojson/municities/medres/bgysubmuns-municity-0500513000.0.01.json",
]


def ingest_boundaries():
    geojson = None
    for url in URLS:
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

        # Extract official PSGC barangay name & numeric code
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
    print(f"SUCCESS: Loaded {len(gdf)} official NAMRIA/PSA barangays for Pio Duran:", flush=True)
    print(", ".join(sorted(r["name"] for r in records)), flush=True)


if __name__ == "__main__":
    ingest_boundaries()