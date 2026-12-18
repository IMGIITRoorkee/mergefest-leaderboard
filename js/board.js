const FIRST_YEAR_HASH = "#first-year";

// Which board a link opens. Only #first-year picks the 1st-year board;
// anything else after # (or nothing) falls back to Overall.
export function boardFromHash(hash) {
  return hash === FIRST_YEAR_HASH ? "first" : "all";
}

// The hash to show in the address bar for a board. Overall gets none.
export function hashForBoard(board) {
  return board === "first" ? FIRST_YEAR_HASH : "";
}
