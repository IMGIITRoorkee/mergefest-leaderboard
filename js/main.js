import { boardFromHash, hashForBoard } from "./board.js";
import { config } from "./config.js";
import {
  awaitingFinal,
  cacheKey,
  isStale,
  loadStandings,
  phaseAt,
  pickSource,
  readCachedStandings,
  writeCachedStandings,
} from "./data.js";
import {
  findMe,
  floatLabels,
  pageOf,
  rankLine,
  readMe,
  sameHandle,
  saveMe,
  shouldJumpToMyPage,
  toggleMe,
} from "./me.js";
import { findContributorProfile, parseProfileRoute, profileRoute } from "./profile.js";
import { listRepositories, parseRepoRoute, rankRepoBoard, repoRoute } from "./repos.js";
import { filterByHandle, PAGE_SIZE, paginateBoard, rankBoard, splitPodium } from "./rank.js";
import { createRefreshLoop } from "./refresh.js";
import { setupShare } from "./share.js";
import { formatDateTime, formatEndCountdown, formatUpdated } from "./time.js";
import { sprintTotals } from "./totals.js";
import { phaseLabel, phaseTitle } from "./title.js";

const $ = (id) => document.getElementById(id);
const status = $("status");
const statusAnnouncement = $("statusAnnouncement");
const staleWarning = $("staleWarning");
const countdown = $("countdown");
const clock = $("clock");
const endCountdown = $("endCountdown");
const totals = $("totals");
const tabs = $("tabs");
const podium = $("podium");
const searchWrap = $("searchWrap");
const searchInput = $("search");
const tableWrap = $("tableWrap");
const skipToStandings = $("skipToStandings");
const leaderboardHeading = $("leaderboardHeading");

skipToStandings.addEventListener("click", (event) => {
  event.preventDefault();

  const target = tableWrap.hidden ? leaderboardHeading : tableWrap;

  target.focus();
  target.scrollIntoView({ block: "start" });
});
const rowsEl = $("rows");
const message = $("message");
const note = $("note");
const pager = $("pager");
const backToTop = $("backToTop");
const countdownText = $("countdownText");
const profileEl = $("profile");
const reposView = $("reposView");
const navLeaderboard = $("navLeaderboard");
const navRepos = $("navRepos");
const meHint = $("meHint");
const meBar = $("meBar");
const meClear = $("meClear");
const meNote = $("meNote");
const meFloat = $("meFloat");

