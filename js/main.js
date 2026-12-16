import { config } from "./config.js";
import { isStale, loadStandings, phaseAt, pickSource } from "./data.js";
import { filterByHandle, PAGE_SIZE, paginateBoard, rankBoard, splitPodium } from "./rank.js";
import { formatUpdated } from "./time.js";
import { sprintTotals } from "./totals.js";

const $ = (id) => document.getElementById(id);
const status = $("status");
const statusAnnouncement = $("statusAnnouncement");
const staleWarning = $("staleWarning");
const countdown = $("countdown");
const clock = $("clock");
const totals = $("totals");
const tabs = $("tabs");
const podium = $("podium");
const searchWrap = $("searchWrap");
const searchInput = $("search");
const tableWrap = $("tableWrap");
const rowsEl = $("rows");
const message = $("message");
const retryButton = $("retryButton");
const note = $("note");
const pager = $("pager");
const countdownText = $("countdownText");

const source = pickSource(location.hostname, location.search);
let snapshot = null;
let error = "";
let isLoading = false;
let board = "all";
let page = Math.max(1, Math.floor(Number(new URLSearchParams(location.search).get("page"))) || 1);
let lastStatusAnnouncement = "";
let hasRenderedStatus = false;

if (source.mock) {
  $("previewBanner").hidden = false;
}
document.querySelectorAll("[data-home]").forEach((a) => (a.href = config.homeUrl));
const rulesUrl = `${config.homeUrl.replace(/\/?$/, "/")}#rules`;
document.querySelectorAll("[data-rules]").forEach((a) => (a.href = rulesUrl));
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

function updateCountdownLabel() {
  const left = Math.max(0, Math.floor((new Date(config.start).getTime() - Date.now()) / 1000));

  const days = Math.floor(left / 86400);
  const hours = Math.floor((left % 86400) / 3600);
  const minutes = Math.floor((left % 3600) / 60);

  const formatUnit = (value, unit) => `${value} ${unit}${value === 1 ? "" : "s"}`;

  const parts = [];

  if (days > 0) parts.push(formatUnit(days, "day"));
  if (days > 0 || hours > 0) parts.push(formatUnit(hours, "hour"));
  if (days > 0 || hours > 0 || minutes > 0) {
    parts.push(formatUnit(minutes, "minute"));
  }

  countdownText.textContent = parts.length
    ? `Starts in ${parts.join(", ")}`
    : "Starts in less than a minute";
}

function showMessage(text) {
  tableWrap.hidden = true;
  message.hidden = false;
  message.textContent = text;
}

// the data has no names, so the first letter of the handle stands in
function initial(handle) {
  return handle.charAt(0).toUpperCase();
}

function contributor(c) {
  const handle = escape(c.handle);
  const profile = `https://github.com/${encodeURIComponent(c.handle)}`;
  // mock handles aren't real accounts, so no avatars or profile links for them
  return source.mock
    ? `<span class="avatar" aria-hidden="true">${escape(initial(c.handle))}</span><span>${handle}</span>`
    : `<img src="${profile}.png?size=64" alt="" loading="lazy"><a href="${profile}">${handle}</a>`;
}

function place(c) {
  return `<li>
    <div class="who">${contributor(c)}</div>
    <span>${c.points} pts</span>
    <strong>${c.rank}</strong>
  </li>`;
}

function row(c) {
  return `<tr class="${c.rank === 1 ? "top" : ""}">
    <td class="num rank">${c.rank ?? "–"}</td>
    <td><div class="who">${contributor(c)}</div></td>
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
  const active = document.activeElement;
  const focusedNav = active && pager.contains(active) ? active.dataset.nav : null;
  const focusedPage = active && pager.contains(active) ? active.dataset.page : null;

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
    <button type="button" data-nav="prev" data-page="${current - 1}" aria-label="Previous page"${current === 1 ? " disabled" : ""}>←</button>
    ${nums}
    <button type="button" data-nav="next" data-page="${current + 1}" aria-label="Next page"${current === totalPages ? " disabled" : ""}>→</button>
  `;

  if (focusedNav) {
    const target = pager.querySelector(`button[data-nav="${focusedNav}"]:not(:disabled)`);
    const fallback = pager.querySelector('button[aria-current="page"]');
    (target || fallback)?.focus({ preventScroll: true });
  } else if (focusedPage) {
    const target = pager.querySelector(
      `button[data-page="${focusedPage}"]:not([data-nav]):not(:disabled)`,
    );
    const fallback = pager.querySelector('button[aria-current="page"]');
    (target || fallback)?.focus({ preventScroll: true });
  }
}

function announceStatus(text) {
  if (!text || text === lastStatusAnnouncement) return;

  statusAnnouncement.textContent = text;
  lastStatusAnnouncement = text;
}

function renderStatus(p) {
  const label = p === "over" ? "Final standings." : "Live.";
  const updated = snapshot?.generatedAt ? formatUpdated(snapshot.generatedAt) : "";

  let visibleText = label;

  if (updated) visibleText += ` ${updated}.`;

  if (error) {
    visibleText += " Showing the last copy we loaded.";
  }

  status.textContent = visibleText;

  const announcement = error ? `${label} ${error} Showing the last copy we loaded.` : label;

  if (!hasRenderedStatus) {
    hasRenderedStatus = true;

    if (!lastStatusAnnouncement) {
      lastStatusAnnouncement = announcement;
      return;
    }
  }

  announceStatus(announcement);
}

