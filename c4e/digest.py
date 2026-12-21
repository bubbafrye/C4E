import os
from datetime import datetime
from html import escape

import re

from c4e.keywords import item_excluded, load_keyword_state
from c4e.util import days_until


def _sort_key(item):
    remaining = item.get("days_left")
    deadline_rank = 9999 if remaining is None else remaining
    return (-item.get("score", 0), deadline_rank, item.get("title") or "")


def _title_key(title):
    return re.sub(r"[^a-z0-9]+", " ", (title or "").lower()).strip()


def active_items(items):
    kept = []
    seen_titles = {}
    exclusions = load_keyword_state()["exclusions"]
    for item in items:
        remaining = days_until(item.get("deadline"))
        if remaining is not None and remaining < 0:
            continue
        if item_excluded(item, exclusions):
            continue
        key = _title_key(item.get("title"))
        previous = seen_titles.get(key)
        if previous:
            if (item.get("score") or 0) > (previous.get("score") or 0):
                kept.remove(previous)
                kept.append(item)
                seen_titles[key] = item
            continue
        seen_titles[key] = item
        kept.append(item)
    return kept


def render_digest(items, notes, new_ids, generated_at=None):
    generated_at = generated_at or datetime.now()
    current = sorted(active_items(items), key=_sort_key)
    new_items = [item for item in current if item["id"] in new_ids]
    strong = [item for item in current if item.get("band") == "strong"]
    good = [item for item in current if item.get("band") == "good"]
    soon = [item for item in current if item.get("days_left") is not None and 0 <= item["days_left"] <= 14]
    watch = [item for item in current if item.get("band") == "watch"]

    text = _render_text(generated_at, new_items, strong, good, soon, watch, notes, current)
    html = _render_html(generated_at, new_items, strong, good, soon, watch, notes, current)
    return text, html, {
        "total": len(current),
        "new": len(new_items),
        "strong": len(strong),
        "good": len(good),
        "soon": len(soon),
    }


def write_digest(root, text, html):
    out = os.path.join(root, "output")
    os.makedirs(out, exist_ok=True)
    stamp = datetime.now().strftime("%Y-%m-%d")
    paths = {
        "text": os.path.join(out, "digest-%s.txt" % stamp),
        "html": os.path.join(out, "digest-%s.html" % stamp),
        "latest_text": os.path.join(out, "latest.txt"),
        "latest_html": os.path.join(out, "latest.html"),
    }
    for key, path in (("text", paths["text"]), ("text", paths["latest_text"])):
        with open(path, "w") as handle:
            handle.write(text)
    for path in (paths["html"], paths["latest_html"]):
        with open(path, "w") as handle:
            handle.write(html)
    return paths


def _line(item):
    bits = [item.get("type") or "opportunity"]
    if item.get("deadline"):
        bits.append("deadline " + item["deadline"])
    if item.get("days_left") is not None:
        bits.append("%s days left" % item["days_left"])
    if item.get("fee"):
        bits.append(item["fee"])
    if item.get("location"):
        bits.append(item["location"])
    meta = " | ".join(bits)
    reasons = "; ".join(item.get("reasons") or [])
    summary = item.get("summary") or ""
    if len(summary) > 220:
        summary = summary[:217] + "..."
    lines = [
        "- %s" % item["title"],
        "  %s" % meta,
        "  %s" % item.get("url"),
        "  source: %s" % item.get("source"),
    ]
    if reasons:
        lines.append("  why: %s" % reasons)
    if summary:
        lines.append("  %s" % summary)
    return "\n".join(lines)


def _section(title, items, limit=25):
    if not items:
        return "%s\nNone today.\n" % title
    body = "\n\n".join(_line(item) for item in items[:limit])
    extra = "" if len(items) <= limit else "\n\n(%s more not shown)" % (len(items) - limit)
    return "%s\n%s%s\n" % (title, body, extra)