const source = pickSource(location.hostname, location.search);
const storageKey = cacheKey(source);
let snapshot = null;
let refreshing = false;
let fromCache = false;
let error = "";
let board = boardFromHash(location.hash);
let page = Math.max(1, Math.floor(Number(new URLSearchParams(location.search).get("page"))) || 1);
const openShare = setupShare({
  mock: source.mock,
  current: () => {
    if (!snapshot) return null;
    const p = phase();
    return {
      contributors: snapshot.contributors,
      standingsLabel: p === "over" ? phaseLabel(p, source, snapshot) : null,
      generatedAt: snapshot.generatedAt,
    };
  },
});
let lastStatusAnnouncement = "";
let hasRenderedStatus = false;
let boardScrollY = 0;
let wasProfile = parseProfileRoute(location.hash) !== null;
let repoBoard = "all";
let repoSearch = "";
let enteredFromBoard = false;
let me = readMe();
// scroll to your row on the next render that can show it
let pendingScroll = Boolean(me);
// true when the floating button asked for it, as opposed to opening the page
let tappedJump = false;
// The contributor whose profile was opened from the board, to put focus back
// on their link when going back.
let returnToHandle = null;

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
function drawEndCountdown() {
  const end = new Date(config.end).getTime();
  const now = Date.now();
  const text = formatEndCountdown(end, now);
  endCountdown.textContent = text;
  endCountdown.hidden = phase() !== "live" || text === "";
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

function showSkeleton() {
  tableWrap.hidden = false;
  message.hidden = true;
  rowsEl.innerHTML = skeletonRow().repeat(5);
  announceStatus("Loading the latest standings…");
}

// the data has no names, so the first letter of the handle stands in
function initial(handle) {
  return handle.charAt(0).toUpperCase();
}

function solvedCell(value) {
  return value === 0
    ? '<span class="zero" aria-hidden="true">·</span><span class="sr-only">0</span>'
    : value;
}
function contributor(c) {
  const handle = escape(c.handle);
  const profile = `https://github.com/${encodeURIComponent(c.handle)}`;
  const route = profileRoute(c.handle);
  // mock handles aren't real accounts, so no avatars for them
  return source.mock
    ? `<span class="avatar" aria-hidden="true">${escape(initial(c.handle))}</span><a href="${route}">${handle}</a>`
    : `<img src="${profile}.png?size=64" alt="" loading="lazy"><a href="${route}">${handle}</a>`;
}

const podiumRanks = {
  1: { className: "first", medal: "🥇" },
  2: { className: "second", medal: "🥈" },
  3: { className: "third", medal: "🥉" },
};

function mineClass(c) {
  return sameHandle(c.handle, me) ? "me" : "";
}

function youTag(c) {
  return mineClass(c) ? `<span class="you-tag">You</span>` : "";
}

function place(c) {
  return `<li class="${mineClass(c)}">
    <div class="who">${contributor(c)}${youTag(c)}</div>
    <span>${c.points} pts</span>
    <strong>${c.rank}</strong>
  </li>`;
}

function yearLabel(c) {
  return c.year === 1 ? "1st" : "2nd";
}

// On phones the year, E, M and H columns are hidden, and this line under the handle has them instead.
function phoneDetails(c) {
  const solved = ["easy", "medium", "hard"].map(
    (tier) => `<span class="solved-${tier}${c.solved[tier] ? "" : " zero"}">
      <b aria-hidden="true">${tier[0].toUpperCase()}</b>
      ${c.solved[tier]}<span class="sr-only"> ${tier}</span>
    </span>`,
  );
  return `<div class="phone-details">
    <span><span aria-hidden="true">${c.year}Y</span><span class="sr-only">${yearLabel(c)} year</span></span>
    ${solved.join("")}
  </div>`;
}

function row(c) {
  const achievement = podiumRanks[c.rank];
  const rankDisplay = `
  <span class="rank-badge">
    <span class="rank-number">${c.rank ?? "–"}</span>
    <span class="rank-medal" aria-hidden="true">${achievement ? achievement.medal : ""}</span>
  </span>
`;

  const classes = [achievement?.className, mineClass(c)].filter(Boolean).join(" ");
  return `<tr class="${classes}">
    <td class="num rank">${rankDisplay}</td>
    <td><div class="who">${contributor(c)}${youTag(c)}</div>${phoneDetails(c)}</td>
    <td class="num year">${yearLabel(c)}</td>
    <td class="num solved">${solvedCell(c.solved.easy)}</td>
    <td class="num solved">${solvedCell(c.solved.medium)}</td>
    <td class="num solved">${solvedCell(c.solved.hard)}</td>
    <td class="num points">${c.points}</td>
  </tr>`;
}

function skeletonRow() {
  return `<tr class="skeleton-row" aria-hidden="true">
    <td class="num rank">
      <span class="skeleton skeleton-number"></span>
    </td>
    <td>
      <div class="who">
        <span class="skeleton skeleton-avatar"></span>
        <span class="skeleton skeleton-name"></span>
      </div>
      <div class="phone-details">
        <span class="skeleton skeleton-details"></span>
      </div>
    </td>
    <td class="num year">
      <span class="skeleton skeleton-number"></span>
    </td>
    <td class="num solved">
      <span class="skeleton skeleton-number"></span>
    </td>
    <td class="num solved">
      <span class="skeleton skeleton-number"></span>
    </td>
    <td class="num solved">
      <span class="skeleton skeleton-number"></span>
    </td>
    <td class="num points">
      <span class="skeleton skeleton-number"></span>
    </td>
  </tr>`;
}

function attachAvatarFallback(container, handleText, extraClass = "") {
  container.querySelectorAll("img").forEach((img) => {
    img.addEventListener(
      "error",
      () => {
        const fallback = document.createElement("span");
        fallback.className = extraClass ? `avatar ${extraClass}` : "avatar";
        fallback.setAttribute("aria-hidden", "true");
        fallback.textContent = initial(handleText || img.nextElementSibling?.textContent || "");
        img.replaceWith(fallback);
      },
      { once: true },
    );
  });
}

function prRow(pr) {
  const tier = escape(pr.tier);
  const dateText = pr.at ? escape(formatDateTime(pr.at)) : "–";
  const issueText = pr.issue !== null ? `#${pr.issue}` : "–";
  const prText = pr.pr !== null ? `#${pr.pr}` : "PR";
  return `<tr>
    <td class="repo">${escape(pr.repo)}</td>
    <td class="num pr-issue">${issueText}</td>
    <td class="pr-tier"><span class="tier tier-${tier}">${tier}</span></td>
    <td class="num points">+${pr.points}</td>
    <td class="pr-date">${dateText}</td>
    <td class="num pr-link-cell"><a class="pr-link" href="${escape(pr.url)}" target="_blank" rel="noopener noreferrer">${prText} ↗</a></td>
  </tr>`;
}

function renderProfile(handle) {
  const person = findContributorProfile(snapshot, handle);
  const backLink = `<a class="back-link" href="#">← Back to leaderboard</a>`;

  if (!person) {
    document.title = "Not found · MergeFest 2026";
    const label = handle ? `Contributor "${escape(handle)}" not found.` : "Contributor not found.";
    profileEl.innerHTML = `${backLink}<p class="message">${label}</p>`;
    return;
  }

  document.title = `${person.handle} · MergeFest 2026`;
  const escapedHandle = escape(person.handle);
  const isMe = sameHandle(person.handle, me);
  const githubUrl = `https://github.com/${encodeURIComponent(person.handle)}`;
  const avatar = source.mock
    ? `<span class="avatar avatar-lg" aria-hidden="true">${escape(initial(person.handle))}</span>`
    : `<img class="avatar-lg-img" src="${githubUrl}.png?size=96" alt="" width="56" height="56">`;

  const rankItems = [
    `<div class="stat-item"><dt>Overall rank</dt><dd>${person.overallRank ? `#${person.overallRank}` : "–"}</dd></div>`,
  ];
  if (person.year === 1) {
    rankItems.push(
      `<div class="stat-item"><dt>1st-year rank</dt><dd>${person.firstYearRank ? `#${person.firstYearRank}` : "–"}</dd></div>`,
    );
  }

  const prsHtml = person.prs.length
    ? `<div class="table-wrap">
        <table class="board pr-table">
          <thead>
            <tr>
              <th>Project</th>
              <th class="num">Issue</th>
              <th>Difficulty</th>
              <th class="num">Points</th>
              <th>Date</th>
              <th class="num">PR</th>
            </tr>
          </thead>
          <tbody>${person.prs.map(prRow).join("")}</tbody>
        </table>
      </div>`
    : `<p class="message">No merged pull requests yet.</p>`;

  profileEl.innerHTML = `
    ${backLink}
    <div class="profile-card">
      <div class="profile-identity">
        ${avatar}
        <div>
          <h2 class="profile-handle" tabindex="-1">${escapedHandle}</h2>
          <p class="profile-meta">${person.year === 1 ? "1st year" : "2nd year"} · <a href="${githubUrl}" target="_blank" rel="noopener noreferrer">GitHub profile ↗</a></p>
        </div>
        <div class="profile-actions">
          ${openShare ? `<button type="button" class="share-open" data-share="${escapedHandle}" aria-haspopup="dialog">Share your rank</button>` : ""}
          <button type="button" class="me-toggle" data-me="${escapedHandle}"${isMe ? ' aria-pressed="true"' : ""}>${isMe ? "Not me" : "This is me"}</button>
        </div>
      </div>
      <dl class="profile-stats" aria-label="Contributor stats">
        ${rankItems.join("")}
        <div class="stat-item"><dt>Total points</dt><dd class="stat-points">${person.points.toLocaleString("en-IN")}</dd></div>
        <div class="stat-item"><dt>Easy</dt><dd>${person.solved.easy}</dd></div>
        <div class="stat-item"><dt>Medium</dt><dd>${person.solved.medium}</dd></div>
        <div class="stat-item"><dt>Hard</dt><dd>${person.solved.hard}</dd></div>
      </dl>
    </div>
    <h3 class="section-title">Merged pull requests (${person.prs.length})</h3>
    ${prsHtml}
  `;
  attachAvatarFallback(profileEl, person.handle, "avatar-lg");
}

function syncPageUrl(nextPage) {
  const url = new URL(location.href);
  // keep the board in the address so it can be copied; replaceState so tab
  // switches don't add history entries. Profile routes keep their own hash.
  if (parseProfileRoute(location.hash) === null) url.hash = hashForBoard(board);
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
  const updated = snapshot?.generatedAt ? formatUpdated(snapshot.generatedAt) : "";
  let visibleText;
  let announcement;

  if (fromCache) {
    visibleText = "From your last visit.";
    if (updated) visibleText += ` ${updated}.`;
    visibleText += error ? " Couldn't load fresh standings." : " Refreshing…";
    announcement = error
      ? `From your last visit. ${error} Couldn't load fresh standings.`
      : "From your last visit. Refreshing.";
  } else {
    const label = `${phaseLabel(p, source, snapshot)}.`;
    visibleText = label;
    if (updated) visibleText += ` ${updated}.`;
    if (error) {
      visibleText += " Showing the last copy we loaded.";
    }
    announcement = error ? `${label} ${error} Showing the last copy we loaded.` : label;
  }

  status.textContent = visibleText;

  if (!hasRenderedStatus) {
    hasRenderedStatus = true;

    if (!lastStatusAnnouncement) {
      lastStatusAnnouncement = announcement;
      return;
    }
  }

  announceStatus(announcement);
}

let mountedReposKey = "";

function ensureReposShell() {
  if (reposView.querySelector("#reposTable")) return;
  const placeholder = isMobile.matches ? "Search by handle" : "Search by handle (press /)";
  reposView.innerHTML = `
    <div class="repos-header">
      <div>
        <h2 class="section-title">Standings by repository</h2>
        <p class="profile-meta"><a id="repoExternalLink" target="_blank" rel="noopener noreferrer"></a></p>
      </div>
    </div>
    <nav class="repo-pills" id="repoPills" aria-label="Repositories"></nav>
    <div class="repos-controls">
      <div class="tabs" role="tablist" aria-label="Repository board">
        <button type="button" role="tab" data-repo-board="all" aria-selected="true">Overall</button>
        <button type="button" role="tab" data-repo-board="first" aria-selected="false">1st year</button>
      </div>
      <div class="search-wrap">
        <input
          type="search"
          id="repoSearchInput"
          class="search-input"
          placeholder="${placeholder}"
          aria-label="Search repository standings by handle"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
        />
      </div>
    </div>
    <div id="reposTable"></div>
  `;
}

function renderReposView(requestedRepo) {
  const repos = listRepositories(snapshot);
  if (!repos.length) {
    mountedReposKey = "";
    document.title = "Repositories · MergeFest 2026";
    reposView.innerHTML = '<p class="message">No merged pull requests across repositories yet.</p>';
    return;
  }

  ensureReposShell();

  const selected =
    repos.find((r) => r.repo.toLowerCase() === String(requestedRepo ?? "").toLowerCase()) ??
    repos[0];

  if (!requestedRepo || selected.repo !== requestedRepo) {
    history.replaceState(null, "", repoRoute(selected.repo));
  }

  document.title = `${selected.repo} · MergeFest 2026`;
  const repoUrl = ["https://github.com", "IMGIITRoorkee", encodeURIComponent(selected.repo)].join(
    "/",
  );

  const externalLink = document.getElementById("repoExternalLink");
  if (externalLink) {
    externalLink.href = repoUrl;
    externalLink.textContent = `IMGIITRoorkee/${selected.repo} ↗`;
  }

  const pillsEl = document.getElementById("repoPills");
  const nextReposKey = repos.map((r) => `${r.repo}:${r.merged}`).join("|");
  if (pillsEl) {
    if (nextReposKey !== mountedReposKey) {
      mountedReposKey = nextReposKey;
      pillsEl.innerHTML = repos
        .map(
          (r) =>
            `<a class="repo-pill" data-repo-name="${escape(r.repo)}" href="${repoRoute(r.repo)}">${escape(r.repo)}<span class="repo-pill-count">${r.merged}</span></a>`,
        )
        .join("");
    }
    for (const pill of pillsEl.querySelectorAll(".repo-pill")) {
      if (pill.dataset.repoName === selected.repo) {
        pill.setAttribute("aria-current", "page");
      } else {
        pill.removeAttribute("aria-current");
      }
    }
  }

  for (const tabBtn of reposView.querySelectorAll("[data-repo-board]")) {
    tabBtn.setAttribute("aria-selected", String(tabBtn.dataset.repoBoard === repoBoard));
  }

  const repoInput = document.getElementById("repoSearchInput");
  if (repoInput && document.activeElement !== repoInput && repoInput.value !== repoSearch) {
    repoInput.value = repoSearch;
  }

  const ranked = rankRepoBoard(snapshot, selected.repo, repoBoard);
  const filtered = filterByHandle(ranked, repoSearch);
  const tableContainer = document.getElementById("reposTable");
  if (tableContainer) {
    tableContainer.innerHTML = !ranked.length
      ? `<p class="message">No ${repoBoard === "first" ? "1st-year " : ""}contributors with merged PRs in ${escape(selected.repo)} yet.</p>`
      : !filtered.length
        ? `<p class="message">No contributors matching "${escape(repoSearch.trim())}" in ${escape(selected.repo)}.</p>`
        : `<div class="table-wrap">
            <table class="board">
              <thead>
                <tr>
                  <th class="num">#</th>
                  <th>Contributor</th>
                  <th class="num year">Year</th>
                  <th class="num solved" title="Easy issues solved">E</th>
                  <th class="num solved" title="Medium issues solved">M</th>
                  <th class="num solved" title="Hard issues solved">H</th>
                  <th class="num">Points</th>
                </tr>
              </thead>
              <tbody>${filtered.map(row).join("")}</tbody>
            </table>
          </div>`;
    attachAvatarFallback(tableContainer);
  }
}

function render() {
  renderPage();
  updateMeUi();
}

function renderPage() {
  const p = phase();
  const profileHandle = parseProfileRoute(location.hash);
  const isProfile = profileHandle !== null;
  const repoParam = parseRepoRoute(location.hash);
  const isRepos = repoParam !== null;

  if (navLeaderboard && navRepos) {
    if (isRepos) {
      navLeaderboard.removeAttribute("aria-current");
      navRepos.setAttribute("aria-current", "page");
    } else {
      navRepos.removeAttribute("aria-current");
      navLeaderboard.setAttribute("aria-current", "page");
    }
  }

  if ((!isProfile && !isRepos) || !snapshot || p === "before") {
    document.title = phaseTitle(p, source, snapshot);
  }

  countdown.hidden = p !== "before";
  totals.hidden = p === "before" || isProfile || isRepos || (!snapshot && Boolean(error));
  tabs.hidden = p === "before" || isProfile || isRepos;
  searchWrap.hidden = p === "before" || isProfile || isRepos;
  searchInput.disabled = !snapshot;

  if (p === "before") {
    hasRenderedStatus = true;
    updateCountdownLabel();
    status.textContent = "Goes live when the sprint starts on 15 December.";
    staleWarning.hidden = true;
    podium.hidden = true;
    tableWrap.hidden = true;
    pager.hidden = true;
    message.hidden = true;
    profileEl.hidden = true;
    reposView.hidden = true;
    return;
  }
  if (!snapshot) {
    podium.hidden = true;
    pager.hidden = true;
    searchWrap.hidden = Boolean(error) || isProfile || isRepos;
    profileEl.hidden = true;
    reposView.hidden = true;
    status.textContent = error || "Loading the latest standings…";
    if (error) announceStatus(error);
    staleWarning.hidden = true;
    if (error) {
      showMessage("Couldn't load the standings.");
    } else {
      totals.querySelectorAll("[data-total]").forEach((el) => {
        el.innerHTML = '<span class="skeleton skeleton-total" aria-hidden="true"></span>';
      });
      showSkeleton();
    }
    return;
  }

  renderStatus(p);
  staleWarning.hidden = !isStale(snapshot.generatedAt, p);

  if (snapshot.tiers?.easy && snapshot.tiers?.medium && snapshot.tiers?.hard) {
    const { easy, medium, hard } = snapshot.tiers;
    note.innerHTML = `Easy ${escape(easy.points)}, medium ${escape(medium.points)}, hard ${escape(hard.points)} points · ties go to whoever got there first · <a href="${escape(rulesUrl)}">Full rules</a>`;
  }

  if (isProfile) {
    podium.hidden = true;
    tableWrap.hidden = true;
    pager.hidden = true;
    message.hidden = true;
    reposView.hidden = true;
    profileEl.hidden = false;
    renderProfile(profileHandle);
    return;
  }

  if (isRepos) {
    podium.hidden = true;
    tableWrap.hidden = true;
    pager.hidden = true;
    message.hidden = true;
    profileEl.hidden = true;
    reposView.hidden = false;
    renderReposView(repoParam);
    return;
  }

  profileEl.hidden = true;
  reposView.hidden = true;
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
    scrollToMe();
    return;
  }

  const meIndex = findMe(filtered, me);
  const urlHasPage = new URLSearchParams(location.search).has("page");
  if (pendingScroll && meIndex !== -1 && shouldJumpToMyPage({ tapped: tappedJump, urlHasPage })) {
    page = pageOf(meIndex, PAGE_SIZE);
    syncPageUrl(page);
  }

  const sliced = paginateBoard(filtered, page, PAGE_SIZE);
  if (sliced.page !== page) {
    page = sliced.page;
    syncPageUrl(page);
  }

  message.hidden = true;
  tableWrap.hidden = !rows.length;
  renderContributors(rowsEl, sliced.items.map(row).join(""));
  renderPager(sliced.page, sliced.totalPages);
  scrollToMe();
}