function render() {
  const p = phase();
  countdown.hidden = p !== "before";
  totals.hidden = p === "before" || !snapshot;
  tabs.hidden = p === "before";
  searchWrap.hidden = p === "before";

  if (p === "before") {
    hasRenderedStatus = true;
    updateCountdownLabel();
    status.textContent = "Goes live when the sprint starts on 15 December.";
    staleWarning.hidden = true;
    tableWrap.hidden = true;
    pager.hidden = true;
    message.hidden = true;
    retryButton.hidden = true;
    return;
  }

  if (!snapshot) {
    pager.hidden = true;
    searchWrap.hidden = true;
    status.textContent = error || "Loading the latest standings…";

    if (error) announceStatus(error);

    staleWarning.hidden = true;
    showMessage(error ? "Couldn't load the standings." : "Loading…");

    retryButton.hidden = !error;
    retryButton.disabled = isLoading;
    retryButton.textContent = isLoading ? "Trying again…" : "Try again";

    return;
  }

  renderStatus(p);
  staleWarning.hidden = !isStale(snapshot.generatedAt, p);

  retryButton.hidden = !error;
  retryButton.disabled = isLoading;
  retryButton.textContent = isLoading ? "Trying again…" : "Try again";

  if (error) {
    message.textContent = "Couldn't refresh the standings. Showing the last loaded copy.";
    message.hidden = false;
  }

  if (snapshot.tiers?.easy && snapshot.tiers?.medium && snapshot.tiers?.hard) {
    const { easy, medium, hard } = snapshot.tiers;
    note.innerHTML = `Easy ${escape(easy.points)}, medium ${escape(medium.points)}, hard ${escape(hard.points)} points · ties go to whoever got there first · <a href="${escape(rulesUrl)}">Full rules</a>`;
  }

  const stats = sprintTotals(snapshot);

  totals.querySelectorAll("[data-total]").forEach((el) => {
    el.textContent = stats[el.dataset.total].toLocaleString("en-IN");
  });

  const ranked = rankBoard(snapshot.contributors, board);
  const { places, rows } = splitPodium(ranked, p);
  podium.hidden = !places.length;
  renderContributors(podium, places.map(place).join(""));

  if (!ranked.length) {
    pager.hidden = true;
    searchWrap.hidden = true;
    showMessage("No one on this board yet.");
    return;
  }

  const query = searchInput.value.trim();
  searchWrap.hidden = !rows.length;
  const filtered = filterByHandle(rows, query);

  if (rows.length && !filtered.length) {
    pager.hidden = true;
    showMessage(
      filterByHandle(places, query).length
        ? "Matches are shown on the podium."
        : `No contributors matching "${query}".`,
    );
    return;
  }

  const sliced = paginateBoard(filtered, page, PAGE_SIZE);

  if (sliced.page !== page) {
    page = sliced.page;
    syncPageUrl(page);
  }

  if (!error) message.hidden = true;

  tableWrap.hidden = !rows.length;
  renderContributors(rowsEl, sliced.items.map(row).join(""));
  renderPager(sliced.page, sliced.totalPages);
}

function renderContributors(container, html) {
  container.innerHTML = html;
  container.querySelectorAll("img").forEach((img) => {
    img.addEventListener(
      "error",
      () => {
        const fallback = document.createElement("span");
        fallback.className = "avatar";
        fallback.setAttribute("aria-hidden", "true");
        fallback.textContent = initial(img.nextElementSibling.textContent);
        img.replaceWith(fallback);
      },
      { once: true },
    );
  });
}

async function refresh() {
  if (phase() === "before" || isLoading) return render();

  isLoading = true;
  render();

  const minimumLoadingTime = new Promise((resolve) => setTimeout(resolve, 600));

  try {
    const [data] = await Promise.all([loadStandings(source, phase()), minimumLoadingTime]);
    snapshot = data;
    error = "";
  } catch (e) {
    await minimumLoadingTime;
    error =
      e instanceof TypeError ? "Couldn't reach the leaderboard. Check your connection." : e.message;
  } finally {
    isLoading = false;
    render();
  }
}

retryButton.addEventListener("click", () => {
  refresh();
});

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
  const barHeight = document.querySelector(".bar")?.offsetHeight ?? 0;
  const top = tableWrap.getBoundingClientRect().top + window.scrollY - barHeight - 12;
  window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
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
  if (snapshot) staleWarning.hidden = !isStale(snapshot.generatedAt, phase());
  if (snapshot && phase() !== "before") renderStatus(phase());
  if (phase() === "before") {
    updateCountdownLabel();
  }
}, 60_000);

setInterval(() => {
  if (phase() === "live" && !source.mock) refresh();
}, config.refreshMs);

drawClock();

if (phase() === "before") {
  updateCountdownLabel();
}

refresh();
