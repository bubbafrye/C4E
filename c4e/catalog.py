import csv
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CATALOG_FILE = os.path.join(ROOT, "search.csv")
DOCS_CATALOG_FILE = os.path.join(ROOT, "docs", "search.csv")
COLUMNS = ["media", "keywords", "exclusion", "sources", "queries"]


def empty_catalog():
    return {column: [] for column in COLUMNS}


def _clean(value):
    return " ".join(str(value or "").split())


def catalog_paths():
    return [path for path in (DOCS_CATALOG_FILE, CATALOG_FILE) if os.path.exists(path)]


def catalog_exists():
    return bool(catalog_paths())


def catalog_read_path():
    paths = catalog_paths()
    if not paths:
        return None
    return max(paths, key=os.path.getmtime)


def _read_text(path):
    if not os.path.exists(path):
        return None
    with open(path, "r", newline="") as handle:
        return handle.read()


def _parse_catalog(path):
    catalog = empty_catalog()
    with open(path, "r", newline="") as handle:
        reader = csv.DictReader(handle)
        for row in reader:
            if not row:
                continue
            for column in COLUMNS:
                catalog[column].append(_clean(row.get(column)))
    return catalog


def load_catalog():
    path = catalog_read_path()
    if not path:
        return empty_catalog()
    catalog = _parse_catalog(path)
    texts = [_read_text(candidate) for candidate in (CATALOG_FILE, DOCS_CATALOG_FILE)]
    if texts[0] != texts[1]:
        save_catalog(catalog)
    return catalog


def column_values(catalog, column):
    values = []
    seen = set()
    for value in catalog.get(column) or []:
        text = _clean(value)
        key = text.lower()
        if not text or key in seen:
            continue
        values.append(text)
        seen.add(key)
    return values


def save_catalog(catalog):
    length = max([len(catalog.get(column) or []) for column in COLUMNS] + [0])
    rows = []
    for index in range(length):
        row = {}
        empty = True
        for column in COLUMNS:
            values = catalog.get(column) or []
            value = _clean(values[index]) if index < len(values) else ""
            row[column] = value
            if value:
                empty = False
        if not empty:
            rows.append(row)
    for path in (CATALOG_FILE, DOCS_CATALOG_FILE):
        directory = os.path.dirname(path)
        if directory:
            os.makedirs(directory, exist_ok=True)
        with open(path, "w", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=COLUMNS, lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)


def append_value(column, value):
    catalog = load_catalog()
    values = catalog.get(column) or []
    values.append(_clean(value))
    catalog[column] = values
    save_catalog(catalog)
    return catalog


def remove_value(column, value):
    catalog = load_catalog()
    target = _clean(value).lower()
    catalog[column] = [item for item in (catalog.get(column) or []) if _clean(item).lower() != target]
    save_catalog(catalog)
    return catalog
