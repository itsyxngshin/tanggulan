import os
import requests
import geopandas as gpd
from shapely.geometry import LineString, Point
from sqlalchemy import create_engine
from dotenv import load_dotenv

load_dotenv()

OVERPASS_URLS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]
HEADERS = {
    "User-Agent": "Tanggulan-PioDuran-DRR/1.0 (contact@tanggulan-drr.local)",
    "Accept": "application/json",
}
PIO_DURAN_BBOX = "12.96,123.33,13.16,123.54"

engine = create_engine(
    os.getenv("DATABASE_URL"),
    connect_args={"options": "-csearch_path=public,extensions"},
)


def query_overpass(query: str) -> dict:
    last_err = None
    for url in OVERPASS_URLS:
        try:
            resp = requests.post(url, data={"data": query}, headers=HEADERS, timeout=90)
            resp.raise_for_status()
            return resp.json()
        except Exception as err:
            print(f"Overpass attempt failed on {url}: {err}", flush=True)
            last_err = err
    raise last_err


def ingest_natural_and_roads():
    print("Fetching Pio Duran roads, rivers, and peaks from Overpass...", flush=True)
    query = f"""
    [out:json][timeout:90];
    (
      way["highway"~"primary|secondary|tertiary|unclassified"]({PIO_DURAN_BBOX});
      way["waterway"~"river|stream"]({PIO_DURAN_BBOX});
      node["natural"~"peak|hill|volcano|bay|beach"]({PIO_DURAN_BBOX});
    );
    out geom;
    """
    elements = query_overpass(query).get("elements", [])

    records = []
    for el in elements:
        tags = el.get("tags", {})
        if el["type"] == "way" and "geometry" in el:
            coords = [(pt["lon"], pt["lat"]) for pt in el["geometry"]]
            if len(coords) < 2:
                continue
            geom = LineString(coords)
            if "highway" in tags:
                cat, sub = "road", tags["highway"]
            elif "waterway" in tags:
                cat, sub = "river", tags["waterway"]
            else:
                continue
            records.append({
                "osm_id": el["id"],
                "name": tags.get("name") or f"Unnamed {sub.title()}",
                "category": cat,
                "sub_type": sub,
                "elevation_m": None,
                "geom": geom,
            })
        elif el["type"] == "node" and "lat" in el and "lon" in el:
            ele = tags.get("ele")
            try:
                ele_val = float(str(ele).split()[0]) if ele else None
            except ValueError:
                ele_val = None
            records.append({
                "osm_id": el["id"],
                "name": tags.get("name") or tags.get("natural", "Feature").title(),
                "category": "peak",
                "sub_type": tags.get("natural", "peak"),
                "elevation_m": ele_val,
                "geom": Point(el["lon"], el["lat"]),
            })

    if not records:
        print("No features found.", flush=True)
        return

    gdf = gpd.GeoDataFrame(records, geometry="geom", crs="EPSG:4326")
    gdf.to_postgis("pio_duran_features", engine, schema="public", if_exists="replace", index=False)
    print(f"SUCCESS: Ingested {len(gdf)} roads, rivers, and natural features.", flush=True)


if __name__ == "__main__":
    ingest_natural_and_roads()