function meNoteText(ranked) {
  if (!me) return "";
  const mine = ranked[findMe(ranked, me)];
  if (mine) {
    return rankLine(mine.rank);
  }
  if (board === "first" && findMe(snapshot.contributors, me) !== -1) {
    return "You're on the Overall board. This one is only for 1st years.";
  }
  return `We couldn't find "${me}" on the leaderboard yet. Check the spelling, or look again after you've registered for MergeFest.`;
}

// Everything about "me" that sits outside the table: the hint, the rank line and the floating
// button. It reads the board again so it also works on the paths that return early.
let meObserver = null;
let meWatched = null; // { rank, el } while the button follows a row on this page

function updateMeUi() {
  meObserver?.disconnect();
  meObserver = null;
  meWatched = null;
  const isBoardRoute =
    parseProfileRoute(location.hash) === null && parseRepoRoute(location.hash) === null;
  const onBoard = phase() !== "before" && snapshot && isBoardRoute;
  const ranked = onBoard ? rankBoard(snapshot.contributors, board) : [];
  const loadingBoard = phase() !== "before" && !snapshot && !error && isBoardRoute;

  meHint.hidden = !(onBoard || loadingBoard) || searchWrap.hidden || Boolean(me);

  meBar.hidden = !(onBoard || loadingBoard) || !me;
  meBar.classList.toggle("me-bar-loading", Boolean(loadingBoard && me));
  if (onBoard && me) meNote.textContent = meNoteText(ranked);
  updateMeFloat(onBoard ? ranked : []);
}

