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

export function handleTabKeydown(e, buttons, select) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;

  const i = buttons.indexOf(e.target);
  if (i === -1) return;

  const last = buttons.length - 1;

  const moves = {
    ArrowRight: i === last ? 0 : i + 1,
    ArrowLeft: i === 0 ? last : i - 1,
    Home: 0,
    End: last,
  };

  if (!Object.hasOwn(moves, e.key)) return;

  e.preventDefault();
  const next = buttons[moves[e.key]];
  next.focus();
  select(next);
}
