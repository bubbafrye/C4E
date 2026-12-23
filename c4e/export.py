import json
import os
from datetime import datetime, timezone

from c4e.catalog import load_catalog, save_catalog
from c4e.digest import active_items
from c4e.keywords import keyword_records
from c4e.sources import scan_source_records
from c4e.util import days_until


def scan_timestamp(value=None):
    stamp = value or datetime.now(timezone.utc)
    if stamp.tzinfo is None:
        stamp = stamp.astimezone()
    return stamp.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def export_dashboard(root, items, generated_at=None):
    generated_at = scan_timestamp(generated_at)
    docs = os.path.join(root, "docs")
    os.makedirs(docs, exist_ok=True)
    save_catalog(load_catalog())

    public_items = []
    for item in active_items(items):
        public_items.append({
            "id": item.get("id"),
            "title": item.get("title"),
            "url": item.get("url"),
            "source": item.get("source"),
            "organization": item.get("organization"),
            "deadline": item.get("deadline"),
            "days_left": days_until(item.get("deadline")),
            "fee": item.get("fee"),
            "eligibility": item.get("eligibility"),
            "location": item.get("location"),
            "type": item.get("type") or "opportunity",
            "categories": item.get("categories"),
            "summary": item.get("summary"),
            "score": item.get("score") or 0,
            "band": item.get("band") or "watch",
            "reasons": item.get("reasons") or [],
            "first_seen": item.get("first_seen"),
            "is_new": bool(item.get("is_new")),
        })

    public_items.sort(key=lambda item: (-item["score"], item["days_left"] if item["days_left"] is not None else 9999, item["title"] or ""))
    payload = {
        "generated_at": generated_at,
        "artist": "Melinda Hurst Frye",
        "focus": "Soil science, forest ecology, and photography",
        "counts": {
            "total": len(public_items),
            "strong": sum(1 for item in public_items if item["band"] == "strong"),
            "good": sum(1 for item in public_items if item["band"] == "good"),
            "soon": sum(1 for item in public_items if item["days_left"] is not None and item["days_left"] <= 14),
        },
        "sources": scan_source_records(),
        "keywords": keyword_records(),
        "items": public_items,
    }
    path = os.path.join(docs, "opportunities.json")
    with open(path, "w") as handle:
        json.dump(payload, handle, indent=2)
    return path
