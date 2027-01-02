import { compare } from "./rank.js";
import { handleTabKeydown } from "./board.js";

export function repoRoute(repo) {
  const name = String(repo ?? "").trim();
  return name ? `#/repos/${encodeURIComponent(name)}` : "#/repos";
}

export function parseRepoRoute(hash) {
  const raw = String(hash ?? "");
  if (raw === "#/repos" || raw === "#/repos/") return "";
  const match = raw.match(/^#\/repos\/(.*)$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]).trim();
  } catch {
    return match[1].trim();
  }
}

export function listRepositories(snapshot) {
  const events = Array.isArray(snapshot?.events) ? snapshot.events : [];
  const byRepo = new Map();

  for (const event of events) {
    if (event?.type !== "merged") continue;
    const repo = String(event.repo ?? "").trim();
    if (!repo) continue;

    let entry = byRepo.get(repo);
    if (!entry) {
      entry = {
        repo,
        merged: 0,
        points: 0,
        easy: 0,
        medium: 0,
        hard: 0,
        handles: new Set(),
      };
      byRepo.set(repo, entry);
    }

    entry.merged += 1;
    entry.points += Number(event.points) || 0;
    const tier = String(event.tier ?? "");
    if (tier === "easy" || tier === "medium" || tier === "hard") {
      entry[tier] += 1;
    }
    const handle = String(event.handle ?? "")
      .trim()
      .toLowerCase();
    if (handle) entry.handles.add(handle);
  }

  return [...byRepo.values()]
    .map(({ handles, ...rest }) => ({
      ...rest,
      contributors: handles.size,
    }))
    .sort((a, b) => b.merged - a.merged || b.points - a.points || a.repo.localeCompare(b.repo));
}

export function rankRepoBoard(snapshot, repo, board = "all") {
  const targetRepo = String(repo ?? "").trim();
  if (!targetRepo) return [];

  const contributors = Array.isArray(snapshot?.contributors) ? snapshot.contributors : [];
  const events = Array.isArray(snapshot?.events) ? snapshot.events : [];

  const metaByHandle = new Map();
  for (const c of contributors) {
    const key = String(c.handle ?? "")
      .trim()
      .toLowerCase();
    if (key) {
      metaByHandle.set(key, {
        handle: String(c.handle),
        year: Number(c.year) || 0,
      });
    }
  }

  const byHandle = new Map();
  for (const event of events) {
    if (event?.type !== "merged") continue;
    if (String(event.repo ?? "").trim() !== targetRepo) continue;

    const rawHandle = String(event.handle ?? "").trim();
    const key = rawHandle.toLowerCase();
    if (!key) continue;

    let person = byHandle.get(key);
    if (!person) {
      const meta = metaByHandle.get(key);
      person = {
        handle: meta?.handle ?? rawHandle,
        year: meta?.year ?? 0,
        points: 0,
        lastPointsAt: null,
        solved: { easy: 0, medium: 0, hard: 0 },
      };
      byHandle.set(key, person);
    }

    const pts = Number(event.points) || 0;
    person.points += pts;
    if (pts > 0 && event.at) {
      if (!person.lastPointsAt || event.at > person.lastPointsAt) {
        person.lastPointsAt = event.at;
      }
    }
    const tier = String(event.tier ?? "");
    if (tier === "easy" || tier === "medium" || tier === "hard") {
      person.solved[tier] += 1;
    }
  }

  const ranked = [...byHandle.values()]
    .filter((c) => c.points > 0)
    .filter((c) => board !== "first" || c.year === 1)
    .sort(compare);

  return ranked.map((c, i) => ({ ...c, rank: i + 1 }));
}

