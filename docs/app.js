const LOCAL_SCAN = "http://127.0.0.1:8765";
const STATUS_STORAGE = "c4e-opportunity-status";
const STATUS_OPTIONS = [
  { id: "in-progress", label: "IN PROGRESS", name: "In progress" },
  { id: "complete", label: "COMPLETE", name: "Complete" },
  { id: "follow-up", label: "FOLLOW UP", name: "Follow up" },
  { id: "mute", label: "MUTE", name: "Mute" },
  { id: "ellipses", label: "•••", name: "Clear status" },
];
const STATUS_FILTERS = [
  { id: "in-progress", label: "In progress" },
  { id: "complete", label: "Complete" },
  { id: "follow-up", label: "Follow up" },
  { id: "mute", label: "Mute" },
  { id: "default", label: "•••" },
];
const DEFAULT_STATUS_FILTERS = ["in-progress", "complete", "default"];

const state = {
  items: [],
  query: "",
  statusFilters: new Set(DEFAULT_STATUS_FILTERS),
  types: new Set(),
  availableTypes: [],
  typesReady: false,
  deadline: "all",
  sort: "score",
  dataBase: "",
  sources: [],
  keywords: { queries: [], terms: [], exclusions: [] },
  statuses: loadStatuses(),
};

const els = {
  scan: document.getElementById("scan"),
  updated: document.getElementById("updated"),
  query: document.getElementById("query"),
  statusFilter: document.getElementById("status-filter"),
  statusSummary: document.getElementById("status-summary"),
  statusFilterMenu: document.getElementById("status-filter-menu"),
  type: document.getElementById("type"),
  typeSummary: document.getElementById("type-summary"),
  typeMenu: document.getElementById("type-menu"),
  deadline: document.getElementById("deadline"),
  sort: document.getElementById("sort"),
  count: document.getElementById("result-count"),
  list: document.getElementById("list"),
  sourcesOpen: document.getElementById("sources-open"),
  sourcesClose: document.getElementById("sources-close"),
  sourcesDialog: document.getElementById("sources-dialog"),
  sourcesBody: document.querySelector("#sources-dialog .popover-body"),
  sourceTabs: [...document.querySelectorAll("#sources-dialog [role='tab']")],
  sourcesList: document.getElementById("sources-list"),
  sourceAdd: document.getElementById("source-add"),
  sourceUrl: document.getElementById("source-url"),
  sourceAddButton: document.getElementById("source-add-button"),
  keywordQueries: document.getElementById("keyword-queries"),
  keywordTerms: document.getElementById("keyword-terms"),
  keywordExclusions: document.getElementById("keyword-exclusions"),
  keywordQueryAdd: document.getElementById("keyword-query-add"),
  keywordQueryValue: document.getElementById("keyword-query-value"),
  keywordQueryAddButton: document.getElementById("keyword-query-add-button"),
  keywordTermAdd: document.getElementById("keyword-term-add"),
  keywordTermValue: document.getElementById("keyword-term-value"),
  keywordTermAddButton: document.getElementById("keyword-term-add-button"),
  keywordExclusionAdd: document.getElementById("keyword-exclusion-add"),
  keywordExclusionValue: document.getElementById("keyword-exclusion-value"),
  keywordExclusionAddButton: document.getElementById("keyword-exclusion-add-button"),
  keywordAddStatus: document.getElementById("keyword-add-status"),
  modalScrim: document.getElementById("modal-scrim"),
  followUpDialog: document.getElementById("follow-up-dialog"),
  followUpClose: document.getElementById("follow-up-close"),
  followUpTitle: document.getElementById("follow-up-title"),
  followUpAmount: document.getElementById("follow-up-amount"),
  followUpUnit: document.getElementById("follow-up-unit"),
  followUpDate: document.getElementById("follow-up-date"),
  followUpNativeDate: document.getElementById("follow-up-native-date"),
  followUpError: document.getElementById("follow-up-error"),
  followUpTimeError: document.getElementById("follow-up-time-error"),
  followUpNone: document.getElementById("follow-up-none"),
  followUpApply: document.getElementById("follow-up-apply"),
};

let activeModal = null;
let pendingFollowUp = null;

const FALLBACK_SOURCES = [
  { name: "Artwork Archive", url: "https://www.artworkarchive.com/" },
  { name: "Creative West / CaFE", url: "https://opportunities.wearecreativewest.org/" },
  { name: "CallForEntries", url: "https://www.callforentries.com/" },
  { name: "Artist Communities Alliance", url: "https://artistcommunities.org/" },
  { name: "On the Move", url: "https://on-the-move.org/" },
  { name: "4Culture", url: "https://www.4culture.org/" },
  { name: "ArtsWA", url: "https://www.arts.wa.gov/" },
  { name: "Seattle Office of Arts & Culture", url: "https://www.seattle.gov/arts" },
  { name: "Aperture", url: "https://aperture.org/" },
  { name: "ArtConnect", url: "https://www.artconnect.com/" },
  { name: "Web search", url: "" },
  { name: "W. Eugene Smith Fund", url: "https://www.smithfund.org/eugene-smith-grant" },
  { name: "Creative Capital", url: "https://creative-capital.org/creative-capital-award/" },
  { name: "Guggenheim Foundation", url: "https://www.gf.org/program/john-simon-guggenheim-memorial-foundation-fellowship/" },
  { name: "Vital Impacts", url: "https://vitalimpacts.org/pages/the-vital-impacts-environmental-photography-grant" },
  { name: "Sitka Center for Art and Ecology", url: "https://www.sitkacenter.org/residencies" },
  { name: "Caldera", url: "https://www.calderaarts.org/residencies" },
  { name: "Lenscratch", url: "https://lenscratch.com/exhibitions/submit/" },
  { name: "Urban Soils Institute", url: "https://urbansoils.org/aes-calling-the-curious-creative" },
  { name: "Orion Magazine", url: "https://orionmagazine.org/submissions/" },
  { name: "Terrain.org", url: "https://www.terrain.org/submit/" },
];

