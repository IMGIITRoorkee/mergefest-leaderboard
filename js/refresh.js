/**
 * Runs a periodic refresh that pauses while the page is hidden and refreshes
 * immediately once the page comes back into view.
 */
export function createRefreshLoop({
  doc = document,
  intervalMs,
  onRefresh,
  shouldRefresh = () => true,
  setIntervalFn = globalThis.setInterval,
  clearIntervalFn = globalThis.clearInterval,
}) {
  let timer = null;
  let paused = Boolean(doc.hidden);

  function stopTimer() {
    if (timer === null) return;
    clearIntervalFn(timer);
    timer = null;
  }

  function startTimer() {
    if (timer !== null || doc.hidden) return;
    timer = setIntervalFn(() => {
      if (paused || doc.hidden || !shouldRefresh()) return;
      onRefresh();
    }, intervalMs);
  }

  function onVisibilityChange() {
    if (doc.hidden) {
      paused = true;
      stopTimer();
      return;
    }
    if (!paused) return;
    paused = false;
    stopTimer();
    if (shouldRefresh()) onRefresh();
    startTimer();
  }

  doc.addEventListener("visibilitychange", onVisibilityChange);
  if (!paused) startTimer();

  return {
    stop() {
      stopTimer();
      doc.removeEventListener("visibilitychange", onVisibilityChange);
    },
  };
}
