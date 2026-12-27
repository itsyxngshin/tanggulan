def ingest_boundaries():
    # Query Pio Duran's municipal boundary (admin_level=6) by name
    # and any barangay boundaries (admin_level=10) strictly inside it
    query = """
    [out:json][timeout:60];
    relation["boundary"="administrative"]["admin_level"="6"]["name"~"Pio Duran|Pioduran",i]->.muni;
    .muni map_to_area->.pioduran_area;
    (
      relation.muni;
      relation["boundary"="administrative"]["admin_level"="10"](area.pioduran_area);
    );
    out geom;
    """
    data = query_overpass(query)
    elements = data.get("elements", [])
    print(f"Overpass returned {len(elements)} Pio Duran boundary relations.")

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
            "name": tags.get("name", "Pio Duran"),
            "admin_level": int(tags.get("admin_level", 10)),
            "geom": MultiPolygon(polys),
        })

    if not records:
        print("No valid Pio Duran boundary polygons found in OSM.")
        return

    gdf = gpd.GeoDataFrame(records, geometry="geom", crs="EPSG:4326")
    gdf.to_postgis(
        "pio_duran_boundaries",
        engine,
        schema="public",
        if_exists="replace",
        index=False,
    )
    print(f"Ingested {len(gdf)} Pio Duran boundaries into Supabase.")