const SOURCE_URLS = Object.fromEntries(FALLBACK_SOURCES.map((source) => [source.name, source.url]));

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

function parseScanTime(value) {
  const text = String(value || "");
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(text)) return new Date(text);
  const localDashboard = location.hostname === "127.0.0.1" || location.hostname === "localhost";
  return new Date(localDashboard ? text : `${text}Z`);
}

function formatScanTime(value) {
  const date = parseScanTime(value);
  if (Number.isNaN(date.getTime())) return "last: scan time unavailable";
  return `last: ${date.toLocaleString()}`;
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function itemExcluded(item) {
  const blob = [
    item.title, item.summary, item.organization, item.location,
    item.eligibility, item.type, item.categories, item.source,
  ].join(" ").toLowerCase();
  return (state.keywords.exclusions || []).some((term) => {
    const pattern = new RegExp(`\\b${escapeRegExp(String(term).toLowerCase())}\\b`);
    return pattern.test(blob);
  });
}

function matches(item) {
  const haystack = [
    item.title, item.summary, item.source, item.organization,
    item.location, item.type, item.categories, (item.reasons || []).join(" "),
  ].join(" ").toLowerCase();

  if (itemExcluded(item)) return false;
  if (state.query && !haystack.includes(state.query)) return false;
  if (!state.statusFilters.has(opportunityStatus(item))) return false;
  if (!state.types.has(item.type)) return false;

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
  } else if (state.sort === "type") {
    copy.sort((a, b) => (a.type || "").localeCompare(b.type || "") || (a.title || "").localeCompare(b.title || ""));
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

function loadStatuses() {
  try {
    const raw = JSON.parse(localStorage.getItem(STATUS_STORAGE) || "{}");
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

function saveStatuses() {
  localStorage.setItem(STATUS_STORAGE, JSON.stringify(state.statuses));
}

function opportunityKey(item) {
  return item.id || item.url || item.title || "";
}

function statusRecord(id) {
  const value = state.statuses[id];
  if (!value) return { status: "default" };
  if (typeof value === "string") {
    return STATUS_OPTIONS.some((option) => option.id === value && option.id !== "ellipses")
      ? { status: value }
      : { status: "default" };
  }
  if (value && typeof value === "object" && STATUS_OPTIONS.some((option) => option.id === value.status && option.id !== "ellipses")) {
    return value;
  }
  return { status: "default" };
}

function opportunityStatus(item) {
  return statusRecord(opportunityKey(item)).status;
}

function formatFollowUpDisplay(date) {
  return `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}/${date.getFullYear()}`;
}

function followUpDateFromRelative(amount, unit) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  if (unit === "weeks") date.setDate(date.getDate() + amount * 7);
  else if (unit === "months") {
    const day = date.getDate();
    date.setDate(1);
    date.setMonth(date.getMonth() + amount);
    const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(day, last));
  } else date.setDate(date.getDate() + amount);
  const display = formatFollowUpDisplay(date);
  return {
    kind: "date",
    value: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
    display,
  };
}

function followUpLabel(followUp) {
  if (!followUp) return "";
  if (followUp.kind === "date") return followUp.display || "";
  if (followUp.kind !== "relative" || !followUp.amount || !followUp.unit) return "";
  return followUpDateFromRelative(followUp.amount, followUp.unit).display;
}

function findOpportunity(id) {
  return state.items.find((item) => opportunityKey(item) === id);
}

function parseFollowUpDate(value) {
  const match = String(value || "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return {
    kind: "date",
    value: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    display: formatFollowUpDisplay(date),
  };
}

function parseFollowUpRelative(amount, unit) {
  const text = String(amount || "").trim();
  if (!/^\d+$/.test(text)) return null;
  const value = Number(text);
  if (value < 1) return null;
  return { kind: "relative", amount: value, unit };
}

function formatNativeDate(value) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[2]}/${match[3]}/${match[1]}` : "";
}

function hideFollowUpError() {
  els.followUpError.hidden = true;
  els.followUpTimeError.hidden = true;
}

function showFollowUpError(message) {
  els.followUpTimeError.hidden = true;
  els.followUpError.textContent = message;
  els.followUpError.hidden = false;
}

function showFollowUpTimeError() {
  els.followUpError.hidden = true;
  els.followUpTimeError.hidden = false;
}

function isFollowUpInteger(value) {
  return /^\d+$/.test(String(value || "").trim());
}

function fillFollowUpForm(record) {
  els.followUpAmount.value = "";
  els.followUpUnit.value = "days";
  els.followUpDate.value = "";
  els.followUpNativeDate.value = "";
  hideFollowUpError();
  const followUp = record && record.followUp;
  if (!followUp) return;
  if (followUp.kind === "relative") {
    els.followUpAmount.value = String(followUp.amount);
    els.followUpUnit.value = followUp.unit || "days";
  } else if (followUp.kind === "date") {
    els.followUpDate.value = followUp.display || "";
    els.followUpNativeDate.value = followUp.value || "";
  }
}

function focusOpportunityStatus(id) {
  const toggle = els.list.querySelector(`.status[data-id="${CSS.escape(id)}"] .status-toggle`);
  if (toggle) toggle.focus();
}

function commitFollowUp(id, followUp) {
  if (!id) return;
  state.statuses[id] = followUp ? { status: "follow-up", followUp } : "follow-up";
  saveStatuses();
  render();
  focusOpportunityStatus(id);
}

function openFollowUpModal(id) {
  const item = findOpportunity(id);
  if (!item) return;
  const toggle = els.list.querySelector(`.status[data-id="${CSS.escape(id)}"] .status-toggle`);
  pendingFollowUp = { id, record: statusRecord(id) };
  els.followUpTitle.textContent = item.title || "Untitled";
  fillFollowUpForm(pendingFollowUp.record.status === "follow-up" ? pendingFollowUp.record : null);
  closeStatusMenus();
  openModal({
    openButton: toggle || els.followUpClose,
    closeButton: els.followUpClose,
    dialog: els.followUpDialog,
    onClose: () => {
      if (!pendingFollowUp) return;
      const pending = pendingFollowUp;
      pendingFollowUp = null;
      const keepDate = pending.record.status === "follow-up" ? pending.record.followUp : null;
      commitFollowUp(pending.id, keepDate);
    },
  });
}

function applyFollowUpDate() {
  if (!pendingFollowUp) return;
  const dateText = els.followUpDate.value.trim();
  const amountText = els.followUpAmount.value.trim();
  let followUp = null;
  if (dateText && amountText) {
    showFollowUpError("Multiple dates selected. Please clear one or both fields.");
    els.followUpDate.focus();
    return;
  }
  if (dateText) {
    followUp = parseFollowUpDate(dateText);
    if (!followUp) {
      showFollowUpError("Invalid date.  Please use mm/dd/yyyy format.");
      els.followUpDate.focus();
      return;
    }
  } else if (amountText) {
    if (!isFollowUpInteger(amountText)) {
      showFollowUpTimeError();
      els.followUpAmount.focus();
      return;
    }
    const relative = parseFollowUpRelative(amountText, els.followUpUnit.value);
    if (!relative) {
      showFollowUpError("Invalid date.  Please use mm/dd/yyyy format.");
      els.followUpAmount.focus();
      return;
    }
    followUp = followUpDateFromRelative(relative.amount, relative.unit);
  } else {
    showFollowUpError("Invalid date.  Please use mm/dd/yyyy format.");
    els.followUpDate.focus();
    return;
  }
  const id = pendingFollowUp.id;
  pendingFollowUp = null;
  hideFollowUpError();
  closeModal({ restoreFocus: false });
  commitFollowUp(id, followUp);
}

function skipFollowUpDate() {
  if (!pendingFollowUp) return;
  const id = pendingFollowUp.id;
  pendingFollowUp = null;
  closeModal({ restoreFocus: false });
  commitFollowUp(id, null);
}

function statusMarkup(item) {
  const key = opportunityKey(item);
  const value = opportunityStatus(item);
  const selected = STATUS_OPTIONS.find((option) => option.id === value);
  const isDefault = value === "default";
  const menuId = `status-menu-${key}`;
  const options = STATUS_OPTIONS.map((option) => {
    const checked = isDefault ? option.id === "ellipses" : option.id === value;
    return `<button class="status-option" type="button" role="option" id="${escapeHtml(menuId)}-${option.id}" data-status="${option.id}" aria-selected="${checked}" aria-label="${escapeHtml(option.name)}"><span>${escapeHtml(option.label)}</span>${checked ? `<img src="assets/selected-option-checkmark.svg" alt="" width="16" height="16">` : ""}</button>`;
  }).join("");
  return `
    <div class="status${isDefault ? " is-default" : ""}" data-id="${escapeHtml(key)}">
      <button class="status-toggle" type="button" aria-haspopup="listbox" aria-expanded="false" aria-controls="${escapeHtml(menuId)}" aria-label="${escapeHtml(isDefault ? "Status" : `Status: ${selected.name}`)}">
        <span class="status-value">${isDefault ? "•••" : escapeHtml(selected.label)}</span>
        ${isDefault ? "" : `<img class="status-chevron" src="assets/down-chevron.svg" alt="" width="14" height="14">`}
      </button>
      <div class="status-menu" id="${escapeHtml(menuId)}" role="listbox" aria-label="Status" hidden>${options}</div>
    </div>
  `;
}

function statusMenuOpen() {
  return Boolean(els.list.querySelector('.status-toggle[aria-expanded="true"]'));
}

function closeStatusMenus({ restoreFocus = false } = {}) {
  for (const toggle of els.list.querySelectorAll('.status-toggle[aria-expanded="true"]')) {
    toggle.setAttribute("aria-expanded", "false");
    const menu = toggle.parentElement.querySelector(".status-menu");
    if (menu) menu.hidden = true;
    if (restoreFocus) toggle.focus();
  }
}

function openStatusMenu(toggle) {
  closeTypeMenu();
  closeStatusFilterMenu();
  closeStatusMenus();
  const menu = toggle.parentElement.querySelector(".status-menu");
  if (!menu) return;
  toggle.setAttribute("aria-expanded", "true");
  menu.hidden = false;
  const current = menu.querySelector('[aria-selected="true"]') || menu.querySelector(".status-option");
  if (current) current.focus();
}

function setOpportunityStatus(id, value) {
  if (!id) return;
  if (value === "follow-up") {
    openFollowUpModal(id);
    return;
  }
  if (value === "ellipses" || value === "default") delete state.statuses[id];
  else state.statuses[id] = value;
  saveStatuses();
  render();
  focusOpportunityStatus(id);
}

function render() {
  const visible = sorted(state.items.filter(matches));
  const dueSoon = visible.filter((item) => {
    const left = daysLeft(item.deadline);
    return left != null && left >= 0 && left <= 14;
  }).length;
  els.count.innerHTML = `<span>${visible.length} Opportunit${visible.length === 1 ? "y" : "ies"} found</span><span aria-hidden="true">|</span><span>${dueSoon} Due in &lt;14 days</span>`;

  if (!visible.length) {
    els.list.innerHTML = `<p class="empty">No opportunities match these filters.</p>`;
    return;
  }

  els.list.innerHTML = visible.map((item) => {
    const type = item.type || "opportunity";
    const meta = [
      formatDeadline(item),
      item.fee,
      item.location,
      item.source,
    ].filter(Boolean).join("  ·  ");
    return `
      <article class="card">
        <div class="card-top">
          <h2><a href="${item.url}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title || "Untitled")}</a></h2>
          <span class="badge ${escapeHtml(type)}">${escapeHtml(type)}</span>
          ${statusMarkup(item)}
        </div>
        <div class="card-meta">
          <p class="meta">${escapeHtml(meta)}</p>
          ${followUpLabel(statusRecord(opportunityKey(item)).followUp) ? `<p class="follow-up-date">${escapeHtml(followUpLabel(statusRecord(opportunityKey(item)).followUp))}</p>` : ""}
        </div>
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

function typeLabel(type) {
  return type[0].toUpperCase() + type.slice(1);
}

function selectedStatusFilters() {
  return STATUS_FILTERS.filter((status) => state.statusFilters.has(status.id));
}

function updateStatusSummary() {
  const selected = selectedStatusFilters();
  if (!selected.length) els.statusSummary.textContent = "No statuses";
  else if (selected.length === STATUS_FILTERS.length) els.statusSummary.textContent = "All statuses";
  else if (selected.length === 1) els.statusSummary.textContent = selected[0].label;
  else els.statusSummary.textContent = `${selected.length} statuses`;
}

function syncStatusChecks() {
  const all = els.statusFilterMenu.querySelector("#status-all");
  const boxes = [...els.statusFilterMenu.querySelectorAll("input[data-status]")];
  for (const box of boxes) box.checked = state.statusFilters.has(box.dataset.status);
  if (!all) return;
  const selected = selectedStatusFilters().length;
  all.checked = selected === STATUS_FILTERS.length && selected > 0;
  all.indeterminate = selected > 0 && selected < STATUS_FILTERS.length;
  updateStatusSummary();
}

function fillStatusFilter() {
  els.statusFilterMenu.innerHTML = [
    `<label class="type-option"><input id="status-all" type="checkbox"> All statuses</label>`,
    ...STATUS_FILTERS.map((status) => `<label class="type-option"><input type="checkbox" data-status="${escapeHtml(status.id)}"> ${escapeHtml(status.label)}</label>`),
  ].join("");
  syncStatusChecks();
}

function statusFilterMenuOpen() {
  return !els.statusFilterMenu.hidden;
}

function openStatusFilterMenu() {
  closeTypeMenu();
  closeStatusMenus();
  els.statusFilterMenu.hidden = false;
  els.statusFilter.setAttribute("aria-expanded", "true");
}

function closeStatusFilterMenu({ restoreFocus = false } = {}) {
  if (els.statusFilterMenu.hidden) return;
  els.statusFilterMenu.hidden = true;
  els.statusFilter.setAttribute("aria-expanded", "false");
  if (restoreFocus) els.statusFilter.focus();
}

function selectedTypes() {
  return state.availableTypes.filter((type) => state.types.has(type));
}

function updateTypeSummary() {
  const selected = selectedTypes();
  if (!selected.length) els.typeSummary.textContent = "No types";
  else if (selected.length === state.availableTypes.length) els.typeSummary.textContent = "All types";
  else if (selected.length === 1) els.typeSummary.textContent = typeLabel(selected[0]);
  else els.typeSummary.textContent = `${selected.length} types`;
}

function syncTypeChecks() {
  const all = els.typeMenu.querySelector("#type-all");
  const boxes = [...els.typeMenu.querySelectorAll("input[data-type]")];
  for (const box of boxes) box.checked = state.types.has(box.dataset.type);
  if (!all) return;
  const selected = selectedTypes().length;
  all.checked = selected === state.availableTypes.length && selected > 0;
  all.indeterminate = selected > 0 && selected < state.availableTypes.length;
  updateTypeSummary();
}

function fillTypes(items) {
  const types = [...new Set(items.map((item) => item.type).filter(Boolean))].sort();
  if (!state.typesReady) {
    state.types = new Set(types);
    state.typesReady = true;
  } else {
    const previous = new Set(state.availableTypes);
    const next = new Set([...state.types].filter((type) => types.includes(type)));
    for (const type of types) {
      if (!previous.has(type)) next.add(type);
    }
    state.types = next;
  }
  state.availableTypes = types;
  els.typeMenu.innerHTML = [
    `<label class="type-option"><input id="type-all" type="checkbox"> All types</label>`,
    ...types.map((type) => `<label class="type-option"><input type="checkbox" data-type="${escapeHtml(type)}"> ${escapeHtml(typeLabel(type))}</label>`),
  ].join("");
  syncTypeChecks();
}

function typeMenuOpen() {
  return !els.typeMenu.hidden;
}

function openTypeMenu() {
  closeStatusFilterMenu();
  closeStatusMenus();
  els.typeMenu.hidden = false;
  els.type.setAttribute("aria-expanded", "true");
}

function closeTypeMenu({ restoreFocus = false } = {}) {
  if (els.typeMenu.hidden) return;
  els.typeMenu.hidden = true;
  els.type.setAttribute("aria-expanded", "false");
  if (restoreFocus) els.type.focus();
}

function applyScan(data) {
  state.items = data.items || [];
  els.updated.textContent = data.generated_at
    ? formatScanTime(data.generated_at)
    : "last: scan time unavailable";
  renderSources(data.sources);
  renderKeywords(data.keywords);
  fillTypes(state.items.filter((item) => !itemExcluded(item)));
  render();
}

function sourceRecord(item) {
  if (typeof item === "string") {
    return { name: item, url: SOURCE_URLS[item] || "" };
  }
  return {
    name: item.name || item.source || "",
    url: item.url || SOURCE_URLS[item.name] || "",
  };
}

function renderSources(sources) {
  const records = (sources && sources.length ? sources : FALLBACK_SOURCES).map(sourceRecord);
  state.sources = records;
  els.sourcesList.innerHTML = records.map((source) => {
    const label = escapeHtml(source.name);
    const name = source.url
      ? `<a class="source-name" href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">${label}</a>`
      : `<span class="source-name">${label}</span>`;
    return `<li><div class="source-row">${name}<button class="button-secondary source-remove" type="button" data-source="${label}" aria-label="Remove ${label}"><span class="source-remove-fill" aria-hidden="true"></span><span class="source-remove-label">Remove</span></button></div></li>`;
  }).join("");
  updateModalFade();
}

const FALLBACK_KEYWORDS = {
  queries: [
    "photography call for entry ecology OR soil OR fungi OR forest 2027",
    "environmental photography grant OR fellowship open call 2027",
    "science art residency soil OR ecology OR fungi photographer",
    "Pacific Northwest photography grant OR call for entry 2027",
    "international artist residency ecology photography open call",
  ],
  terms: [
    "photography", "ecology", "environment", "grant", "soil", "soils", "fungi",
    "fungal", "mycelium", "mycelia", "forest floor", "understory", "mycorrhiza",
    "humus", "loam", "subterranean", "rhizosphere", "ecological", "ecosystem",
    "environmental", "habitat", "conservation", "climate", "watershed", "botanical",
    "botany", "forest", "biodiversity", "regenerative", "agriculture",
    "more-than-human", "landscape", "nature photography", "environmental photography",
    "photographer", "photographers", "photographic", "photo exhibit",
    "photo exhibition", "lens-based",
  ],
  exclusions: [],
};

function keywordState(keywords) {
  const source = keywords && (keywords.queries || keywords.terms || keywords.exclusions) ? keywords : FALLBACK_KEYWORDS;
  return {
    queries: source.queries || FALLBACK_KEYWORDS.queries,
    terms: source.terms || FALLBACK_KEYWORDS.terms,
    exclusions: source.exclusions || FALLBACK_KEYWORDS.exclusions,
  };
}

function renderKeywordList(list, kind, values) {
  list.innerHTML = values.map((value) => {
    const label = escapeHtml(value);
    return `<li><div class="source-row"><span class="source-name">${label}</span><button class="button-secondary source-remove" type="button" data-kind="${kind}" data-value="${label}" aria-label="Remove ${label}"><span class="source-remove-fill" aria-hidden="true"></span><span class="source-remove-label">Remove</span></button></div></li>`;
  }).join("");
}

function renderKeywords(keywords) {
  const records = keywordState(keywords);
  state.keywords = records;
  renderKeywordList(els.keywordQueries, "queries", records.queries);
  renderKeywordList(els.keywordTerms, "terms", records.terms);
  renderKeywordList(els.keywordExclusions, "exclusions", records.exclusions);
  updateModalFade();
  if (state.items.length) {
    fillTypes(state.items.filter((item) => !itemExcluded(item)));
    render();
  }
}

function modalFocusable(dialog) {
  return [...dialog.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")]
    .filter((node) => !node.disabled && !node.closest("[hidden]"));
}

function updateModalFade() {
  const body = els.sourcesBody;
  if (!body || els.sourcesDialog.hidden) {
    els.sourcesDialog.classList.remove("has-scroll-fade");
    return;
  }
  const canScroll = body.scrollHeight - body.clientHeight > 1;
  const atBottom = body.scrollTop + body.clientHeight >= body.scrollHeight - 1;
  els.sourcesDialog.classList.toggle("has-scroll-fade", canScroll && !atBottom);
}

function selectSourceTab(tab) {
  for (const item of els.sourceTabs) {
    const selected = item === tab;
    item.setAttribute("aria-selected", selected ? "true" : "false");
    item.tabIndex = selected ? 0 : -1;
    const panel = document.getElementById(item.getAttribute("aria-controls"));
    if (panel) panel.hidden = !selected;
  }
  els.sourcesDialog.setAttribute("aria-labelledby", tab.id);
  els.sourcesBody.scrollTop = 0;
  updateModalFade();
}

function openModal(modal) {
  closeTypeMenu();
  if (activeModal && activeModal !== modal) closeModal({ restoreFocus: false });
  activeModal = modal;
  els.modalScrim.hidden = false;
  modal.dialog.hidden = false;
  modal.openButton.setAttribute("aria-expanded", "true");
  document.body.classList.add("modal-open");
  document.querySelector(".page").setAttribute("inert", "");
  modal.closeButton.focus();
  updateModalFade();
  if (modal.onOpen) modal.onOpen();
}

function closeModal({ restoreFocus = true } = {}) {
  if (!activeModal) return;
  const modal = activeModal;
  activeModal = null;
  els.modalScrim.hidden = true;
  modal.dialog.hidden = true;
  if (modal.openButton && modal.openButton.hasAttribute("aria-expanded")) {
    modal.openButton.setAttribute("aria-expanded", "false");
  }
  document.body.classList.remove("modal-open");
  document.querySelector(".page").removeAttribute("inert");
  if (modal.onClose) modal.onClose();
  else if (restoreFocus && modal.openButton) modal.openButton.focus();
}

function openSources() {
  selectSourceTab(els.sourceTabs[0]);
  els.keywordAddStatus.textContent = "";
  openModal({
    openButton: els.sourcesOpen,
    closeButton: els.sourcesClose,
    dialog: els.sourcesDialog,
    onOpen: () => refreshCatalog().catch(() => {}),
  });
}

function dataUrl(path) {
  return `${state.dataBase}${path}`;
}

async function load({ refresh = false } = {}) {
  const suffix = refresh ? `?t=${Date.now()}` : "";
  const response = await fetch(dataUrl(`opportunities.json${suffix}`));
  if (!response.ok) throw new Error("Could not load opportunities.json");
  applyScan(await response.json());
  await refreshCatalog().catch(() => {});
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

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function catalogColumn(rows, name) {
  const header = rows[0] || [];
  const index = header.indexOf(name);
  if (index < 0) return [];
  return rows.slice(1).map((row) => (row[index] || "").trim()).filter(Boolean);
}

function sourceFromCatalogValue(value) {
  const normalized = value.replace(/\/$/, "");
  const known = FALLBACK_SOURCES.find((source) => (
    source.name === value || (source.url && source.url.replace(/\/$/, "") === normalized)
  ));
  if (known) return known;
  if (/^https?:\/\//i.test(value)) {
    try {
      return { name: new URL(value).hostname.replace(/^www\./, ""), url: value };
    } catch (error) {
      return { name: value, url: value };
    }
  }
  return { name: value, url: SOURCE_URLS[value] || "" };
}

async function refreshCatalog() {
  const suffix = `?t=${Date.now()}`;
  const urls = [];
  const local = await findLocalScanner();
  if (local != null) urls.push(`${local}/search.csv${suffix}`);
  urls.push(dataUrl(`search.csv${suffix}`));
  for (const url of urls) {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) continue;
      const text = await response.text();
      if (!text.startsWith("media,")) continue;
      const rows = parseCsv(text);
      if (removePress && !removePress.committed) return true;
      renderSources(catalogColumn(rows, "sources").map(sourceFromCatalogValue));
      renderKeywords({
        queries: catalogColumn(rows, "queries"),
        terms: catalogColumn(rows, "keywords"),
        exclusions: catalogColumn(rows, "exclusion"),
      });
      return true;
    } catch (error) {
      continue;
    }
  }
  return false;
}

async function refreshSources() {
  if (await refreshCatalog()) return;
  const base = await findLocalScanner();
  if (base == null) return;
  const response = await fetch(`${base}/sources`, { cache: "no-store" });
  const payload = await response.json().catch(() => ({}));
  if (response.ok && payload.sources) renderSources(payload.sources);
}

async function refreshKeywords() {
  if (await refreshCatalog()) return;
  const base = await findLocalScanner();
  if (base == null) return;
  const response = await fetch(`${base}/keywords`, { cache: "no-store" });
  const payload = await response.json().catch(() => ({}));
  if (response.ok && payload.keywords) renderKeywords(payload.keywords);
}

async function addKeyword(kind, value) {
  const base = await findLocalScanner();
  if (base == null) {
    throw new Error("Start the local scan server, then add the keyword again.");
  }
  const response = await fetch(`${base}/keywords`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, value }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.ok) {
    throw new Error(payload.error || "The keyword could not be added.");
  }
  renderKeywords(payload.keywords);
  return payload;
}

