import json
import os
from urllib.parse import quote_plus, urlparse

from bs4 import BeautifulSoup

from c4e.util import (
    abs_url,
    classify_type,
    clean_text,
    opportunity_id,
    parse_deadline,
    unwrap_ddg,
)


def make_item(**kwargs):
    title = clean_text(kwargs.get("title"))
    url = kwargs.get("url") or ""
    summary = clean_text(kwargs.get("summary"))
    blob = " ".join([title, summary, kwargs.get("type") or "", kwargs.get("categories") or ""])
    item = {
        "id": opportunity_id(url, title),
        "title": title,
        "url": url,
        "source": kwargs.get("source") or "",
        "organization": clean_text(kwargs.get("organization")),
        "deadline": kwargs.get("deadline") or parse_deadline(summary) or parse_deadline(title),
        "fee": clean_text(kwargs.get("fee")),
        "eligibility": clean_text(kwargs.get("eligibility")),
        "location": clean_text(kwargs.get("location")),
        "type": kwargs.get("type") or classify_type(blob),
        "categories": clean_text(kwargs.get("categories")),
        "summary": summary,
    }
    if item["deadline"] is None:
        item["deadline"] = parse_deadline(blob)
    return item


def soupify(html):
    return BeautifulSoup(html, "html.parser")


def parse_artwork_archive(html, base="https://www.artworkarchive.com"):
    soup = soupify(html)
    items = []
    for article in soup.select("#opportunity-list article"):
        link = article.select_one("h3")
        anchor = article.select_one("a[href*='/call-for-entry/']")
        if not link or not anchor:
            continue
        fields = {}
        for dt in article.select("dt"):
            label = clean_text(dt.get_text()).rstrip(":")
            dd = dt.find_next_sibling("dd")
            if label and dd and label not in fields:
                fields[label] = clean_text(dd.get_text())
        summary = clean_text(article.select_one("p").get_text() if article.select_one("p") else "")
        items.append(make_item(
            title=link.get_text(),
            url=abs_url(base, anchor.get("href")),
            source="Artwork Archive",
            organization=fields.get("Organization"),
            deadline=parse_deadline(fields.get("Deadline", "")),
            fee=fields.get("Entry Fee"),
            eligibility=fields.get("Eligibility"),
            location=fields.get("Location"),
            type=classify_type(fields.get("Type") or ""),
            categories=fields.get("Categories"),
            summary=summary,
        ))
    return items


def parse_creative_west(html, base="https://opportunities.wearecreativewest.org"):
    soup = soupify(html)
    items = []
    for card in soup.select("a[href*='/opportunity/']"):
        title_el = card.select_one(".group-hover\\:underline") or card.select_one("div.mb-1")
        title = clean_text(title_el.get_text() if title_el else card.get_text())
        if not title or len(title) < 4:
            continue
        text = clean_text(card.get_text(" "))
        badge = card.select_one("[data-slot='badge']")
        location_el = card.select_one(".text-neutral-600")
        items.append(make_item(
            title=title,
            url=abs_url(base, card.get("href")),
            source="Creative West / CaFE",
            deadline=parse_deadline(text),
            fee=text[text.lower().find("application fee"):][:40] if "application fee" in text.lower() else "",
            location=clean_text(location_el.get_text() if location_el else ""),
            type=classify_type(badge.get_text() if badge else text),
            summary=text,
        ))
    return _dedupe(items)


def parse_callforentries(html):
    soup = soupify(html)
    items = []
    for block in soup.select(".blog-post, .blog-postTop"):
        title_el = block.select_one("h3")
        anchor = block.select_one("a[href]")
        if not title_el or not anchor:
            continue
        meta = block.select_one(".blog-post-meta")
        desc = block.select_one("p.blog, p.blog2, p")
        items.append(make_item(
            title=title_el.get_text(),
            url=anchor.get("href"),
            source="CallForEntries",
            deadline=parse_deadline(meta.get_text() if meta else ""),
            type="exhibition",
            categories="Photography",
            summary=clean_text(desc.get_text() if desc else ""),
        ))
    return _dedupe(items)


