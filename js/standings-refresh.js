/**
 * Coordinates manual retries and automatic standings refreshes.
 */
export function createStandingsRefresher({
  getPhase,
  load,
  onBefore = () => {},
  onStart = () => {},
  onSuccess = () => {},
  onError = () => {},
  onFinish = () => {},
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
  let latestRequestId = 0;
  let latestSuccessfulRequestId = 0;
  let retrying = false;

  async function refresh({ manual = false } = {}) {
    const requestPhase = getPhase();

    if (requestPhase === "before") {
      onBefore();
      return;
    }

    // Ignore repeated manual retries, but never block automatic refreshes.
    if (manual && retrying) return;

    const requestId = ++latestRequestId;

    if (manual) retrying = true;

    onStart({
      manual,
      retrying,
      phase: requestPhase,
      requestId,
    });

    const minimumLoadingTime = manual ? wait(600) : Promise.resolve();

    try {
      const fresh = await load(requestPhase);

      if (getPhase() === requestPhase && requestId > latestSuccessfulRequestId) {
        latestSuccessfulRequestId = requestId;
        onSuccess(fresh, {
          phase: requestPhase,
          requestId,
        });
      }
    } catch (error) {
      if (requestId === latestRequestId && getPhase() === requestPhase) {
        onError(error, {
          phase: requestPhase,
          requestId,
        });
      }
    } finally {
      await minimumLoadingTime;

      if (manual) retrying = false;

      onFinish({
        manual,
        retrying,
        phase: requestPhase,
        requestId,
      });
    }
  }

  return {
    refresh,
    isRetrying: () => retrying,
  };
}
