import { config } from "./config.js";
import { loadStandings, phaseAt, pickSource } from "./data.js";
import { filterByHandle, PAGE_SIZE, paginateBoard, rankBoard } from "./rank.js";
import { formatUpdated } from "./time.js";
import { sprintTotals } from "./totals.js";

const $ = (id) => document.getElementById(id);
const status = $("status");
const countdown = $("countdown");
const clock = $("clock");
const totals = $("totals");
const tabs = $("tabs");
const searchWrap = $("searchWrap");
const searchInput = $("search");
const tableWrap = $("tableWrap");
const rowsEl = $("rows");
const message = $("message");
const pager = $("pager");

const source = pickSource(location.hostname, location.search);
let snapshot = null;
let error = "";
let board = "all";
let page = Math.max(1, Math.floor(Number(new URLSearchParams(location.search).get("page"))) || 1);

if (source.mock) {
  $("previewBanner").hidden = false;
}
document.querySelectorAll("[data-home]").forEach((a) => (a.href = config.homeUrl));

function phase() {
  return source.mock ? source.phase : phaseAt(Date.now());
}

function escape(value) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&" + "#39;" };
  return String(value).replace(/[&<>"']/g, (c) => map[c]);
}

function drawClock() {
  const left = Math.max(0, Math.floor((new Date(config.start).getTime() - Date.now()) / 1000));
  const parts = [
    [Math.floor(left / 86400), "days"],
    [Math.floor(left / 3600) % 24, "hours"],
    [Math.floor(left / 60) % 60, "minutes"],
    [left % 60, "seconds"],
  ];
  clock.innerHTML = parts
    .map(([n, unit]) => `<div><b>${String(n).padStart(2, "0")}</b><span>${unit}</span></div>`)
    .join("");
}

function showMessage(text) {
  tableWrap.hidden = true;
  message.hidden = false;
  message.textContent = text;
}

function row(c) {
  const handle = escape(c.handle);
  const profile = `https://github.com/${encodeURIComponent(c.handle)}`;
  // mock handles aren't real accounts, so no avatars or profile links for them
  const who = source.mock
    ? `<span class="avatar"></span><span>${handle}</span>`
    : `<img src="${profile}.png?size=64" alt="" loading="lazy"><a href="${profile}">${handle}</a>`;
  return `<tr class="${c.rank === 1 ? "top" : ""}">
    <td class="num rank">${c.rank ?? "–"}</td>
    <td><div class="who">${who}</div></td>
    <td class="num year">${c.year === 1 ? "1st" : "2nd"}</td>
    <td class="num">${c.solved.easy}</td>
    <td class="num">${c.solved.medium}</td>
    <td class="num">${c.solved.hard}</td>
    <td class="num points">${c.points}</td>
  </tr>`;
}

function syncPageUrl(nextPage) {
  const url = new URL(location.href);
  if (nextPage <= 1) {
    url.searchParams.delete("page");
  } else {
    url.searchParams.set("page", String(nextPage));
  }
  history.replaceState(null, "", url);
}

function pageButtons(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = new Set([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.push("…");
    out.push(sorted[i]);
  }
  return out;
}

function renderPager(current, totalPages) {
  if (totalPages <= 1) {
    pager.hidden = true;
    pager.innerHTML = "";
    return;
  }
  pager.hidden = false;
  const nums = pageButtons(current, totalPages)
    .map((p) =>
      p === "…"
        ? `<span class="gap" aria-hidden="true">…</span>`
        : `<button type="button" data-page="${p}"${p === current ? ' aria-current="page"' : ""}>${p}</button>`,
    )
    .join("");
  pager.innerHTML = `
    <button type="button" data-page="${current - 1}"${current === 1 ? " disabled" : ""}>Previous</button>
    ${nums}
    <button type="button" data-page="${current + 1}"${current === totalPages ? " disabled" : ""}>Next</button>
  `;
}

function renderStatus(p) {
  let text = p === "over" ? "Final standings." : "Live.";
  const updated = snapshot?.generatedAt ? formatUpdated(snapshot.generatedAt) : "";
  if (updated) text += ` ${updated}.`;
  if (error) text += " Showing the last copy we loaded.";
  status.textContent = text;
}

function render() {
  const p = phase();
  countdown.hidden = p !== "before";
  totals.hidden = p === "before" || !snapshot;
  tabs.hidden = p === "before";
  searchWrap.hidden = p === "before";

  if (p === "before") {
    status.textContent = "Goes live when the sprint starts on 15 December.";
    tableWrap.hidden = true;
    pager.hidden = true;
    message.hidden = true;
    return;
  }
  if (!snapshot) {
    pager.hidden = true;
    searchWrap.hidden = true;
    status.textContent = error || "Loading the latest standings…";
    showMessage(error ? "Couldn't load the standings." : "Loading…");
    return;
  }

  renderStatus(p);

  const stats = sprintTotals(snapshot);
  totals.querySelectorAll("[data-total]").forEach((el) => {
    el.textContent = stats[el.dataset.total].toLocaleString("en-IN");
  });

  const ranked = rankBoard(snapshot.contributors, board);
  if (!ranked.length) {
    pager.hidden = true;
    searchWrap.hidden = true;
    showMessage("No one on this board yet.");
    return;
  }

  const query = searchInput.value.trim();
  const filtered = filterByHandle(ranked, query);
  if (!filtered.length) {
    pager.hidden = true;
    showMessage(`No contributors matching "${query}".`);
    return;
  }

  const sliced = paginateBoard(filtered, page, PAGE_SIZE);
  if (sliced.page !== page) {
    page = sliced.page;
    syncPageUrl(page);
  }

  message.hidden = true;
  tableWrap.hidden = false;
  rowsEl.innerHTML = sliced.items.map(row).join("");
  rowsEl.querySelectorAll("img").forEach((img) => {
    img.addEventListener("error", () => (img.style.visibility = "hidden"));
  });
  renderPager(sliced.page, sliced.totalPages);
}

async function refresh() {
  if (phase() === "before") return render();
  try {
    snapshot = await loadStandings(source, phase());
    error = "";
  } catch (e) {
    error =
      e instanceof TypeError ? "Couldn't reach the leaderboard. Check your connection." : e.message;
  }
  render();
}

tabs.querySelectorAll("button").forEach((button) => {
  button.addEventListener("click", () => {
    board = button.dataset.board;
    page = 1;
    syncPageUrl(1);
    tabs
      .querySelectorAll("button")
      .forEach((b) => b.setAttribute("aria-selected", String(b === button)));
    render();
  });
});

pager.addEventListener("click", (e) => {
  const button = e.target.closest("button[data-page]");
  if (!button || button.disabled) return;
  page = Number(button.dataset.page);
  syncPageUrl(page);
  render();
  tableWrap.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

const isMobile = window.matchMedia("(max-width: 600px)");
const syncSearchPlaceholder = () => {
  searchInput.placeholder = isMobile.matches ? "Search by handle" : "Search by handle (press /)";
};
syncSearchPlaceholder();
isMobile.addEventListener("change", syncSearchPlaceholder);

searchInput.addEventListener("input", () => {
  page = 1;
  syncPageUrl(1);
  render();
});

document.addEventListener("keydown", (e) => {
  const active = document.activeElement;
  const isTyping =
    active &&
    (active.tagName === "INPUT" ||
      active.tagName === "TEXTAREA" ||
      active.tagName === "SELECT" ||
      active.isContentEditable);

  if (e.key === "/" && !isTyping && !searchWrap.hidden) {
    e.preventDefault();
    searchInput.focus();
  } else if (e.key === "Escape" && (active === searchInput || searchInput.value)) {
    searchInput.value = "";
    page = 1;
    syncPageUrl(1);
    render();
  }
});

let lastPhase = phase();
setInterval(() => {
  if (phase() === "before") drawClock();
  if (phase() !== lastPhase) {
    lastPhase = phase();
    refresh();
  }
}, 1000);
setInterval(() => {
  if (phase() === "live" && !source.mock) refresh();
}, config.refreshMs);

drawClock();
refresh();
