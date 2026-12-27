from shapely.geometry import Point, MultiPolygon, Polygon, shape

def ingest_boundaries():
    # Fetch Pio Duran, Albay directly from Nominatim as clean GeoJSON
    resp = requests.get(
        "https://nominatim.openstreetmap.org/search",
        params={
            "q": "Pio Duran, Albay, Philippines",
            "format": "json",
            "polygon_geojson": 1,
            "limit": 5,
        },
        headers=HEADERS,
        timeout=30,
    )
    resp.raise_for_status()
    results = resp.json()

    records = []
    for item in results:
        geojson = item.get("geojson")
        if not geojson or geojson.get("type") not in ("Polygon", "MultiPolygon"):
            continue
        geom = shape(geojson)
        if isinstance(geom, Polygon):
            geom = MultiPolygon([geom])
        records.append({
            "osm_id": int(item["osm_id"]),
            "name": "Pio Duran",
            "admin_level": 6,
            "geom": geom,
        })
        break  # Take the top matching municipal polygon for Pio Duran

    if not records:
        print("No boundary polygon found for Pio Duran.")
        return

    gdf = gpd.GeoDataFrame(records, geometry="geom", crs="EPSG:4326")
    gdf.to_postgis(
        "pio_duran_boundaries",
        engine,
        schema="public",
        if_exists="replace",
        index=False,
    )
    print(f"Replaced pio_duran_boundaries with {len(gdf)} Pio Duran polygon(s).")