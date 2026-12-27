import os
import requests
import geopandas as gpd
from shapely.geometry import Point, MultiPolygon
from shapely.ops import polygonize
from sqlalchemy import create_engine
from dotenv import load_dotenv

load_dotenv()

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
HEADERS = {
    "User-Agent": "Tanggulan-PioDuran-DRR/1.0",
    "Accept": "application/json",
}
# Bounding box covering Pio Duran, Albay (south, west, north, east)
PIO_DURAN_BBOX = "12.97,123.36,13.15,123.56"

DATABASE_URL = os.getenv("DATABASE_URL")
engine = create_engine(
    DATABASE_URL,
    connect_args={"options": "-csearch_path=public,extensions"},
)


def query_overpass(query: str) -> dict:
    resp = requests.post(
        OVERPASS_URL,
        data={"data": query},
        headers=HEADERS,
        timeout=90,
    )
    resp.raise_for_status()
    return resp.json()


def ingest_boundaries():
    # Fetch municipal (6) and barangay (10) boundaries inside/intersecting Pio Duran
    query = f"""
    [out:json][timeout:60];
    (
      relation["boundary"="administrative"]["admin_level"~"^(6|10)$"]({PIO_DURAN_BBOX});
    );
    out geom;
    """
    data = query_overpass(query)
    elements = data.get("elements", [])
    print(f"Overpass returned {len(elements)} boundary relations.")

    records = []
    for el in elements:
        if el.get("type") != "relation":
            continue
        lines = []
        for member in el.get("members", []):
            if member.get("type") == "way" and "geometry" in member:
                coords = [(pt["lon"], pt["lat"]) for pt in member["geometry"]]
                if len(coords) >= 2:
                    lines.append(coords)

        polys = list(polygonize(lines))
        if not polys:
            continue

        tags = el.get("tags", {})
        records.append({
            "osm_id": el["id"],
            "name": tags.get("name", "Unnamed Boundary"),
            "admin_level": int(tags.get("admin_level", 10)),
            "geom": MultiPolygon(polys),
        })

    if not records:
        print("No valid boundary polygons could be assembled.")
        return

    gdf = gpd.GeoDataFrame(records, geometry="geom", crs="EPSG:4326")
    gdf.to_postgis(
        "pio_duran_boundaries",
        engine,
        schema="public",
        if_exists="replace",
        index=False,
    )
    print(f"Ingested {len(gdf)} boundaries into Supabase.")


def ingest_infrastructure():
    # nwr = nodes, ways, and relations; 'out center' gives a centroid for building polygons
    query = f"""
    [out:json][timeout:60];
    (
      nwr["amenity"~"hospital|clinic|school|townhall|fire_station|police"]({PIO_DURAN_BBOX});
      nwr["building"~"civic|school|hospital"]({PIO_DURAN_BBOX});
    );
    out center;
    """
    data = query_overpass(query)
    elements = data.get("elements", [])
    print(f"Overpass returned {len(elements)} infrastructure elements.")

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
        print("No infrastructure points found.")
        return

    gdf = gpd.GeoDataFrame(records, geometry="geom", crs="EPSG:4326")
    gdf.to_postgis(
        "pio_duran_infrastructure",
        engine,
        schema="public",
        if_exists="replace",
        index=False,
    )
    print(f"Ingested {len(gdf)} infrastructure points into Supabase.")


if __name__ == "__main__":
    ingest_boundaries()
    ingest_infrastructure()