async function removeKeyword(kind, value) {
  const base = await findLocalScanner();
  if (base == null) {
    throw new Error("Start the local scan server, then remove the keyword again.");
  }
  const response = await fetch(`${base}/keywords/remove`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, value }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.ok) {
    throw new Error(payload.error || "The keyword could not be removed.");
  }
  renderKeywords(payload.keywords);
  return payload;
}

async function removeSource(name) {
  const base = await findLocalScanner();
  if (base == null) {
    throw new Error("Start the local scan server, then remove the source again.");
  }
  const response = await fetch(`${base}/sources/remove`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source: name }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.ok) {
    throw new Error(payload.error || "The source could not be removed.");
  }
  renderSources(payload.sources);
  return payload;
}

async function addSource(url) {
  const base = await findLocalScanner();
  if (base == null) {
    throw new Error("Start the local scan server, then add the source again.");
  }
  const response = await fetch(`${base}/sources`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.ok) {
    throw new Error(payload.error || "The source could not be added.");
  }
  renderSources(payload.sources);
  return payload;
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

for (const key of ["query", "deadline", "sort"]) {
  els[key].addEventListener("input", () => {
    state[key] = els[key].value.trim().toLowerCase();
    if (key !== "query") state[key] = els[key].value;
    closeStatusMenus();
    render();
  });
}

els.statusFilter.addEventListener("click", (event) => {
  event.stopPropagation();
  if (statusFilterMenuOpen()) closeStatusFilterMenu();
  else openStatusFilterMenu();
});

els.statusFilterMenu.addEventListener("click", (event) => {
  event.stopPropagation();
});

els.statusFilterMenu.addEventListener("change", (event) => {
  const input = event.target;
  if (input.id === "status-all") {
    state.statusFilters = input.checked ? new Set(STATUS_FILTERS.map((status) => status.id)) : new Set();
  } else if (input.dataset.status) {
    if (input.checked) state.statusFilters.add(input.dataset.status);
    else state.statusFilters.delete(input.dataset.status);
  }
  syncStatusChecks();
  closeStatusMenus();
  render();
});

els.type.addEventListener("click", (event) => {
  event.stopPropagation();
  if (typeMenuOpen()) closeTypeMenu();
  else openTypeMenu();
});

els.typeMenu.addEventListener("click", (event) => {
  event.stopPropagation();
});

els.typeMenu.addEventListener("change", (event) => {
  const input = event.target;
  if (input.id === "type-all") {
    state.types = input.checked ? new Set(state.availableTypes) : new Set();
  } else if (input.dataset.type) {
    if (input.checked) state.types.add(input.dataset.type);
    else state.types.delete(input.dataset.type);
  }
  syncTypeChecks();
  closeStatusMenus();
  render();
});

els.list.addEventListener("click", (event) => {
  const toggle = event.target.closest(".status-toggle");
  if (toggle) {
    event.stopPropagation();
    if (toggle.getAttribute("aria-expanded") === "true") closeStatusMenus({ restoreFocus: true });
    else openStatusMenu(toggle);
    return;
  }
  const option = event.target.closest(".status-option");
  if (!option) return;
  event.stopPropagation();
  const wrap = option.closest(".status");
  setOpportunityStatus(wrap && wrap.dataset.id, option.dataset.status);
});

els.list.addEventListener("keydown", (event) => {
  const toggle = event.target.closest(".status-toggle");
  if (toggle && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
    event.preventDefault();
    openStatusMenu(toggle);
    return;
  }
  const option = event.target.closest(".status-option");
  if (!option) return;
  const menu = option.closest(".status-menu");
  const options = [...menu.querySelectorAll(".status-option")];
  const index = options.indexOf(option);
  if (event.key === "ArrowDown") {
    event.preventDefault();
    options[(index + 1) % options.length].focus();
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    options[(index - 1 + options.length) % options.length].focus();
  } else if (event.key === "Home") {
    event.preventDefault();
    options[0].focus();
  } else if (event.key === "End") {
    event.preventDefault();
    options[options.length - 1].focus();
  } else if (event.key === "Escape") {
    event.preventDefault();
    closeStatusMenus({ restoreFocus: true });
  } else if (event.key === "Tab") {
    closeStatusMenus();
  }
});

document.addEventListener("click", () => {
  closeTypeMenu();
  closeStatusFilterMenu();
  closeStatusMenus();
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (statusMenuOpen()) {
    event.preventDefault();
    closeStatusMenus({ restoreFocus: true });
    return;
  }
  if (statusFilterMenuOpen()) {
    event.preventDefault();
    closeStatusFilterMenu({ restoreFocus: true });
    return;
  }
  if (!typeMenuOpen()) return;
  event.preventDefault();
  closeTypeMenu({ restoreFocus: true });
});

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

els.sourcesBody.addEventListener("scroll", updateModalFade);
window.addEventListener("resize", updateModalFade);
els.sourcesOpen.addEventListener("click", openSources);
els.sourcesClose.addEventListener("click", closeModal);
els.followUpClose.addEventListener("click", closeModal);
els.modalScrim.addEventListener("click", closeModal);
els.followUpNone.addEventListener("click", skipFollowUpDate);
els.followUpApply.addEventListener("click", applyFollowUpDate);
els.followUpNativeDate.addEventListener("click", () => {
  const parsed = parseFollowUpDate(els.followUpDate.value);
  if (parsed) els.followUpNativeDate.value = parsed.value;
});
els.followUpNativeDate.addEventListener("change", () => {
  els.followUpDate.value = formatNativeDate(els.followUpNativeDate.value);
  hideFollowUpError();
});
els.followUpDate.addEventListener("input", hideFollowUpError);
els.followUpAmount.addEventListener("input", hideFollowUpError);

for (const tab of els.sourceTabs) {
  tab.addEventListener("click", () => selectSourceTab(tab));
}

els.sourcesDialog.querySelector(".tab-list").addEventListener("keydown", (event) => {
  if (event.key !== "ArrowRight" && event.key !== "ArrowLeft" && event.key !== "Home" && event.key !== "End") return;
  const current = els.sourceTabs.indexOf(document.activeElement);
  if (current < 0) return;
  event.preventDefault();
  const last = els.sourceTabs.length - 1;
  const next = event.key === "Home" ? 0
    : event.key === "End" ? last
    : event.key === "ArrowRight" ? (current + 1) % els.sourceTabs.length
    : (current - 1 + els.sourceTabs.length) % els.sourceTabs.length;
  selectSourceTab(els.sourceTabs[next]);
  els.sourceTabs[next].focus();
});

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function waitForFill(button, isCancelled) {
  const fill = button.querySelector(".source-remove-fill");
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      fill.removeEventListener("transitionend", onEnd);
      clearInterval(cancelWatch);
      resolve();
    };
    const onEnd = (event) => {
      if (event.propertyName === "left") done();
    };
    const cancelWatch = setInterval(() => {
      if (isCancelled()) done();
    }, 40);
    fill.addEventListener("transitionend", onEnd);
    setTimeout(done, 1300);
  });
}