def _render_text(generated_at, new_items, strong, good, soon, watch, notes, current):
    parts = [
        "Arts opportunity digest for Melinda Hurst Frye",
        generated_at.strftime("%A, %B %-d, %Y %-I:%M %p"),
        "Open items: %s | New: %s | Strong matches: %s" % (len(current), len(new_items), len(strong)),
        "",
        _section("NEW TODAY", [item for item in new_items if item.get("band") in ("strong", "good")] or new_items, 25),
        _section("STRONG MATCHES: soil, ecology, photography", strong, 20),
        _section("DEADLINE WITHIN 14 DAYS", soon, 20),
        _section("GOOD MATCHES", good, 20),
        _section("ALSO OPEN", watch, 20),
    ]
    if notes:
        parts.append("SOURCE NOTES\n" + "\n".join("- " + note for note in notes) + "\n")
    parts.append("Email sending is currently disabled pending review.\n")
    return "\n".join(parts)


def _html_item(item):
    reasons = "; ".join(item.get("reasons") or [])
    meta = []
    if item.get("type"):
        meta.append(escape(item["type"]))
    if item.get("deadline"):
        meta.append("deadline " + escape(item["deadline"]))
    if item.get("days_left") is not None:
        meta.append("%s days left" % item["days_left"])
    if item.get("fee"):
        meta.append(escape(item["fee"]))
    if item.get("location"):
        meta.append(escape(item["location"]))
    summary = escape((item.get("summary") or "")[:240])
    return (
        "<article style='margin:0 0 18px;padding:0 0 14px;border-bottom:1px solid #ddd;'>"
        "<h3 style='margin:0 0 6px;font-size:16px;'><a href='%s'>%s</a></h3>"
        "<p style='margin:0 0 6px;color:#444;font-size:13px;'>%s</p>"
        "<p style='margin:0 0 6px;font-size:13px;'>%s</p>"
        "<p style='margin:0;color:#666;font-size:12px;'>%s · %s</p>"
        "</article>"
    ) % (
        escape(item.get("url") or "#"),
        escape(item.get("title") or "Untitled"),
        " · ".join(meta),
        summary,
        escape(item.get("source") or ""),
        escape(reasons),
    )


def _html_section(title, items, limit=25):
    if not items:
        return "<h2>%s</h2><p>None today.</p>" % escape(title)
    body = "".join(_html_item(item) for item in items[:limit])
    extra = "" if len(items) <= limit else "<p>%s more not shown.</p>" % (len(items) - limit)
    return "<h2>%s</h2>%s%s" % (escape(title), body, extra)


def _render_html(generated_at, new_items, strong, good, soon, watch, notes, current):
    notes_html = ""
    if notes:
        notes_html = "<h2>Source notes</h2><ul>%s</ul>" % "".join(
            "<li>%s</li>" % escape(note) for note in notes
        )
    return """<!doctype html>
<html>
<head><meta charset="utf-8"><title>Arts opportunity digest</title></head>
<body style="font-family:Georgia,serif;max-width:760px;margin:24px auto;color:#1b1b1b;line-height:1.45;">
<p style="letter-spacing:.08em;text-transform:uppercase;font-size:12px;color:#666;">Daily scan · review copy</p>
<h1 style="margin-top:0;">Arts opportunities for Melinda Hurst Frye</h1>
<p>%s<br>Open items: %s · New: %s · Strong matches: %s</p>
%s
%s
%s
%s
%s
%s
<p style="color:#666;font-size:12px;">Email sending is disabled until this digest is approved.</p>
</body>
</html>
""" % (
        escape(generated_at.strftime("%A, %B %-d, %Y %-I:%M %p")),
        len(current),
        len(new_items),
        len(strong),
        _html_section("New today", [item for item in new_items if item.get("band") in ("strong", "good")] or new_items, 25),
        _html_section("Strong matches: soil, ecology, photography", strong, 20),
        _html_section("Deadline within 14 days", soon, 20),
        _html_section("Good matches", good, 20),
        _html_section("Also open", watch, 20),
        notes_html,
    )
