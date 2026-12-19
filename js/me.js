// "Find me": the handle someone saved so their own row stands out on every visit.

export const ME_KEY = "mergefest.me";

// GitHub handles ignore case, and people often paste them with an "@" or as a profile link.
export function normalizeHandle(value) {
  return String(value ?? "")
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "")
    .replace(/^@/, "")
    .replace(/\/+$/, "")
    .trim();
}

export function sameHandle(a, b) {
  const x = normalizeHandle(a);
  return x !== "" && x.toLowerCase() === normalizeHandle(b).toLowerCase();
}

// Index of the saved handle in a ranked list, or -1.
export function findMe(rows, handle) {
  if (!normalizeHandle(handle)) return -1;
  return rows.findIndex((c) => sameHandle(c.handle, handle));
}

// The page (from 1) that the row at this index lands on.
export function pageOf(index, pageSize) {
  return index < 0 ? 1 : Math.floor(index / pageSize) + 1;
}

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readMe(storage = defaultStorage()) {
  try {
    return normalizeHandle(storage?.getItem(ME_KEY));
  } catch {
    return "";
  }
}

export function saveMe(handle, storage = defaultStorage()) {
  const value = normalizeHandle(handle);
  try {
    if (value) storage?.setItem(ME_KEY, value);
    else storage?.removeItem(ME_KEY);
  } catch {
    // private mode or storage full: it still works until the page is closed
  }
  return value;
}
