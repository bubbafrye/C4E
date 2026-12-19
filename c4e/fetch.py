import os
import subprocess
import sys
import time
from typing import Optional

import requests

from c4e.util import clean_text


class Fetcher:
    def __init__(self, config):
        scan = config["scan"]
        self.session = requests.Session()
        self.session.headers.update({
            "User-Agent": scan["user_agent"],
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
        })
        self.timeout = scan["request_timeout_seconds"]
        self.chrome_path = os.environ.get("C4E_CHROME_PATH") or scan["chrome_path"]
        self.chrome_timeout = scan["chrome_timeout_seconds"]
        self.delay = scan["polite_delay_seconds"]
        self.user_agent = scan["user_agent"]
        self.no_sandbox = os.environ.get("C4E_CHROME_NO_SANDBOX") == "1" or sys.platform.startswith("linux")
        self.errors = []

    def get(self, url: str, js: bool = False) -> Optional[str]:
        time.sleep(self.delay)
        html = None if js else self._get_requests(url)
        if html and not self._blocked(html):
            return html
        html = self._get_chrome(url)
        if html and not self._blocked(html):
            return html
        self.errors.append(url)
        return None

    def _get_requests(self, url: str) -> Optional[str]:
        try:
            response = self.session.get(url, timeout=self.timeout)
            if response.status_code >= 400:
                return None
            response.encoding = response.apparent_encoding or "utf-8"
            return response.text
        except requests.RequestException:
            return None

    def _get_chrome(self, url: str) -> Optional[str]:
        command = [
            self.chrome_path,
            "--headless=new",
            "--disable-gpu",
            "--no-first-run",
            "--disable-extensions",
            "--virtual-time-budget=20000",
            "--user-agent=%s" % self.user_agent,
            "--dump-dom",
            url,
        ]
        if self.no_sandbox:
            command[1:1] = ["--no-sandbox", "--disable-dev-shm-usage"]
        try:
            result = subprocess.run(
                command,
                capture_output=True,
                timeout=self.chrome_timeout,
                check=False,
            )
        except (OSError, subprocess.TimeoutExpired):
            return None
        html = result.stdout.decode("utf-8", errors="replace")
        return html if html.strip() else None

    @staticmethod
    def _blocked(html: str) -> bool:
        sample = clean_text(html[:1500]).lower()
        return "just a moment" in sample or "cf-mitigated" in sample or "challenge-platform" in sample