// Only while your row is off screen, and never while searching.
function updateMeFloat(ranked) {
  const index = me ? findMe(ranked, me) : -1;
  document.body.classList.remove("has-me-float");
  if (index === -1 || searchInput.value.trim() || !ranked.length) {
    meFloat.hidden = true;
    return;
  }
  const mine = ranked[index];
  const show = (direction) => {
    const { text, label } = floatLabels(mine.rank, direction);
    meFloat.textContent = text;
    meFloat.setAttribute("aria-label", label);
    meFloat.hidden = false;
    document.body.classList.add("has-me-float");
  };

  const el = document.querySelector(".board tr.me, .podium li.me");
  if (!el) {
    // you're on another page of the table
    const { rows } = splitPodium(ranked, phase());
    show(pageOf(findMe(rows, me), PAGE_SIZE) > page ? "down" : "up");
    return;
  }
  meFloat.hidden = true;
  meWatched = { rank: mine.rank, el };
  const bar = document.querySelector(".bar")?.offsetHeight ?? 0;
  meObserver = new IntersectionObserver(
    ([entry]) => {
      if (entry.isIntersecting) {
        meFloat.hidden = true;
        document.body.classList.remove("has-me-float");
      } else {
        show(entry.boundingClientRect.top > 0 ? "down" : "up");
      }
    },
    { rootMargin: `-${bar}px 0px 0px 0px` },
  );
  meObserver.observe(el);
}

