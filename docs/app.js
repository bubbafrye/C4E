const state = {
  items: [],
  query: "",
  band: "all",
  type: "all",
  deadline: "all",
  sort: "score",
};

const els = {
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
  if (left === 0) return `Deadline ${item.deadline} · today`;
  if (left === 1) return `Deadline ${item.deadline} · 1 day left`;
  if (left != null) return `Deadline ${item.deadline} · ${left} days left`;
  return `Deadline ${item.deadline}`;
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
  els.count.textContent = `${visible.length} opportunit${visible.length === 1 ? "y" : "ies"} shown`;

  if (!visible.length) {
    els.list.innerHTML = `<p class="empty">No opportunities match these filters.</p>`;
    return;
  }

  els.list.innerHTML = visible.map((item) => {
    const meta = [
      item.type,
      formatDeadline(item),
      item.fee,
      item.location,
      item.source,
    ].filter(Boolean).join(" · ");
    const why = (item.reasons || []).join(" · ");
    return `
      <article class="card">
        <div class="card-top">
          <h2><a href="${item.url}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title || "Untitled")}</a></h2>
          <span class="badge ${escapeHtml(item.band || "watch")}">${escapeHtml(item.band || "watch")}</span>
        </div>
        <p class="meta">${escapeHtml(meta)}</p>
        ${item.summary ? `<p class="summary">${escapeHtml(item.summary)}</p>` : ""}
        ${why ? `<p class="why">${escapeHtml(why)}</p>` : ""}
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
  const types = [...new Set(items.map((item) => item.type).filter(Boolean))].sort();
  for (const type of types) {
    const option = document.createElement("option");
    option.value = type;
    option.textContent = type[0].toUpperCase() + type.slice(1);
    els.type.appendChild(option);
  }
}

async function load() {
  const response = await fetch("opportunities.json");
  if (!response.ok) throw new Error("Could not load opportunities.json");
  const data = await response.json();
  state.items = data.items || [];
  els.total.textContent = data.counts?.total ?? state.items.length;
  els.strong.textContent = data.counts?.strong ?? "0";
  els.good.textContent = data.counts?.good ?? "0";
  els.soon.textContent = data.counts?.soon ?? "0";
  els.updated.textContent = data.generated_at
    ? `Last scan ${new Date(data.generated_at).toLocaleString()}`
    : "Scan time unavailable";
  fillTypes(state.items);
  render();
}

for (const key of ["query", "band", "type", "deadline", "sort"]) {
  els[key].addEventListener("input", () => {
    state[key] = els[key].value.trim().toLowerCase();
    if (key !== "query") state[key] = els[key].value;
    render();
  });
}

load().catch((error) => {
  els.updated.textContent = error.message;
  els.list.innerHTML = `<p class="empty">The dashboard could not load the latest scan.</p>`;
});
