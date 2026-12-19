const LOCAL_SCAN = "http://127.0.0.1:8765";

const state = {
  items: [],
  query: "",
  band: "all",
  type: "all",
  deadline: "all",
  sort: "score",
  dataBase: "",
};

const els = {
  scan: document.getElementById("scan"),
  updated: document.getElementById("updated"),
  total: document.getElementById("stat-total"),
  strong: document.getElementById("stat-strong"),
  good: document.getElementById("stat-good"),
  soon: document.getElementById("stat-soon"),
  query: document.getElementById("query"),
  band: document.getElementById("band"),
  type: document.getElementById("type"),
  deadline: document.getElementById("deadline"),
  sort: document.getElementById("sort"),
  count: document.getElementById("result-count"),
  list: document.getElementById("list"),
};

const badgeLabel = {
  strong: "strong",
  good: "medium",
  watch: "low",
};

function daysLeft(deadline) {
  if (!deadline || deadline === "rolling") return null;
  const due = new Date(deadline + "T23:59:59");
  if (Number.isNaN(due.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((due - today) / 86400000);
}

function formatDeadline(item) {
  if (!item.deadline) return "Deadline not listed";
  if (item.deadline === "rolling") return "Rolling deadline";
  const left = daysLeft(item.deadline);
  if (left === 0) return `Deadline ${item.deadline}  ·  today`;
  if (left === 1) return `Deadline ${item.deadline}  ·  1 day left`;
  if (left != null) return `Deadline ${item.deadline}  ·  ${left} days left`;
  return `Deadline ${item.deadline}`;
}

function formatScanTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "last: scan time unavailable";
  return `last: ${date.toLocaleString()}`;
}

function matches(item) {
  const haystack = [
    item.title, item.summary, item.source, item.organization,
    item.location, item.type, item.categories, (item.reasons || []).join(" "),
  ].join(" ").toLowerCase();

  if (state.query && !haystack.includes(state.query)) return false;
  if (state.band !== "all" && item.band !== state.band) return false;
  if (state.type !== "all" && item.type !== state.type) return false;

  const left = daysLeft(item.deadline);
  if (state.deadline === "rolling" && item.deadline !== "rolling") return false;
  if (state.deadline === "14" && !(left != null && left >= 0 && left <= 14)) return false;
  if (state.deadline === "30" && !(left != null && left >= 0 && left <= 30)) return false;
  if (left != null && left < 0) return false;
  return true;
}

function sorted(items) {
  const copy = items.slice();
  if (state.sort === "title") {
    copy.sort((a, b) => (a.title || "").localeCompare(b.title || ""));
  } else if (state.sort === "deadline") {
    copy.sort((a, b) => {
      const aLeft = daysLeft(a.deadline);
      const bLeft = daysLeft(b.deadline);
      const aRank = aLeft == null ? 9999 : aLeft;
      const bRank = bLeft == null ? 9999 : bLeft;
      return aRank - bRank || (b.score || 0) - (a.score || 0);
    });
  } else {
    copy.sort((a, b) => (b.score || 0) - (a.score || 0));
  }
  return copy;
}

function render() {
  const visible = sorted(state.items.filter(matches));
  els.count.textContent = `${visible.length} Opportunit${visible.length === 1 ? "y" : "ies"} found`;

  if (!visible.length) {
    els.list.innerHTML = `<p class="empty">No opportunities match these filters.</p>`;
    return;
  }

  els.list.innerHTML = visible.map((item) => {
    const band = item.band || "watch";
    const type = item.type ? item.type[0].toUpperCase() + item.type.slice(1) : "";
    const meta = [
      type,
      formatDeadline(item),
      item.fee,
      item.location,
      item.source,
    ].filter(Boolean).join("  ·  ");
    return `
      <article class="card">
        <div class="card-top">
          <h2><a href="${item.url}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title || "Untitled")}</a></h2>
          <span class="badge ${escapeHtml(band)}">${escapeHtml(badgeLabel[band] || band)}</span>
        </div>
        <p class="meta">${escapeHtml(meta)}</p>
      </article>
    `;
  }).join("");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function fillTypes(items) {
  const current = els.type.value;
  els.type.innerHTML = `<option value="all">All types</option>`;
  const types = [...new Set(items.map((item) => item.type).filter(Boolean))].sort();
  for (const type of types) {
    const option = document.createElement("option");
    option.value = type;
    option.textContent = type[0].toUpperCase() + type.slice(1);
    els.type.appendChild(option);
  }
  if ([...els.type.options].some((option) => option.value === current)) {
    els.type.value = current;
  }
}

function applyScan(data) {
  state.items = data.items || [];
  els.total.textContent = data.counts?.total ?? state.items.length;
  els.strong.textContent = data.counts?.strong ?? "0";
  els.good.textContent = data.counts?.good ?? "0";
  els.soon.textContent = data.counts?.soon ?? "0";
  els.updated.textContent = data.generated_at
    ? formatScanTime(data.generated_at)
    : "last: scan time unavailable";
  fillTypes(state.items);
  render();
}

function dataUrl(path) {
  return `${state.dataBase}${path}`;
}

async function load({ refresh = false } = {}) {
  const suffix = refresh ? `?t=${Date.now()}` : "";
  const response = await fetch(dataUrl(`opportunities.json${suffix}`));
  if (!response.ok) throw new Error("Could not load opportunities.json");
  applyScan(await response.json());
}

function localScanBases() {
  const bases = [];
  if (location.hostname === "127.0.0.1" || location.hostname === "localhost") {
    bases.push("");
  }
  if (!bases.includes(LOCAL_SCAN) && location.origin !== LOCAL_SCAN) {
    bases.push(LOCAL_SCAN);
  }
  return bases;
}

async function findLocalScanner() {
  for (const base of localScanBases()) {
    try {
      const response = await fetch(`${base}/health`, { cache: "no-store" });
      if (response.ok) return base;
    } catch (error) {
      continue;
    }
  }
  return null;
}

async function runLocalScan() {
  const base = await findLocalScanner();
  if (base == null) {
    throw new Error("Start the local scan server, then try Scan Now again.");
  }
  const response = await fetch(`${base}/scan`, { method: "POST" });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.ok) {
    throw new Error(payload.error || "The local scan failed.");
  }
  state.dataBase = base;
  await load({ refresh: true });
}

for (const key of ["query", "band", "type", "deadline", "sort"]) {
  els[key].addEventListener("input", () => {
    state[key] = els[key].value.trim().toLowerCase();
    if (key !== "query") state[key] = els[key].value;
    render();
  });
}

els.scan.addEventListener("click", async () => {
  if (els.scan.disabled) return;
  els.scan.disabled = true;
  els.scan.setAttribute("aria-busy", "true");
  els.scan.textContent = "Scanning…";
  els.updated.textContent = "Scanning on this computer";
  try {
    await runLocalScan();
  } catch (error) {
    els.updated.textContent = error.message;
  } finally {
    els.scan.disabled = false;
    els.scan.removeAttribute("aria-busy");
    els.scan.textContent = "Scan Now";
  }
});

load().catch((error) => {
  els.updated.textContent = error.message;
  els.list.innerHTML = `<p class="empty">The dashboard could not load the latest scan.</p>`;
});