def parse_aca(html, base="https://artistcommunities.org"):
    soup = soupify(html)
    items = []
    for row in soup.select("table.views-table tbody tr"):
        title_cell = row.select_one(".views-field-title")
        if not title_cell:
            continue
        anchor = title_cell.select_one("a[href]")
        if not anchor:
            continue
        org = clean_text(title_cell.get_text()).split("|")[0]
        deadline_el = row.select_one("time")
        location_el = row.select_one(".views-field-field-residency-address-administrative-area")
        items.append(make_item(
            title=anchor.get_text(),
            url=abs_url(base, anchor.get("href")),
            source="Artist Communities Alliance",
            organization=org,
            deadline=parse_deadline(deadline_el.get("datetime") if deadline_el and deadline_el.get("datetime") else (deadline_el.get_text() if deadline_el else "rolling")),
            location=clean_text(location_el.get_text() if location_el else ""),
            type="residency",
            summary=clean_text(title_cell.get_text()),
        ))
    return items


def parse_on_the_move(html, base="https://on-the-move.org"):
    soup = soupify(html)
    items = []
    for row in soup.select("li.list"):
        title_el = row.select_one(".block-title, .list_title")
        anchor = row.select_one("a.list-link, a[href*='/news/']")
        if not title_el or not anchor:
            continue
        kind = row.select_one(".list_meta_news-type")
        deadline_el = row.select_one("time")
        items.append(make_item(
            title=title_el.get_text(),
            url=abs_url(base, anchor.get("href")),
            source="On the Move",
            deadline=parse_deadline(deadline_el.get("datetime") if deadline_el and deadline_el.get("datetime") else (deadline_el.get_text() if deadline_el else "")),
            type=classify_type(kind.get_text() if kind else title_el.get_text()),
            summary=clean_text(row.get_text(" ")),
        ))
    return items


def parse_4culture(html):
    soup = soupify(html)
    items = []
    for card in soup.select(".grant-card"):
        anchor = card.select_one("h3 a")
        if not anchor:
            continue
        date_el = card.select_one(".application-deadline-date")
        body = card.select_one(".grant-card__body")
        title = clean_text(anchor.get_text())
        if not title.lower().startswith("4culture"):
            title = "4Culture " + title
        items.append(make_item(
            title=title,
            url=anchor.get("href"),
            source="4Culture",
            organization="4Culture",
            deadline=parse_deadline(date_el.get_text() if date_el else "") or (
                "rolling" if date_el and "ongoing" in date_el.get_text().lower() else None
            ),
            location="King County, Washington",
            type="grant",
            summary=clean_text(body.get_text() if body else ""),
        ))
    return items


def parse_artswa(html, base="https://www.arts.wa.gov"):
    soup = soupify(html)
    items = []
    for paragraph in soup.select("p"):
        text = clean_text(paragraph.get_text(" "))
        anchor = paragraph.select_one("a[href]")
        if not anchor or "grant" not in text.lower() and "program" not in text.lower() and "|" not in text:
            continue
        if "closed" in text.lower():
            continue
        status = text
        items.append(make_item(
            title=anchor.get_text(),
            url=abs_url(base, anchor.get("href")),
            source="ArtsWA",
            organization="ArtsWA",
            deadline=parse_deadline(text),
            location="Washington",
            type="grant",
            summary=status,
        ))
    return _dedupe(items)


def parse_seattle_arts(html, base="https://www.seattle.gov/"):
    soup = soupify(html)
    items = []
    for block in soup.select(".thumbnailExcerpt"):
        anchor = block.select_one("h2 a")
        if not anchor:
            continue
        excerpt = block.select_one(".titleExcerptText")
        items.append(make_item(
            title=anchor.get_text(),
            url=abs_url(base, anchor.get("href")),
            source="Seattle Office of Arts & Culture",
            organization="City of Seattle",
            location="Seattle, Washington",
            type="grant",
            summary=clean_text(excerpt.get_text() if excerpt else ""),
        ))
    return items


def parse_aperture(html):
    soup = soupify(html)
    items = []
    for anchor in soup.select("a[href*='/calls-for-entry/']"):
        href = anchor.get("href") or ""
        if href.rstrip("/").endswith("calls-for-entry"):
            continue
        title = clean_text(anchor.get("title") or anchor.get_text())
        if not title or len(title) < 6:
            continue
        if title.lower() == "portfolio prize":
            title = "Aperture Portfolio Prize"
        items.append(make_item(
            title=title,
            url=abs_url("https://aperture.org", href),
            source="Aperture",
            organization="Aperture",
            type="award",
            categories="Photography",
            summary=title,
        ))
    deadline_heading = soup.find(string=lambda value: value and "Deadline:" in value)
    deadline = parse_deadline(deadline_heading) if deadline_heading else None
    if deadline:
        for item in items:
            if "portfolio prize" in item["title"].lower() and not item["deadline"]:
                item["deadline"] = deadline
    return _dedupe(items)


