import json
import os
import subprocess
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

from c4e.run import ROOT, main as run_scan
from c4e.keywords import add_keyword, keyword_records, remove_keyword
from c4e.sources import add_custom_source, remove_source, scan_source_records


HOST = "127.0.0.1"
PORT = 8765
DOCS = os.path.join(ROOT, "docs")
ALLOWED_ORIGINS = {
    "https://bubbafrye.github.io",
    "https://hurstfrye.com",
    "https://www.hurstfrye.com",
    "http://127.0.0.1:8765",
    "http://localhost:8765",
}
SCAN_LOCK = threading.Lock()
CATALOG_FILES = ["search.csv", os.path.join("docs", "search.csv")]


def publish_file(path, message):
    paths = path if isinstance(path, (list, tuple)) else [path]
    add = subprocess.run(
        ["git", "add", "--"] + list(paths),
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    if add.returncode != 0:
        raise RuntimeError(add.stderr.strip() or "Could not stage %s" % ", ".join(paths))

    staged = subprocess.run(
        ["git", "diff", "--cached", "--quiet", "--"] + list(paths),
        cwd=ROOT,
    )
    if staged.returncode != 0:
        commit = subprocess.run(
            ["git", "commit", "--only", "-m", message, "--"] + list(paths),
            cwd=ROOT,
            capture_output=True,
            text=True,
        )
        if commit.returncode != 0:
            raise RuntimeError(commit.stderr.strip() or commit.stdout.strip() or "Could not commit %s" % ", ".join(paths))

    push = subprocess.run(
        ["git", "push", "origin", "HEAD"],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    if push.returncode != 0:
        raise RuntimeError(push.stderr.strip() or "Could not push %s" % ", ".join(paths))


def publish_catalog(message):
    publish_file(CATALOG_FILES, message)


class DashboardHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DOCS, **kwargs)

    def end_headers(self):
        origin = self.headers.get("Origin")
        if origin in ALLOWED_ORIGINS or self._local_origin(origin):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/health":
            self._json(200, {"ok": True, "scanning": SCAN_LOCK.locked()})
            return
        if path == "/sources":
            self._json(200, {"ok": True, "sources": scan_source_records()})
            return
        if path == "/keywords":
            self._json(200, {"ok": True, "keywords": keyword_records()})
            return
        super().do_GET()

    def do_POST(self):
        path = urlparse(self.path).path
        if path == "/sources":
            try:
                payload = self._read_json()
                entry = add_custom_source(payload.get("url"))
            except ValueError as error:
                self._json(400, {"ok": False, "error": str(error)})
                return
            except Exception as error:
                self._json(500, {"ok": False, "error": str(error)})
                return
            self._json(200, self._source_result(entry=entry))
            return
        if path == "/sources/remove":
            try:
                payload = self._read_json()
                remove_source(payload.get("source"))
            except ValueError as error:
                self._json(400, {"ok": False, "error": str(error)})
                return
            except Exception as error:
                self._json(500, {"ok": False, "error": str(error)})
                return
            self._json(200, self._source_result())
            return
        if path == "/keywords":
            try:
                payload = self._read_json()
                keywords = add_keyword(payload.get("kind"), payload.get("value"))
            except ValueError as error:
                self._json(400, {"ok": False, "error": str(error)})
                return
            except Exception as error:
                self._json(500, {"ok": False, "error": str(error)})
                return
            self._json(200, self._keyword_result(keywords))
            return
        if path == "/keywords/remove":
            try:
                payload = self._read_json()
                keywords = remove_keyword(payload.get("kind"), payload.get("value"))
            except ValueError as error:
                self._json(400, {"ok": False, "error": str(error)})
                return
            except Exception as error:
                self._json(500, {"ok": False, "error": str(error)})
                return
            self._json(200, self._keyword_result(keywords))
            return
        if path != "/scan":
            self._json(404, {"ok": False, "error": "Not found"})
            return
        if not SCAN_LOCK.acquire(blocking=False):
            self._json(409, {"ok": False, "error": "A scan is already running"})
            return
        try:
            code = run_scan()
            if code != 0:
                self._json(500, {"ok": False, "error": "Scan finished with errors"})
                return
            with open(os.path.join(DOCS, "opportunities.json"), "r") as handle:
                payload = json.load(handle)
            self._json(200, {
                "ok": True,
                "generated_at": payload.get("generated_at"),
                "counts": payload.get("counts"),
            })
        except Exception as error:
            self._json(500, {"ok": False, "error": str(error)})
        finally:
            SCAN_LOCK.release()

    def log_message(self, format, *args):
        print("[%s] %s" % (self.log_date_time_string(), format % args))

    def _source_result(self, entry=None):
        published = True
        publish_error = ""
        try:
            publish_catalog("Update search sources.")
        except Exception as error:
            published = False
            publish_error = str(error)
        payload = {
            "ok": True,
            "sources": scan_source_records(),
            "published": published,
            "publish_error": publish_error,
        }
        if entry is not None:
            payload["source"] = entry
        return payload

    def _keyword_result(self, keywords):
        published = True
        publish_error = ""
        try:
            publish_catalog("Update search keywords.")
        except Exception as error:
            published = False
            publish_error = str(error)
        return {
            "ok": True,
            "keywords": keywords,
            "published": published,
            "publish_error": publish_error,
        }

    def _read_json(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return {}
        return json.loads(self.rfile.read(length).decode("utf-8"))

    def _json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    @staticmethod
    def _local_origin(origin):
        if not origin:
            return False
        return origin.startswith("http://127.0.0.1:") or origin.startswith("http://localhost:")


def main():
    server = ThreadingHTTPServer((HOST, PORT), DashboardHandler)
    print("C4E dashboard: http://%s:%s/" % (HOST, PORT))
    print("Scan endpoint: POST http://%s:%s/scan" % (HOST, PORT))
    server.serve_forever()


if __name__ == "__main__":
    main()
