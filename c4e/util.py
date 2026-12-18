import hashlib
import html
import re
from datetime import datetime, date
from typing import Optional
from urllib.parse import urljoin, urlparse, parse_qs, unquote


MONTHS = {
    "january": 1, "february": 2, "march": 3, "april": 4, "may": 5, "june": 6,
    "july": 7, "august": 8, "september": 9, "october": 10, "november": 11, "december": 12,
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "jun": 6, "jul": 7, "aug": 8,
    "sep": 9, "sept": 9, "oct": 10, "nov": 11, "dec": 12,
}


def clean_text(value: Optional[str]) -> str:
    if not value:
        return ""
    return re.sub(r"\s+", " ", html.unescape(value)).strip()


def abs_url(base: str, href: Optional[str]) -> str:
    if not href:
        return ""
    return urljoin(base, href.strip())


def opportunity_id(url: str, title: str) -> str:
    key = (url or "").split("#")[0].rstrip("/").lower() or clean_text(title).lower()
    return hashlib.sha1(key.encode("utf-8")).hexdigest()[:16]


def parse_deadline(text: str) -> Optional[str]:
    raw = clean_text(text)
    if not raw:
        return None
    lowered = raw.lower()
    if any(token in lowered for token in ("ongoing", "rolling", "open until filled")):
        return "rolling"

    iso = re.search(r"(20\d{2})-(\d{2})-(\d{2})", raw)
    if iso:
        return "%s-%s-%s" % iso.groups()

    match = re.search(
        r"\b(January|February|March|April|May|June|July|August|September|October|November|December|"
        r"Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b",
        raw,
        re.I,
    )
    if match:
        month = MONTHS[match.group(1).lower().rstrip(".")]
        return date(int(match.group(3)), month, int(match.group(2))).isoformat()

    match = re.search(
        r"\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December|"
        r"Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?,?\s+(20\d{2})\b",
        raw,
        re.I,
    )
    if match:
        month = MONTHS[match.group(2).lower().rstrip(".")]
        return date(int(match.group(3)), month, int(match.group(1))).isoformat()

    match = re.search(
        r"\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+(\d{1,2}),?\s+(20\d{2})\b",
        raw,
        re.I,
    )
    if match:
        month = MONTHS[match.group(1).lower()]
        return date(int(match.group(3)), month, int(match.group(2))).isoformat()
    return None


def days_until(deadline: Optional[str], today: Optional[date] = None) -> Optional[int]:
    if not deadline or deadline == "rolling":
        return None
    today = today or date.today()
    try:
        due = datetime.strptime(deadline, "%Y-%m-%d").date()
    except ValueError:
        return None
    return (due - today).days


def classify_type(text: str) -> str:
    blob = text.lower()
    rules = [
        ("grant", ("grant", "fellowship", "funding", "award fund", "stipend")),
        ("residency", ("residency", "residence", "artist-in-residence", "air ")),
        ("commission", ("commission", "public art", "rfq", "request for qualifications")),
        ("publication", ("publication", "magazine", "journal", "book prize", "photobook")),
        ("award", ("award", "prize", "competition", "contest")),
        ("exhibition", ("exhibition", "call for entry", "juried", "show")),
    ]
    for label, needles in rules:
        if any(needle in blob for needle in needles):
            return label
    return "opportunity"


def unwrap_ddg(href: str) -> str:
    if "uddg=" in href:
        parsed = urlparse(href)
        values = parse_qs(parsed.query).get("uddg")
        if values:
            return unquote(values[0])
    if href.startswith("//"):
        return "https:" + href
    return href
