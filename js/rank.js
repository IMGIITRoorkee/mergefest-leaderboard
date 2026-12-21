// Same order the bot uses: points, then whoever reached them first, then handle.
export function compare(a, b) {
  if (b.points !== a.points) return b.points - a.points;
  if (a.lastPointsAt !== b.lastPointsAt) {
    if (!a.lastPointsAt) return 1;
    if (!b.lastPointsAt) return -1;
    return a.lastPointsAt < b.lastPointsAt ? -1 : 1;
  }
  return a.handle.toLowerCase().localeCompare(b.handle.toLowerCase());
}

export function rankBoard(contributors, board) {
  const people = contributors
    .map((c) => ({
      handle: String(c.handle),
      year: Number(c.year),
      points: Number(c.points) || 0,
      lastPointsAt: c.lastPointsAt ?? null,
      solved: {
        easy: Number(c.solved?.easy) || 0,
        medium: Number(c.solved?.medium) || 0,
        hard: Number(c.solved?.hard) || 0,
      },
    }))
    .filter((c) => board !== "first" || c.year === 1)
    .sort(compare);

  // Everyone who registered is listed. People still on 0 come last, in handle order, without a
  // rank, so a 0-point tie doesn't look like a placing.
  return people.map((c, i) => ({ ...c, rank: c.points > 0 ? i + 1 : null }));
}

function normalizeHandle(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[-_]/g, "");
}

// Compare the query with any part of the handle. Skipped prefixes and suffixes
// are free; a replacement, insertion, deletion, or adjacent swap costs one.
function substringDistance(query, handle) {
  let previous = new Array(handle.length + 1).fill(0);
  let beforePrevious;
  for (let i = 1; i <= query.length; i++) {
    const current = [i];
    for (let j = 1; j <= handle.length; j++) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (query[i - 1] === handle[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && query[i - 1] === handle[j - 2] && query[i - 2] === handle[j - 1]) {
        current[j] = Math.min(current[j], beforePrevious[j - 2] + 1);
      }
    }
    beforePrevious = previous;
    previous = current;
  }
  return previous.reduce((best, distance) => Math.min(best, distance), query.length);
}

export function filterByHandle(rows, query) {
  const q = normalizeHandle(String(query ?? "").trim());
  if (!q) return rows;
  const candidates = rows.map((row, index) => ({
    row,
    index,
    handle: normalizeHandle(row.handle),
  }));
  const exact = candidates.filter(({ handle }) => handle.includes(q));
  if (exact.length) return exact.map(({ row }) => row);

  // Typo limits use the query's length after normalization:
  // 1–3 characters: no typos.
  // 4–7 characters: at most 1 typo.
  // 8+ characters: at most 2 typos.
  const limit = q.length <= 3 ? 0 : q.length <= 7 ? 1 : 2;
  if (!limit) return [];
  return candidates
    .map((candidate) => ({ ...candidate, distance: substringDistance(q, candidate.handle) }))
    .filter(({ distance }) => distance <= limit)
    .sort((a, b) => a.distance - b.distance || a.index - b.index)
    .map(({ row }) => row);
}

export const PAGE_SIZE = 50;

export function paginateBoard(rows, page = 1, pageSize = PAGE_SIZE) {
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const parsed = Math.floor(Number(page));
  const currentPage = Number.isFinite(parsed) ? Math.min(Math.max(1, parsed), totalPages) : 1;
  const start = (currentPage - 1) * pageSize;
  return {
    items: rows.slice(start, start + pageSize),
    page: currentPage,
    totalPages,
    total,
  };
}

export function splitPodium(ranked, phase) {
  if (phase !== "over") return { places: [], rows: ranked };
  const places = ranked.slice(0, 3).filter((c) => c.rank !== null);
  return { places, rows: ranked.slice(places.length) };
}