def parse_artconnect(html, base="https://www.magazine.artconnect.com"):
    soup = soupify(html)
    items = []
    article = soup.select_one("article") or soup
    for anchor in article.select("a[href]"):
        href = abs_url(base, anchor.get("href"))
        title = clean_text(anchor.get_text())
        if not title or len(title) < 12:
            continue
        if "magazine.artconnect.com" in href and "/artist-opportunities/" not in href:
            continue
        if any(skip in href for skip in ("instagram.com", "facebook.com", "signup", "membership")):
            continue
        items.append(make_item(
            title=title,
            url=href,
            source="ArtConnect",
            type=classify_type(title),
            summary=title,
        ))
    return _dedupe(items)[:40]


def parse_ddg(html):
    soup = soupify(html)
    items = []
    results = soup.select(".result")
    for result in results:
        anchor = result.select_one("a.result__a")
        snippet = result.select_one(".result__snippet")
        if not anchor:
            continue
        url = unwrap_ddg(anchor.get("href") or "")
        title = clean_text(anchor.get_text())
        summary = clean_text(snippet.get_text() if snippet else "")
        if not url.startswith("http"):
            continue
        if _is_directory_result(title, url):
            continue
        items.append(make_item(
            title=title,
            url=url,
            source="Web search",
            deadline=parse_deadline(summary) or parse_deadline(title),
            summary=summary,
        ))
    return items


def _is_directory_result(title, url):
    blob = (title + " " + url).lower()
    directory_bits = (
        "calls for entry -", "open calls 2027:", "calls for entry 2027",
        "/category/photography", "best art competitions",
        "artist-opportunities/photography",
        "open calls for photographers",
    )
    return any(bit in blob for bit in directory_bits)


def looks_like_open_call(text):
    blob = text.lower()
    closed = any(token in blob for token in (
        "applications are closed", "currently closed", "deadline has passed", "call is closed",
    ))
    if closed:
        return False
    return any(token in blob for token in (
        "deadline", "apply", "application", "call for", "open call", "grant",
        "residency", "fellowship", "submit", "now open",
    ))


def parse_watch_page(html, url, source, title_hint=""):
    soup = soupify(html)
    title = clean_text(soup.title.get_text() if soup.title else title_hint)
    text = clean_text(soup.get_text(" "))
    lowered_title = title.lower()
    if (
        "page not found" in lowered_title
        or lowered_title.startswith("404")
        or "couldn't find the page" in text.lower()
        or "the page you requested does not exist" in text.lower()
    ):
        return []
    if not looks_like_open_call(text):
        return []
    summary = text[:400]
    main = soup.select_one("main, article, #content, .entry-content")
    if main:
        summary = clean_text(main.get_text(" "))[:400]
    return [make_item(
        title=title_hint or title,
        url=url,
        source=source,
        deadline=parse_deadline(text),
        summary=summary,
        type=classify_type((title_hint or title) + " " + text[:400]),
    )]


def _dedupe(items):
    seen = set()
    unique = []
    for item in items:
        if item["id"] in seen or not item["title"]:
            continue
        seen.add(item["id"])
        unique.append(item)
    return unique


WATCH_PAGES = [
    ("W. Eugene Smith Fund", "https://www.smithfund.org/eugene-smith-grant", "W. Eugene Smith Grant"),
    ("Creative Capital", "https://creative-capital.org/creative-capital-award/", "Creative Capital Award"),
    ("Guggenheim Foundation", "https://www.gf.org/program/john-simon-guggenheim-memorial-foundation-fellowship/", "Guggenheim Fellowship"),
    ("Vital Impacts", "https://vitalimpacts.org/pages/the-vital-impacts-environmental-photography-grant", "Vital Impacts Environmental Photography Fellowships"),
    ("Sitka Center for Art and Ecology", "https://www.sitkacenter.org/residencies", "Sitka Center for Art and Ecology Residency"),
    ("Caldera", "https://www.calderaarts.org/residencies", "Caldera Residencies"),
    ("Lenscratch", "https://lenscratch.com/exhibitions/submit/", "Lenscratch Exhibition Submissions"),
    ("Urban Soils Institute", "https://urbansoils.org/aes-calling-the-curious-creative", "Urban Soils Institute Art Extension Service"),
    ("Orion Magazine", "https://orionmagazine.org/submissions/", "Orion Magazine Submissions"),
    ("Terrain.org", "https://www.terrain.org/submit/", "Terrain.org Submissions"),
]

