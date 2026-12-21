import { compare } from "./rank.js";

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
