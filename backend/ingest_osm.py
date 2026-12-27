from shapely.geometry import Point, MultiPolygon, Polygon, shape

def ingest_boundaries():
    # Try structured municipal search first, then free-text fallback
    queries = [
        {"city": "Pio Duran", "state": "Albay", "country": "Philippines", "format": "json", "polygon_geojson": 1},
        {"q": "Pio Duran, Albay", "format": "json", "polygon_geojson": 1, "limit": 5},
    ]

    records = []
    for params in queries:
        resp = requests.get(
            "https://nominatim.openstreetmap.org/search",
            params=params,
            headers=HEADERS,
            timeout=30,
        )
        resp.raise_for_status()
        results = resp.json()
        print(f"Nominatim returned {len(results)} result(s) for {params.get('city') or params.get('q')}")

        for item in results:
            display = item.get("display_name", "")
            geojson = item.get("geojson")
            gtype = geojson.get("type") if geojson else None
            print(f"  -> {display} | type={gtype}")

            if gtype not in ("Polygon", "MultiPolygon"):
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
            break

        if records:
            break

    if not records:
        print("ERROR: Nominatim returned no Polygon/MultiPolygon for Pio Duran.")
        return

    gdf = gpd.GeoDataFrame(records, geometry="geom", crs="EPSG:4326")
    gdf.to_postgis(
        "pio_duran_boundaries",
        engine,
        schema="public",
        if_exists="replace",
        index=False,
    )
    print("SUCCESS: Replaced pio_duran_boundaries with Pio Duran.")