function resetRemoveButton(button) {
  button.classList.remove("is-removing", "is-filling", "is-removed");
  button.removeAttribute("aria-busy");
  const label = button.querySelector(".source-remove-label");
  if (label) label.textContent = "Remove";
}

async function playRemoveAnimation(button, isCancelled) {
  const label = button.querySelector(".source-remove-label");
  button.classList.add("is-removing");
  button.setAttribute("aria-busy", "true");
  if (prefersReducedMotion()) {
    await wait(1360);
    if (isCancelled()) return false;
    button.classList.add("is-removed");
    if (label) label.textContent = "Removed";
    return true;
  }
  await new Promise((resolve) => requestAnimationFrame(resolve));
  if (isCancelled()) return false;
  button.classList.add("is-filling");
  await waitForFill(button, isCancelled);
  if (isCancelled()) return false;
  await wait(150);
  if (isCancelled()) return false;
  button.classList.add("is-removed");
  if (label) label.textContent = "Removed";
  await wait(10);
  return !isCancelled();
}

let removePress = null;

function cancelRemovePress() {
  if (!removePress || removePress.committed) return;
  removePress.cancelled = true;
  resetRemoveButton(removePress.button);
  removePress = null;
}

async function startRemovePress(button) {
  if (!button || removePress || button.classList.contains("is-removing") || button.classList.contains("is-removed")) return;
  const press = {
    button,
    source: button.dataset.source,
    cancelled: false,
    committed: false,
  };
  removePress = press;
  try {
    const finished = await playRemoveAnimation(button, () => press.cancelled);
    if (!finished || press.cancelled) return;
    press.committed = true;
    els.keywordAddStatus.textContent = button.dataset.kind ? "Removing keyword…" : "Removing source…";
    const payload = button.dataset.kind
      ? await removeKeyword(button.dataset.kind, button.dataset.value)
      : await removeSource(press.source);
    els.keywordAddStatus.textContent = payload.published
      ? (button.dataset.kind ? "Keyword removed and published." : "Source removed and published.")
      : ((button.dataset.kind ? "Keyword removed locally. " : "Source removed locally. ") + (payload.publish_error || "Publish failed."));
  } catch (error) {
    resetRemoveButton(button);
    els.keywordAddStatus.textContent = error.message;
  } finally {
    if (removePress === press) removePress = null;
    updateModalFade();
  }
}

