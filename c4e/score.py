import re

from c4e.keywords import load_keyword_state
from c4e.util import clean_text, days_until


HIGH_THEME = (
    "soil", "soils", "fungi", "fungal", "mycelium", "mycelia", "forest floor",
    "understory", "mycorrhiza", "humus", "loam", "subterranean", "rhizosphere",
)
MID_THEME = (
    "ecology", "ecological", "ecosystem", "environmental", "habitat",
    "conservation", "climate", "watershed", "botanical", "botany", "forest",
    "biodiversity", "regenerative", "agriculture", "more-than-human",
    "landscape", "nature photography", "environmental photography",
)
PHOTO = (
    "photography", "photographer", "photographers", "photographic", "photo exhibit",
    "photo exhibition", "lens-based",
)
LOCAL = (
    "seattle", "king county", "washington", "pacific northwest", "cascadia",
    "portland", "oregon", "puget sound",
)
ART = (
    "artist", "arts", "exhibition", "residency", "grant", "fellowship", "call for",
)


def _hits(blob, terms):
    found = []
    for term in terms:
        pattern = r"\b%s\b" % re.escape(term)
        if re.search(pattern, blob):
            found.append(term)
    return found


def score_opportunity(item):
    blob = " ".join([
        item.get("title") or "",
        item.get("summary") or "",
        item.get("organization") or "",
        item.get("location") or "",
        item.get("eligibility") or "",
        item.get("type") or "",
        item.get("categories") or "",
    ]).lower()

    score = 0
    reasons = []

    terms = [term.lower() for term in load_keyword_state()["terms"]]
    mid_defaults = set(MID_THEME) | {"ecology", "environment"}
    known = set(HIGH_THEME) | mid_defaults | set(PHOTO) | {"grant"}
    high_hits = _hits(blob, [term for term in terms if term in HIGH_THEME])
    mid_hits = _hits(blob, [term for term in terms if term in mid_defaults or term not in known])
    photo_hits = _hits(blob, [term for term in terms if term in PHOTO])
    local_hits = _hits(blob, LOCAL)

    if high_hits:
        score += 40
        reasons.append("soil/ecology theme: " + ", ".join(high_hits[:3]))
    if mid_hits:
        score += min(24, 8 * len(set(mid_hits[:3])))
        reasons.append("environmental theme: " + ", ".join(list(dict.fromkeys(mid_hits))[:3]))
    if photo_hits:
        score += 22
        reasons.append("photography")
    if photo_hits and (high_hits or mid_hits):
        score += 10
        reasons.append("photography plus environmental theme")
    if local_hits:
        score += 10
        reasons.append("Pacific Northwest / local")
    if _hits(blob, ART):
        score += 6

    kind = item.get("type") or ""
    if kind in ("grant", "residency", "commission", "publication", "award", "exhibition"):
        score += 4
    if kind == "grant":
        score += 8
        reasons.append("funding opportunity")
    if item.get("source") in ("4Culture", "ArtsWA", "Seattle Office of Arts & Culture"):
        score += 8
        reasons.append("regional funder")

    if "high school" in blob or re.search(r"\byouth\b", blob):
        score -= 20
        reasons.append("youth/student call")

    remaining = days_until(item.get("deadline"))
    passed = remaining is not None and remaining < 0
    if remaining is not None:
        if passed:
            score -= 50
            reasons.append("deadline passed")
        elif remaining <= 7:
            score += 8
            reasons.append("deadline within 7 days")
        elif remaining <= 21:
            score += 4
            reasons.append("deadline within 21 days")

    if passed:
        band = "watch"
    elif high_hits or (photo_hits and mid_hits) or score >= 44:
        band = "strong"
    elif score >= 26:
        band = "good"
    else:
        band = "watch"

    item["score"] = score
    item["band"] = band
    item["reasons"] = reasons
    item["days_left"] = remaining
    item["title"] = clean_text(item.get("title"))
    return item
