"""Fetch all Seattle affordable housing properties from the ArcGIS FeatureServer."""

import hashlib
from datetime import datetime, timezone

import httpx
from rich.console import Console
from rich.progress import track

import db
from config import ARCGIS_FEATURE_URL, HEADERS, REQUEST_TIMEOUT
from models import Property
from websites import clean_website

console = Console()


# A few records arrive with no ID. Inserting a null id made SQLite assign a
# new one on every fetch, so each release added another copy of the building.
# Those records get a stable id from their name and address instead, in a
# range of their own (WSHFC uses 10**12 and up; layer ids are far smaller).
_NO_ID_BASE = 2 * 10**12


def _stable_id(attrs: dict) -> int:
    key = f"seattle_oh:{(attrs.get('Building_Name') or '').strip().lower()}:{(attrs.get('Address') or '').strip().lower()}"
    return _NO_ID_BASE + int(hashlib.sha1(key.encode()).hexdigest()[:12], 16) % 10**11


def _parse_property(attrs: dict) -> Property:
    bname = attrs.get("Building_Name") or ""
    website = clean_website(attrs.get("Website"))
    
    if "arboreal" in bname.lower() and "tod" in bname.lower():
        website = "https://arboreal.management/properties/tod-apartments"
        
    return Property(
        id=attrs["ID"] if attrs.get("ID") is not None else _stable_id(attrs),
        building_name=bname,
        address=attrs.get("Address") or "",
        neighborhood=attrs.get("Neighborhood") or "",
        program=attrs.get("Program") or "",
        owner_management=attrs.get("Building_Owner_or_Management") or "",
        phone=attrs.get("Phone_Number") or "",
        website=website,
        total_units=attrs.get("Total_Units") or 0,
        income_restricted_units=attrs.get("Total_Income_Restricted_Units") or 0,
        amis=attrs.get("AMIs") or "",
        br_types=attrs.get("BR_Types") or "",
        expiration_date=attrs.get("Expiration_Date") or "",
        lat=attrs.get("Lat") or 0.0,
        long=attrs.get("Long") or 0.0,
        last_fetched_at=datetime.now(timezone.utc).isoformat(),
    )


def fetch_all_properties() -> list[Property]:
    params = {
        "where": "1=1",
        "outFields": "*",
        "returnGeometry": "false",
        "f": "json",
        "resultRecordCount": 2000,
    }

    console.print("[bold cyan]Fetching properties from ArcGIS FeatureServer...[/]")

    with httpx.Client(timeout=REQUEST_TIMEOUT, headers=HEADERS) as client:
        resp = client.get(ARCGIS_FEATURE_URL, params=params)
        resp.raise_for_status()
        data = resp.json()

    features = data.get("features", [])
    if not features:
        raise RuntimeError(f"No features returned. Response: {data}")

    properties = [_parse_property(f["attributes"]) for f in features]
    console.print(f"[green]Fetched {len(properties)} properties.[/]")
    return properties


def run() -> None:
    db.init_db()
    properties = fetch_all_properties()

    with db.db_conn() as conn:
        for prop in track(properties, description="Saving to database..."):
            db.upsert_property(conn, prop)
        removed = _settle_seattle_rows(conn, [p.id for p in properties])

    console.print(f"[bold green]Done. {len(properties)} properties saved to database.[/]")
    if removed:
        console.print(f"[dim]Removed {removed} superseded copies of re-issued records.[/]")


def _settle_seattle_rows(conn, fetched_ids: list[int]) -> int:
    """Label this layer's rows as Seattle and drop superseded copies.

    The layer covers Seattle only, but a few records carry no city. Some
    records are also re-issued with a new ID in each release, which used to
    leave one copy per release; a row from this source that is no longer in
    the layer, has the same name and address as a current row, and has no
    listings is such a copy.
    """
    conn.execute("CREATE TEMP TABLE IF NOT EXISTS _fetched (id INTEGER PRIMARY KEY)")
    conn.execute("DELETE FROM _fetched")
    conn.executemany("INSERT OR IGNORE INTO _fetched (id) VALUES (?)", [(i,) for i in fetched_ids])
    conn.execute(
        """UPDATE properties
           SET city = COALESCE(NULLIF(city, ''), 'Seattle'),
               data_source = COALESCE(data_source, 'seattle_oh')
           WHERE id IN (SELECT id FROM _fetched)"""
    )
    # Superseded copy -> the current row with the same name and address.
    pairs = conn.execute(
        """SELECT old.id, cur.id FROM properties old
           JOIN properties cur
             ON LOWER(cur.building_name) = LOWER(old.building_name)
            AND LOWER(cur.address) = LOWER(old.address)
           JOIN _fetched f ON f.id = cur.id
           WHERE IFNULL(old.data_source, 'seattle_oh') = 'seattle_oh'
             AND old.id NOT IN (SELECT id FROM _fetched)
             AND cur.id != old.id"""
    ).fetchall()
    moved_to = set()
    seen = set()
    for old_id, cur_id in pairs:
        if old_id in seen:
            continue  # the same name and address listed twice in this release
        seen.add(old_id)
        # Listings follow the building to its current id.
        conn.execute("UPDATE units SET property_id = ? WHERE property_id = ?", (cur_id, old_id))
        conn.execute(
            "UPDATE archived_listings SET property_id = ? WHERE property_id = ?", (cur_id, old_id)
        )
        conn.execute("DELETE FROM properties WHERE id = ?", (old_id,))
        moved_to.add(cur_id)
    # Merged copies can each hold a "current" snapshot; only the newest per
    # source stays current.
    for cur_id in moved_to:
        conn.execute(
            """UPDATE units SET is_current = 0
               WHERE property_id = ? AND is_current = 1
                 AND scraped_at < (SELECT MAX(u2.scraped_at) FROM units u2
                                   WHERE u2.property_id = units.property_id
                                     AND u2.source IS units.source)""",
            (cur_id,),
        )
    return len(seen)
