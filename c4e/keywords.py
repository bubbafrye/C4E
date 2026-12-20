import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEYWORDS_FILE = os.path.join(ROOT, "keywords.json")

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


def _clean_list(values, fallback):
    if not isinstance(values, list):
        return list(fallback)
    cleaned = []
    seen = set()
    for value in values:
        text = " ".join(str(value or "").split())
        key = text.lower()
        if not text or key in seen:
            continue
        cleaned.append(text)
        seen.add(key)
    return cleaned


def load_keyword_state():
    if not os.path.exists(KEYWORDS_FILE):
        return {"queries": list(DEFAULT_QUERIES), "terms": list(DEFAULT_TERMS)}
    with open(KEYWORDS_FILE, "r") as handle:
        data = json.load(handle)
    if not isinstance(data, dict):
        return {"queries": list(DEFAULT_QUERIES), "terms": list(DEFAULT_TERMS)}
    return {
        "queries": _clean_list(data.get("queries"), DEFAULT_QUERIES),
        "terms": _clean_list(data.get("terms"), DEFAULT_TERMS),
    }


def save_keyword_state(state):
    with open(KEYWORDS_FILE, "w") as handle:
        json.dump(state, handle, indent=2)
        handle.write("\n")


def keyword_records():
    state = load_keyword_state()
    return {
        "queries": state["queries"],
        "terms": state["terms"],
    }


def normalize_keyword(value):
    text = " ".join(str(value or "").split())
    if not text:
        raise ValueError("Enter a keyword or search query")
    return text


def add_keyword(kind, value):
    if kind not in ("queries", "terms"):
        raise ValueError("Choose web search or individual terms")
    text = normalize_keyword(value)
    state = load_keyword_state()
    existing = {item.lower() for item in state[kind]}
    if text.lower() in existing:
        raise ValueError("That keyword is already on the list")
    state[kind].append(text)
    save_keyword_state(state)
    return keyword_records()


def remove_keyword(kind, value):
    if kind not in ("queries", "terms"):
        raise ValueError("Choose web search or individual terms")
    text = normalize_keyword(value)
    state = load_keyword_state()
    next_list = [item for item in state[kind] if item.lower() != text.lower()]
    if len(next_list) == len(state[kind]):
        raise ValueError("That keyword is not on the list")
    state[kind] = next_list
    save_keyword_state(state)
    return keyword_records()
