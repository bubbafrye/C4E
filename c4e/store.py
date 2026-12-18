import json
import os
from datetime import datetime


class Store:
    def __init__(self, root):
        self.path = os.path.join(root, "data", "opportunities.json")
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        self.records = {}
        if os.path.exists(self.path):
            with open(self.path, "r") as handle:
                self.records = json.load(handle)

    def upsert_many(self, items):
        now = datetime.now().isoformat(timespec="seconds")
        fresh = []
        for item in items:
            key = item["id"]
            existing = self.records.get(key)
            if existing:
                item["first_seen"] = existing.get("first_seen", now)
                item["is_new"] = False
            else:
                item["first_seen"] = now
                item["is_new"] = True
                fresh.append(item)
            item["last_seen"] = now
            self.records[key] = item
        return fresh

    def save(self):
        with open(self.path, "w") as handle:
            json.dump(self.records, handle, indent=2, sort_keys=True)

    def all(self):
        return list(self.records.values())