SCAN_SOURCES = [
    "Artwork Archive",
    "Creative West / CaFE",
    "CallForEntries",
    "Artist Communities Alliance",
    "On the Move",
    "4Culture",
    "ArtsWA",
    "Seattle Office of Arts & Culture",
    "Aperture",
    "ArtConnect",
    "Web search",
] + [source for source, _url, _title in WATCH_PAGES]

SOURCE_HOME = {
    "Artwork Archive": "https://www.artworkarchive.com/",
    "Creative West / CaFE": "https://opportunities.wearecreativewest.org/",
    "CallForEntries": "https://www.callforentries.com/",
    "Artist Communities Alliance": "https://artistcommunities.org/",
    "On the Move": "https://on-the-move.org/",
    "4Culture": "https://www.4culture.org/",
    "ArtsWA": "https://www.arts.wa.gov/",
    "Seattle Office of Arts & Culture": "https://www.seattle.gov/arts",
    "Aperture": "https://aperture.org/",
    "ArtConnect": "https://www.artconnect.com/",
    "Web search": "",
}
SOURCE_HOME.update({source: url for source, url, _title in WATCH_PAGES})

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CUSTOM_SOURCES_FILE = os.path.join(ROOT, "custom_sources.json")


def normalize_source_url(value):
    url = (value or "").strip()
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("Enter a full URL, including https://")
    return url


def source_name_from_url(url):
    host = urlparse(url).netloc.lower()
    if host.startswith("www."):
        host = host[4:]
    return host


def load_source_state():
    if not os.path.exists(CUSTOM_SOURCES_FILE):
        return {"added": [], "removed": []}
    with open(CUSTOM_SOURCES_FILE, "r") as handle:
        data = json.load(handle)
    if isinstance(data, list):
        return {"added": data, "removed": []}
    if isinstance(data, dict):
        return {
            "added": data.get("added") if isinstance(data.get("added"), list) else [],
            "removed": data.get("removed") if isinstance(data.get("removed"), list) else [],
        }
    return {"added": [], "removed": []}


def save_source_state(state):
    with open(CUSTOM_SOURCES_FILE, "w") as handle:
        json.dump(state, handle, indent=2)
        handle.write("\n")


def load_custom_sources():
    return load_source_state()["added"]


def load_removed_sources():
    return load_source_state()["removed"]


def source_enabled(name):
    return name not in load_removed_sources()


def scan_source_records():
    records = []
    seen = set()
    for name in SCAN_SOURCES:
        if not source_enabled(name):
            continue
        records.append({"name": name, "url": SOURCE_HOME.get(name, "")})
        seen.add(name)
    for item in load_custom_sources():
        name = item.get("source")
        if not name or name in seen or not source_enabled(name):
            continue
        records.append({"name": name, "url": item.get("url") or ""})
        seen.add(name)
    return records


def scan_source_names():
    return [record["name"] for record in scan_source_records()]


def add_custom_source(url):
    url = normalize_source_url(url)
    state = load_source_state()
    existing = {page[1] for page in WATCH_PAGES}
    existing.update(item.get("url") for item in state["added"])
    if url in existing:
        raise ValueError("That source is already on the list")
    entry = {"url": url, "source": source_name_from_url(url)}
    state["added"].append(entry)
    if entry["source"] in state["removed"]:
        state["removed"] = [name for name in state["removed"] if name != entry["source"]]
    save_source_state(state)
    return entry


def remove_source(name):
    name = (name or "").strip()
    if not name:
        raise ValueError("Choose a source to remove")
    state = load_source_state()
    known = set(SCAN_SOURCES)
    known.update(item.get("source") for item in state["added"])
    if name not in known:
        raise ValueError("That source is not on the list")
    state["added"] = [item for item in state["added"] if item.get("source") != name]
    if name in SCAN_SOURCES and name not in state["removed"]:
        state["removed"].append(name)
    save_source_state(state)
    return scan_source_records()


SEARCH_QUERIES = [
    "photography call for entry ecology OR soil OR fungi OR forest 2027",
    "environmental photography grant OR fellowship open call 2027",
    "science art residency soil OR ecology OR fungi photographer",
    "Pacific Northwest photography grant OR call for entry 2027",
    "international artist residency ecology photography open call",
]