// Scrolling from one side of your row to the other flips the arrow, with no IntersectionObserver
// event, because the row stays off screen the whole time.
let arrowFrame = 0;
window.addEventListener(
  "scroll",
  () => {
    if (!meWatched || meFloat.hidden || arrowFrame) return;
    arrowFrame = requestAnimationFrame(() => {
      arrowFrame = 0;
      if (!meWatched || meFloat.hidden) return;
      const { text, label } = floatLabels(
        meWatched.rank,
        meWatched.el.getBoundingClientRect().top > 0 ? "down" : "up",
      );
      meFloat.textContent = text;
      meFloat.setAttribute("aria-label", label);
    });
  },
  { passive: true },
);

function scrollToMe() {
  if (!pendingScroll) return;
  const mine = document.querySelector(".board tr.me, .podium li.me");
  if (mine) {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    mine.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    // after the button, keep keyboard focus where the person went, as going back from a profile does
    if (tappedJump) mine.querySelector('a[href^="#/u/"]')?.focus({ preventScroll: true });
    pendingScroll = false;
    tappedJump = false;
  } else if (!fromCache) {
    // fresh data and still not there: don't jump later when the page refreshes
    pendingScroll = false;
    tappedJump = false;
  }
}

function renderContributors(container, html) {
  container.innerHTML = html;
  attachAvatarFallback(container);
}

