import { config } from "./config.js";
import { loadStandings, phaseAt, pickSource } from "./data.js";
import { rankBoard } from "./rank.js";
import { sprintTotals } from "./totals.js";

const $ = (id) => document.getElementById(id);
const status = $("status");
status.setAttribute("role", "status");
status.setAttribute("aria-live", "polite");
const countdown = $("countdown");
const clock = $("clock");
const totals = $("totals");
const tabs = $("tabs");
const tableWrap = $("tableWrap");
const rowsEl = $("rows");
const message = $("message");

const source = pickSource(location.hostname, location.search);
let snapshot = null;
let error = "";
let board = "all";

if (source.mock) {
  $("previewBanner").hidden = false;
}
document.querySelectorAll("[data-home]").forEach((a) => (a.href = config.homeUrl));

function phase() {
  return source.mock ? source.phase : phaseAt(Date.now());
}

function escape(value) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value).replace(/[&<>"']/g, (c) => map[c]);
}

function formatTime(iso) {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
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
function showSkeletonRows() {
  rowsEl.innerHTML = Array.from({ length: 8 }, () => `
    <tr class="skeleton-row" aria-hidden="true">
      <td><span class="skeleton rank"></span></td>
      <td><span class="skeleton name"></span></td>
      <td><span class="skeleton number"></span></td>
      <td><span class="skeleton number"></span></td>
      <td><span class="skeleton number"></span></td>
      <td><span class="skeleton number"></span></td>
      <td><span class="skeleton number"></span></td>
    </tr>
  `).join("");
}

function render() {
  const p = phase();
  countdown.hidden = p !== "before";
  if (totals) totals.hidden = p === "before" || !snapshot;
  tabs.hidden = p === "before";

  if (p === "before") {
    status.textContent = "Goes live when the sprint starts on 15 December.";
    tableWrap.hidden = true;
    message.hidden = true;
    return;
  }
  if (!snapshot) {
    if (error) {
      tableWrap.hidden = true;
      showMessage("Couldn't load the standings.");
      status.textContent = "Couldn't load the standings.";
    } else {
      const msg = "Loading the latest standings...";
      if (status.textContent !== msg) status.textContent = msg;
      message.hidden = true;
      tableWrap.hidden = false;
      showSkeletonRows();
    }
    return;
  }
  let text = p === "over" ? "Final standings." : "Live.";
  if (snapshot.generatedAt) text += ` Updated ${formatTime(snapshot.generatedAt)}.`;
  if (error) text += " Showing the last copy we loaded.";
  status.textContent = text;

  if (totals) {
    const stats = sprintTotals(snapshot);
    totals.querySelectorAll("[data-total]").forEach((el) => {
       el.textContent = (stats[el.dataset.total] ?? 0).toLocaleString("en-IN");
    });
  }

  const rows = rankBoard(snapshot.contributors, board);
  if (!rows.length) {
    rowsEl.innerHTML = "";
    showMessage("No one on this board yet.");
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
  if (!snapshot) render();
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
    tabs
      .querySelectorAll("button")
      .forEach((b) => b.setAttribute("aria-selected", String(b === button)));
    render();
  });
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