function bindRemoveList(list) {
  list.addEventListener("pointerdown", (event) => {
    const button = event.target.closest(".source-remove");
    if (!button || event.button !== 0) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    startRemovePress(button);
  });

  list.addEventListener("pointerleave", (event) => {
    const button = event.target.closest(".source-remove");
    if (!button || !removePress || removePress.button !== button) return;
    if (button.contains(event.relatedTarget)) return;
    cancelRemovePress();
  }, true);

  list.addEventListener("click", (event) => {
    if (event.target.closest(".source-remove")) event.preventDefault();
  });

  list.addEventListener("keydown", (event) => {
    const button = event.target.closest(".source-remove");
    if (!button || (event.key !== " " && event.key !== "Enter") || event.repeat) return;
    event.preventDefault();
    startRemovePress(button);
  });

  list.addEventListener("keyup", (event) => {
    const button = event.target.closest(".source-remove");
    if (!button || (event.key !== " " && event.key !== "Enter")) return;
    event.preventDefault();
    cancelRemovePress();
  });
}

bindRemoveList(els.sourcesList);
bindRemoveList(els.keywordQueries);
bindRemoveList(els.keywordTerms);
bindRemoveList(els.keywordExclusions);

window.addEventListener("pointerup", cancelRemovePress);
window.addEventListener("pointercancel", cancelRemovePress);