function syncBackToTop() {
  if (!backToTop) return;
  const show = window.scrollY > 300 && !tableWrap.hidden;
  backToTop.hidden = !show;
}

window.addEventListener("scroll", syncBackToTop, { passive: true });

backToTop?.addEventListener("click", (event) => {
  if (event.detail === 0) {
    document.getElementById("search")?.focus({ preventScroll: true });
  }
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
});

async function refresh() {
  if (refreshing) return;
  const p = phase();
  if (p === "before") return render();
  refreshing = true;
  if (!snapshot) {
    error = "";
    render();
  }
  try {
    const fresh = await loadStandings(source, p);
    snapshot = fresh;
    fromCache = false;
    error = "";
    writeCachedStandings(storageKey, fresh);
  } catch (e) {
    error =
      e instanceof TypeError ? "Couldn't reach the leaderboard. Check your connection." : e.message;
  } finally {
    refreshing = false;
  }

  const active = document.activeElement;
  const onProfile = profileEl.contains(active);
  render();

  if (document.activeElement !== document.body) return;
  if (active?.matches('a[href^="#/u/"]')) {
    focusBoardLink(parseProfileRoute(active.getAttribute("href")));
  } else if (onProfile) {
    focusProfile(active);
  }
}

const tabButtons = [...tabs.querySelectorAll("button")];