def collect(fetcher):
    found = []
    notes = []

    if source_enabled("Artwork Archive"):
        aa_urls = [
            "https://www.artworkarchive.com/call-for-entry?opportunity_category_filter=7",
            "https://www.artworkarchive.com/call-for-entry?opportunity_category_filter=7&page=2",
            "https://www.artworkarchive.com/call-for-entry?opportunity_category_filter=7&page=3",
            "https://www.artworkarchive.com/call-for-entry",
            "https://www.artworkarchive.com/call-for-entry?page=2",
        ]
        for url in aa_urls:
            html = fetcher.get(url, js=True)
            if html:
                found.extend(parse_artwork_archive(html))
            else:
                notes.append("Artwork Archive failed: " + url)

    if source_enabled("Creative West / CaFE"):
        cw_urls = [
            "https://opportunities.wearecreativewest.org/search?keyword=photography",
            "https://opportunities.wearecreativewest.org/search?keyword=ecology",
            "https://opportunities.wearecreativewest.org/search?keyword=environment",
            "https://opportunities.wearecreativewest.org/search?keyword=grant",
            "https://opportunities.wearecreativewest.org/",
        ]
        for url in cw_urls:
            html = fetcher.get(url, js=True)
            if html:
                found.extend(parse_creative_west(html))
            else:
                notes.append("Creative West failed: " + url)

    if source_enabled("CallForEntries"):
        for url in [
            "https://www.callforentries.com/category/photography/",
            "https://www.callforentries.com/category/photography/?page=2",
            "https://www.callforentries.com/category/photography/residencies/",
            "https://www.callforentries.com/category/photography/publications/",
        ]:
            html = fetcher.get(url)
            if html:
                found.extend(parse_callforentries(html))
            else:
                notes.append("CallForEntries failed: " + url)

    if source_enabled("Artist Communities Alliance"):
        for url in [
            "https://artistcommunities.org/directory/open-calls",
            "https://artistcommunities.org/directory/ongoing-open-calls",
        ]:
            html = fetcher.get(url)
            if html:
                found.extend(parse_aca(html))
            else:
                notes.append("ACA failed: " + url)

    if source_enabled("On the Move"):
        for url in [
            "https://on-the-move.org/news",
            "https://on-the-move.org/news?page=1",
            "https://on-the-move.org/news?page=2",
        ]:
            html = fetcher.get(url)
            if html:
                found.extend(parse_on_the_move(html))
            else:
                notes.append("On the Move failed: " + url)

    if source_enabled("4Culture"):
        html = fetcher.get("https://www.4culture.org/grants-artist-calls/")
        if html:
            found.extend(parse_4culture(html))
        else:
            notes.append("4Culture failed")

    if source_enabled("ArtsWA"):
        html = fetcher.get("https://www.arts.wa.gov/grants/")
        if html:
            found.extend(parse_artswa(html))
        else:
            notes.append("ArtsWA failed")

    if source_enabled("Seattle Office of Arts & Culture"):
        html = fetcher.get("https://www.seattle.gov/arts/programs/grants")
        if html:
            found.extend(parse_seattle_arts(html))
        else:
            notes.append("Seattle Arts failed")

    if source_enabled("Aperture"):
        html = fetcher.get("https://aperture.org/calls-for-entry/")
        if html:
            found.extend(parse_aperture(html))
        else:
            notes.append("Aperture failed")

    if source_enabled("ArtConnect"):
        html = fetcher.get("https://www.magazine.artconnect.com/artist-opportunities/photography")
        if html:
            found.extend(parse_artconnect(html))
        else:
            notes.append("ArtConnect failed")

        html = fetcher.get("https://www.magazine.artconnect.com/artist-opportunities/nature-lover-opportunities")
        if html:
            found.extend(parse_artconnect(html))

    if source_enabled("Web search"):
        for query in SEARCH_QUERIES:
            html = fetcher.get("https://html.duckduckgo.com/html/?q=" + quote_plus(query))
            if html:
                found.extend(parse_ddg(html))
            else:
                notes.append("Web search failed: " + query)

    for source, url, title in WATCH_PAGES:
        if not source_enabled(source):
            continue
        html = fetcher.get(url)
        if html:
            found.extend(parse_watch_page(html, url, source, title))
        else:
            notes.append("Watch page failed: " + url)

    for item in load_custom_sources():
        url = item.get("url")
        source = item.get("source") or source_name_from_url(url)
        if not source_enabled(source):
            continue
        html = fetcher.get(url)
        if html:
            found.extend(parse_watch_page(html, url, source))
        else:
            notes.append("Custom source failed: " + url)

    return _dedupe(found), notes