export function createReposController({
  container,
  escape,
  row,
  filterByHandle,
  attachAvatarFallback,
  isMobile,
  onRouteChange,
}) {
  let repoBoard = "all";
  let repoSearch = "";
  let mountedReposKey = "";
  let lastSnapshot = null;
  let lastRequestedRepo = null;

  function ensureShell() {
    if (container.querySelector("#reposTable")) return;
    const placeholder = isMobile() ? "Search by handle" : "Search by handle (press /)";
    container.innerHTML = `
      <div class="repos-header">
        <div>
          <h2 class="section-title">Standings by repository</h2>
          <p class="profile-meta"><a id="repoExternalLink" target="_blank" rel="noopener noreferrer"></a></p>
        </div>
      </div>
      <nav class="repo-pills" id="repoPills" aria-label="Repositories"></nav>
      <div class="repos-controls">
        <div class="tabs" role="tablist" aria-label="Repository board">
          <button
            type="button"
            id="repo-tab-all"
            role="tab"
            data-repo-board="all"
            aria-selected="true"
            aria-controls="reposTable"
            tabindex="0"
          >Overall</button>

          <button
            type="button"
            id="repo-tab-first"
            role="tab"
            data-repo-board="first"
            aria-selected="false"
            aria-controls="reposTable"
            tabindex="-1"
          >1st year</button>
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
      <div
        id="reposTable"
        role="tabpanel"
        aria-labelledby="repo-tab-all"
        tabindex="-1"
      ></div>
    `;
  }

  function render(snapshot, requestedRepo) {
    lastSnapshot = snapshot;
    lastRequestedRepo = requestedRepo;
    const repos = listRepositories(snapshot);
    if (!repos.length) {
      mountedReposKey = "";
      if (typeof document !== "undefined") {
        document.title = "Repositories · MergeFest 2026";
      }
      container.innerHTML =
        '<p class="message">No merged pull requests across repositories yet.</p>';
      return;
    }

    ensureShell();

    const selected =
      repos.find((r) => r.repo.toLowerCase() === String(requestedRepo ?? "").toLowerCase()) ??
      repos[0];

    if (!requestedRepo || selected.repo !== requestedRepo) {
      onRouteChange?.(repoRoute(selected.repo));
    }

    if (typeof document !== "undefined") {
      document.title = `${selected.repo} · MergeFest 2026`;
    }
    const repoUrl = ["https://github.com", "IMGIITRoorkee", encodeURIComponent(selected.repo)].join(
      "/",
    );

    const externalLink = container.querySelector("#repoExternalLink");
    if (externalLink) {
      externalLink.href = repoUrl;
      externalLink.textContent = `IMGIITRoorkee/${selected.repo} ↗`;
    }

    const pillsEl = container.querySelector("#repoPills");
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

    for (const tabBtn of container.querySelectorAll("[data-repo-board]")) {
      const isSelected = tabBtn.dataset.repoBoard === repoBoard;

      tabBtn.setAttribute("aria-selected", String(isSelected));
      tabBtn.tabIndex = isSelected ? 0 : -1;
    }

    const repoInput = container.querySelector("#repoSearchInput");
    if (
      repoInput &&
      (typeof document === "undefined" || document.activeElement !== repoInput) &&
      repoInput.value !== repoSearch
    ) {
      repoInput.value = repoSearch;
    }

    const ranked = rankRepoBoard(snapshot, selected.repo, repoBoard);
    const filtered = filterByHandle(ranked, repoSearch);
    const tableContainer = container.querySelector("#reposTable");
    if (tableContainer) {
      tableContainer.setAttribute("aria-labelledby", `repo-tab-${repoBoard}`);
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
      attachAvatarFallback?.(tableContainer);
    }
  }

  function selectRepoTab(button) {
    repoBoard = button.dataset.repoBoard;
    render(lastSnapshot, lastRequestedRepo);
  }

  container.addEventListener("click", (e) => {
    const tabBtn = e.target.closest?.("[data-repo-board]");
    if (!tabBtn) return;
    selectRepoTab(tabBtn);
  });

  container.addEventListener("keydown", (e) => {
    const buttons = [...container.querySelectorAll("[data-repo-board]")];
    handleTabKeydown(e, buttons, selectRepoTab);
  });

  container.addEventListener("input", (e) => {
    const input = e.target.closest?.("#repoSearchInput");
    if (!input) return;
    repoSearch = input.value;
    render(lastSnapshot, lastRequestedRepo);
  });

  return {
    render,
    getSearch: () => repoSearch,
    clearSearch() {
      repoSearch = "";
      render(lastSnapshot, lastRequestedRepo);
    },
    syncPlaceholder(text) {
      const repoInput = container.querySelector("#repoSearchInput");
      if (repoInput) repoInput.placeholder = text;
    },
  };
}