function showTab(button) {
  board = button.dataset.board;
  tabButtons.forEach((b) => {
    const selected = b === button;
    b.setAttribute("aria-selected", String(selected));
    b.tabIndex = selected ? 0 : -1;
  });
  tableWrap.setAttribute("aria-labelledby", button.id);
}

function selectTab(button) {
  showTab(button);
  page = 1;
  syncPageUrl(1);
  render();
}

tabButtons.forEach((button) => {
  button.addEventListener("click", () => selectTab(button));
});

function tabFor(name) {
  return tabButtons.find((b) => b.dataset.board === name) ?? tabButtons[0];
}

showTab(tabFor(board));

tabs.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const i = tabButtons.indexOf(document.activeElement);
  if (i === -1) return;
  const last = tabButtons.length - 1;
  const moves = {
    ArrowRight: i === last ? 0 : i + 1,
    ArrowLeft: i === 0 ? last : i - 1,
    Home: 0,
    End: last,
  };
  if (!Object.hasOwn(moves, e.key)) return;
  e.preventDefault();
  const next = tabButtons[moves[e.key]];
  next.focus();
  selectTab(next);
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
  const text = isMobile.matches ? "Search by handle" : "Search by handle (press /)";
  searchInput.placeholder = text;
  const repoInput = document.getElementById("repoSearchInput");
  if (repoInput) repoInput.placeholder = text;
};
syncSearchPlaceholder();
isMobile.addEventListener("change", syncSearchPlaceholder);

meFloat.addEventListener("click", () => {
  pendingScroll = true;
  tappedJump = true;
  render();
});

meClear.addEventListener("click", () => {
  me = saveMe("");
  pendingScroll = false;
  tappedJump = false;
  render();
  searchInput.focus();
});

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

  if (e.key === "/" && !isTyping) {
    if (!reposView.hidden) {
      const repoInput = document.getElementById("repoSearchInput");
      if (repoInput) {
        e.preventDefault();
        repoInput.focus();
      }
    } else if (!searchWrap.hidden) {
      e.preventDefault();
      searchInput.focus();
    }
  } else if (e.key === "Escape") {
    const repoInput = document.getElementById("repoSearchInput");
    if (!reposView.hidden && (active === repoInput || repoSearch)) {
      repoSearch = "";
      renderReposView(parseRepoRoute(location.hash));
    } else if (active === searchInput || searchInput.value) {
      searchInput.value = "";
      page = 1;
      syncPageUrl(1);
      render();
    }
  }
});

let lastPhase = phase();
setInterval(() => {
  if (phase() === "before") drawClock();
  drawEndCountdown();
  if (phase() !== lastPhase) {
    lastPhase = phase();
    if (!document.hidden) refresh();
  }
}, 1000);

