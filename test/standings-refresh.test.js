import assert from "node:assert/strict";
import test from "node:test";
import { createStandingsRefresher } from "../js/standings-refresh.js";

function deferred() {
  let resolve;
  let reject;

  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

function createHarness({ phase = "live", load, wait } = {}) {
  let currentPhase = phase;
  const successes = [];
  const errors = [];
  const finishes = [];
  const starts = [];
  let waitCalls = 0;

  const refresher = createStandingsRefresher({
    getPhase: () => currentPhase,
    load: load ?? (async () => ({ points: 100 })),
    wait: (ms) => {
      waitCalls++;
      assert.equal(ms, 600);
      return wait ? wait(ms) : Promise.resolve();
    },
    onStart: (details) => starts.push(details),
    onSuccess: (data, details) => successes.push({ data, ...details }),
    onError: (error, details) => errors.push({ error, ...details }),
    onFinish: (details) => finishes.push(details),
  });

  return {
    refresher,
    successes,
    errors,
    finishes,
    starts,
    get waitCalls() {
      return waitCalls;
    },
    setPhase(nextPhase) {
      currentPhase = nextPhase;
    },
  };
}

test("automatic refreshes do not wait for the retry delay", async () => {
  const h = createHarness();

  await h.refresher.refresh();

  assert.equal(h.waitCalls, 0);
  assert.equal(h.successes.length, 1);
  assert.equal(h.finishes.length, 1);
  assert.equal(h.refresher.isRetrying(), false);
});

test("manual retries wait for the minimum loading time", async () => {
  const delay = deferred();
  const h = createHarness({ wait: () => delay.promise });

  const request = h.refresher.refresh({ manual: true });

  await Promise.resolve();
  await Promise.resolve();

  assert.equal(h.waitCalls, 1);
  assert.equal(h.successes.length, 1);
  assert.equal(h.finishes.length, 0);
  assert.equal(h.refresher.isRetrying(), true);

  delay.resolve();
  await request;

  assert.equal(h.finishes.length, 1);
  assert.equal(h.refresher.isRetrying(), false);
});

test("repeated manual retries are ignored while one is running", async () => {
  const delay = deferred();
  let loads = 0;
  const h = createHarness({
    wait: () => delay.promise,
    load: async () => {
      loads++;
      return { points: loads };
    },
  });

  const first = h.refresher.refresh({ manual: true });
  await Promise.resolve();

  await h.refresher.refresh({ manual: true });

  assert.equal(loads, 1);
  assert.equal(h.waitCalls, 1);
  assert.equal(h.starts.length, 1);

  delay.resolve();
  await first;

  assert.equal(h.refresher.isRetrying(), false);
});

test("automatic refreshes can run while a manual retry is in progress", async () => {
  const delay = deferred();
  const manualLoad = deferred();
  const automaticLoad = deferred();
  let loads = 0;

  const h = createHarness({
    wait: () => delay.promise,
    load: () => {
      loads++;
      return loads === 1 ? manualLoad.promise : automaticLoad.promise;
    },
  });

  const manualRequest = h.refresher.refresh({ manual: true });
  const automaticRequest = h.refresher.refresh();

  assert.equal(loads, 2);
  assert.equal(h.starts.length, 2);

  automaticLoad.resolve({ points: 200 });
  await automaticRequest;

  assert.equal(h.successes.length, 1);
  assert.equal(h.successes[0].data.points, 200);

  manualLoad.resolve({ points: 100 });
  await Promise.resolve();
  await Promise.resolve();

  delay.resolve();
  await manualRequest;

  assert.equal(h.successes.length, 1);
  assert.equal(h.successes[0].data.points, 200);
});

test("an older successful response cannot overwrite a newer successful response", async () => {
  const olderLoad = deferred();
  const newerLoad = deferred();
  let loads = 0;

  const h = createHarness({
    load: () => {
      loads++;
      return loads === 1 ? olderLoad.promise : newerLoad.promise;
    },
  });

  const olderRequest = h.refresher.refresh();
  const newerRequest = h.refresher.refresh();

  newerLoad.resolve({ points: 200 });
  await newerRequest;

  olderLoad.resolve({ points: 100 });
  await olderRequest;

  assert.equal(h.successes.length, 1);
  assert.equal(h.successes[0].data.points, 200);
});

test("responses from an outdated sprint phase are ignored", async () => {
  const pendingLoad = deferred();
  const h = createHarness({ load: () => pendingLoad.promise });

  const request = h.refresher.refresh();

  h.setPhase("over");
  pendingLoad.resolve({ points: 100 });
  await request;

  assert.equal(h.successes.length, 0);
  assert.equal(h.errors.length, 0);
});

test("errors from outdated requests are ignored", async () => {
  const olderLoad = deferred();
  const newerLoad = deferred();
  let loads = 0;

  const h = createHarness({
    load: () => {
      loads++;
      return loads === 1 ? olderLoad.promise : newerLoad.promise;
    },
  });

  const olderRequest = h.refresher.refresh();
  const newerRequest = h.refresher.refresh();

  olderLoad.reject(new Error("Old request failed"));
  await olderRequest;

  newerLoad.resolve({ points: 200 });
  await newerRequest;

  assert.equal(h.errors.length, 0);
  assert.equal(h.successes.length, 1);
});

test("no request is made before the sprint begins", async () => {
  let loads = 0;
  let beforeCalls = 0;

  const refresher = createStandingsRefresher({
    getPhase: () => "before",
    load: async () => {
      loads++;
      return {};
    },
    onBefore: () => {
      beforeCalls++;
    },
  });

  await refresher.refresh();
  await refresher.refresh({ manual: true });

  assert.equal(loads, 0);
  assert.equal(beforeCalls, 2);
  assert.equal(refresher.isRetrying(), false);
});
