import { config } from "./config.js";
import { loadStandings, phaseAt, pickSource } from "./data.js";
import { filterByHandle, rankBoard } from "./rank.js";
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

const source = pickSource(location.hostname, location.search);
let snapshot = null;
let error = "";
let board = "all";
let refreshing = false;
let refreshTimer = null;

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
    message.hidden = true;
    return;
  }
  if (!snapshot) {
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
    searchWrap.hidden = true;
    showMessage("No one on this board yet.");
    return;
  }

  const query = searchInput.value.trim();
  const rows = filterByHandle(ranked, query);
  if (!rows.length) {
    showMessage(`No contributors matching "${query}".`);
    return;
  }

  message.hidden = true;
  tableWrap.hidden = false;
  rowsEl.innerHTML = rows.map(row).join("");
  rowsEl.querySelectorAll("img").forEach((img) => {
    img.addEventListener("error", () => (img.style.visibility = "hidden"));
  });
}

async function refresh() {
  if (phase() === "before") return render();
  if (refreshing) return;
  refreshing = true;
  try {
    snapshot = await loadStandings(source, phase());
    error = "";
  } catch (e) {
    error =
      e instanceof TypeError ? "Couldn't reach the leaderboard. Check your connection." : e.message;
  } finally {
    refreshing = false;
  }
  render();
}

function shouldPoll() {
  return phase() === "live" && !source.mock;
}

function stopRefreshTimer() {
  if (refreshTimer !== null) {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }
}

function startRefreshTimer() {
  stopRefreshTimer();
  refreshTimer = setInterval(() => {
    if (shouldPoll()) refresh();
  }, config.refreshMs);
}

tabs.querySelectorAll("button").forEach((button) => {
  button.addEventListener("click", () => {
    board = button.dataset.board;
    tabs
      .querySelectorAll("button")
      .forEach((b) => b.setAttribute("aria-selected", String(b === button)));
    render();
  });
});

const isMobile = window.matchMedia("(max-width: 600px)");
const syncSearchPlaceholder = () => {
  searchInput.placeholder = isMobile.matches ? "Search by handle" : "Search by handle (press /)";
};
syncSearchPlaceholder();
isMobile.addEventListener("change", syncSearchPlaceholder);

searchInput.addEventListener("input", () => render());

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
    render();
  }
});

let lastPhase = phase();

setInterval(() => {
  if (document.hidden) return;
  if (phase() === "before") drawClock();
  if (phase() !== lastPhase) {
    lastPhase = phase();
    refresh();
  }
}, 1000);

setInterval(() => {
  if (document.hidden) return;
  if (snapshot && phase() !== "before") renderStatus(phase());
}, 60_000);

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stopRefreshTimer();
    return;
  }

  const currentPhase = phase();
  const phaseChanged = currentPhase !== lastPhase;
  lastPhase = currentPhase;

  if (currentPhase === "before") {
    drawClock();
  } else if (snapshot) {
    renderStatus(currentPhase);
  }

  startRefreshTimer();

  if (shouldPoll() || phaseChanged || (!snapshot && currentPhase !== "before")) {
    refresh();
  }
});

drawClock();
if (!document.hidden) {
  startRefreshTimer();
  refresh();
} else {
  render();
}