setInterval(() => {
  if (snapshot) staleWarning.hidden = !isStale(snapshot.generatedAt, phase());
  if (snapshot && phase() !== "before") renderStatus(phase());
  if (phase() === "before") {
    updateCountdownLabel();
  }
}, 60_000);

function shouldAutoRefresh() {
  const p = phase();
  return (p === "live" && !source.mock) || awaitingFinal(source, p, snapshot);
}

createRefreshLoop({
  intervalMs: config.refreshMs,
  shouldRefresh: shouldAutoRefresh,
  onRefresh: refresh,
});

document.addEventListener("click", (e) => {
  if (e.target.closest(".back-link")) {
    e.preventDefault();
    if (enteredFromBoard) {
      history.back();
    } else {
      location.hash = hashForBoard(board);
    }
    return;
  }
  const link = e.target.closest('a[href^="#/u/"]');
  if (link && !wasProfile) {
    boardScrollY = window.scrollY;
    enteredFromBoard = true;
    returnToHandle = parseProfileRoute(link.getAttribute("href"));
  }
});

profileEl.addEventListener("click", (e) => {
  const button = e.target.closest("[data-share]");
  if (button) openShare(button.dataset.share);

  const toggle = e.target.closest("[data-me]");
  if (toggle) {
    me = toggleMe(me, toggle.dataset.me);
    // back on the board, find the row and scroll to it
    pendingScroll = Boolean(me);
    // a leftover search would hide the other rows and the button
    if (me) searchInput.value = "";
    renderProfile(parseProfileRoute(location.hash));
    profileEl.querySelector("[data-me]")?.focus();
  }
});

reposView.addEventListener("click", (e) => {
  const tabBtn = e.target.closest("[data-repo-board]");
  if (!tabBtn) return;
  repoBoard = tabBtn.dataset.repoBoard;
  renderReposView(parseRepoRoute(location.hash));
});

reposView.addEventListener("input", (e) => {
  const input = e.target.closest("#repoSearchInput");
  if (!input) return;
  repoSearch = input.value;
  renderReposView(parseRepoRoute(location.hash));
});

window.addEventListener("hashchange", () => {
  const isProfile = parseProfileRoute(location.hash) !== null;
  const isRepos = parseRepoRoute(location.hash) !== null;
  if (!isProfile && !isRepos && boardFromHash(location.hash) !== board) {
    showTab(tabFor(boardFromHash(location.hash)));
    page = 1;
    syncPageUrl(1);
  }
  if (!wasProfile && isProfile) {
    enteredFromBoard = true;
  }
  const goingToMe = pendingScroll && !isProfile;
  render();
  if (wasProfile && !isProfile) {
    enteredFromBoard = false;
    // a row to scroll to wins over where you were
    if (!goingToMe) window.scrollTo({ top: boardScrollY });
    focusBoardLink(returnToHandle);
    returnToHandle = null;
  } else {
    window.scrollTo({ top: 0 });
    if (isProfile) focusProfile();
  }
  wasProfile = isProfile;
});

// Without these, focus falls back to <body> on every move between the board
// and a profile, so keyboard users start again from the top and screen readers
// don't announce the new page.
function focusProfile(previous) {
  let target;
  if (previous?.matches("a")) {
    target = [...profileEl.querySelectorAll("a")].find((a) => a.href === previous.href);
  } else if (previous?.matches("[data-me]")) {
    target = profileEl.querySelector("[data-me]");
  } else if (previous?.matches("[data-share]")) {
    target = profileEl.querySelector("[data-share]");
  }
  target ??= profileEl.querySelector(".profile-handle") ?? profileEl.querySelector(".back-link");
  target?.focus({ preventScroll: true });
}

/** Focuses the contributor's link on the board, or the board's heading if it's gone. */
function focusBoardLink(handle) {
  const link = [...document.querySelectorAll('a[href^="#/u/"]')].find(
    (a) =>
      !profileEl.contains(a) &&
      a.getClientRects().length > 0 &&
      parseProfileRoute(a.getAttribute("href")) === handle,
  );
  (link ?? leaderboardHeading).focus({ preventScroll: true });
}

if (phase() !== "before") {
  const cached = readCachedStandings(storageKey);
  if (cached) {
    snapshot = cached;
    fromCache = true;
    render();
  }
}

drawClock();
drawEndCountdown();

if (phase() === "before") {
  updateCountdownLabel();
}

if (!document.hidden || source.mock) {
  refresh();
} else if (phase() === "before") {
  render();
}
