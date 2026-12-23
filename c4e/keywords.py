import re

from c4e.catalog import catalog_exists, column_values, load_catalog, save_catalog

DEFAULT_QUERIES = [
    "photography call for entry ecology OR soil OR fungi OR forest 2027",
    "environmental photography grant OR fellowship open call 2027",
    "science art residency soil OR ecology OR fungi photographer",
    "Pacific Northwest photography grant OR call for entry 2027",
    "international artist residency ecology photography open call",
]

DEFAULT_TERMS = [
    "photography",
    "ecology",
    "environment",
    "grant",
    "soil",
    "soils",
    "fungi",
    "fungal",
    "mycelium",
    "mycelia",
    "forest floor",
    "understory",
    "mycorrhiza",
    "humus",
    "loam",
    "subterranean",
    "rhizosphere",
    "ecological",
    "ecosystem",
    "environmental",
    "habitat",
    "conservation",
    "climate",
    "watershed",
    "botanical",
    "botany",
    "forest",
    "biodiversity",
    "regenerative",
    "agriculture",
    "more-than-human",
    "landscape",
    "nature photography",
    "environmental photography",
    "photographer",
    "photographers",
    "photographic",
    "photo exhibit",
    "photo exhibition",
    "lens-based",
]

DEFAULT_EXCLUSIONS = []


def load_keyword_state():
    if not catalog_exists():
        return {
            "queries": list(DEFAULT_QUERIES),
            "terms": list(DEFAULT_TERMS),
            "exclusions": list(DEFAULT_EXCLUSIONS),
        }
    catalog = load_catalog()
    return {
        "queries": column_values(catalog, "queries"),
        "terms": column_values(catalog, "keywords"),
        "exclusions": column_values(catalog, "exclusion"),
    }


def save_keyword_state(state):
    catalog = load_catalog()
    catalog["queries"] = list(state.get("queries") or [])
    catalog["keywords"] = list(state.get("terms") or [])
    catalog["exclusion"] = list(state.get("exclusions") or [])
    save_catalog(catalog)


def keyword_records():
    state = load_keyword_state()
    return {
        "queries": state["queries"],
        "terms": state["terms"],
        "exclusions": state["exclusions"],
    }


def item_blob(item):
    return " ".join([
        item.get("title") or "",
        item.get("summary") or "",
        item.get("organization") or "",
        item.get("location") or "",
        item.get("eligibility") or "",
        item.get("type") or "",
        item.get("categories") or "",
        item.get("source") or "",
    ]).lower()


def item_excluded(item, exclusions=None):
    terms = exclusions if exclusions is not None else load_keyword_state()["exclusions"]
    blob = item_blob(item)
    for term in terms:
        if re.search(r"\b%s\b" % re.escape(term.lower()), blob):
            return True
    return False


def normalize_keyword(value):
    text = " ".join(str(value or "").split())
    if not text:
        raise ValueError("Enter a keyword or search query")
    return text


def add_keyword(kind, value):
    if kind not in ("queries", "terms", "exclusions"):
        raise ValueError("Choose web search, individual terms, or exclusions")
    text = normalize_keyword(value)
    state = load_keyword_state()
    existing = {item.lower() for item in state[kind]}
    if text.lower() in existing:
        raise ValueError("That keyword is already on the list")
    state[kind].append(text)
    save_keyword_state(state)
    return keyword_records()


def remove_keyword(kind, value):
    if kind not in ("queries", "terms", "exclusions"):
        raise ValueError("Choose web search, individual terms, or exclusions")
    text = normalize_keyword(value)
    state = load_keyword_state()
    next_list = [item for item in state[kind] if item.lower() != text.lower()]
    if len(next_list) == len(state[kind]):
        raise ValueError("That keyword is not on the list")
    state[kind] = next_list
    save_keyword_state(state)
    return keyword_records()