els.sourceAdd.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (els.sourceAddButton.disabled) return;
  els.sourceAddButton.disabled = true;
  els.keywordAddStatus.textContent = "Adding source…";
  try {
    const payload = await addSource(els.sourceUrl.value);
    els.sourceUrl.value = "";
    els.keywordAddStatus.textContent = payload.published
      ? "Source added and published. Scan Now to fetch it."
      : ("Source added locally. " + (payload.publish_error || "Publish failed."));
  } catch (error) {
    els.keywordAddStatus.textContent = error.message;
  } finally {
    els.sourceAddButton.disabled = false;
    updateModalFade();
  }
});

async function submitKeywordAdd(kind, input, button) {
  if (button.disabled) return;
  button.disabled = true;
  els.keywordAddStatus.textContent = "Adding keyword…";
  try {
    const payload = await addKeyword(kind, input.value);
    input.value = "";
    const added = kind === "exclusions"
      ? "Exclusion added. Matching opportunities are hidden."
      : "Keyword added and published. Scan Now to use it.";
    els.keywordAddStatus.textContent = payload.published
      ? added
      : ((kind === "exclusions" ? "Exclusion added locally. " : "Keyword added locally. ") + (payload.publish_error || "Publish failed."));
  } catch (error) {
    els.keywordAddStatus.textContent = error.message;
  } finally {
    button.disabled = false;
    updateModalFade();
  }
}

els.keywordQueryAdd.addEventListener("submit", (event) => {
  event.preventDefault();
  submitKeywordAdd("queries", els.keywordQueryValue, els.keywordQueryAddButton);
});

els.keywordTermAdd.addEventListener("submit", (event) => {
  event.preventDefault();
  submitKeywordAdd("terms", els.keywordTermValue, els.keywordTermAddButton);
});

els.keywordExclusionAdd.addEventListener("submit", (event) => {
  event.preventDefault();
  submitKeywordAdd("exclusions", els.keywordExclusionValue, els.keywordExclusionAddButton);
});

document.addEventListener("keydown", (event) => {
  if (!activeModal) return;
  if (event.key === "Escape" && (typeMenuOpen() || statusFilterMenuOpen() || statusMenuOpen())) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeModal();
    return;
  }
  if (event.key !== "Tab") return;
  const nodes = modalFocusable(activeModal.dialog);
  if (!nodes.length) return;
  const first = nodes[0];
  const last = nodes[nodes.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

fillStatusFilter();
renderSources();
renderKeywords();

load().then(() => refreshCatalog()).catch((error) => {
  els.updated.textContent = error.message;
  els.list.innerHTML = `<p class="empty">The dashboard could not load the latest scan.</p>`;
});
