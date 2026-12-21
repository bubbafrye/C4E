import json
import os
from datetime import datetime

from c4e.digest import render_digest, write_digest
from c4e.export import export_dashboard
from c4e.fetch import Fetcher
from c4e.keywords import item_excluded
from c4e.mail import send_digest
from c4e.score import score_opportunity
from c4e.sources import collect
from c4e.store import Store
from c4e.util import days_until


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_config():
    with open(os.path.join(ROOT, "config.json"), "r") as handle:
        return json.load(handle)


def main():
    config = load_config()
    fetcher = Fetcher(config)
    raw_items, notes = collect(fetcher)
    scored = []
    for item in raw_items:
        remaining = days_until(item.get("deadline"))
        if remaining is not None and remaining < 0:
            continue
        if item_excluded(item):
            continue
        scored.append(score_opportunity(item))

    store = Store(ROOT)
    first_run = not store.records
    fresh = store.upsert_many(scored)
    store.save()

    new_ids = set(item["id"] for item in (scored if first_run else fresh))
    text, html, stats = render_digest(store.all(), notes + fetcher.errors, new_ids)
    paths = write_digest(ROOT, text, html)
    dashboard_path = export_dashboard(ROOT, store.all())

    subject = "%s — %s new, %s strong" % (
        config["email"]["subject_prefix"],
        stats["new"],
        stats["strong"],
    )
    sent, mail_note = send_digest(config, subject, text, html)

    print("Scan finished at %s" % datetime.now().isoformat(timespec="seconds"))
    print("Collected %s open items (%s new, %s strong, %s good)" % (
        stats["total"], stats["new"], stats["strong"], stats["good"]
    ))
    print("Digest: %s" % paths["latest_html"])
    print("Dashboard data: %s" % dashboard_path)
    print(mail_note)
    if notes or fetcher.errors:
        print("Source issues: %s" % len(set(notes + fetcher.errors)))
    return 0 if sent or not config["email"]["enabled"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
