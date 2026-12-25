import test from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import { createUpdates } from "../electron/updates.ts";
import type { Updater } from "../electron/updates.ts";

const MINUTE = 60_000;
/** Lets everything that waits for a finished promise run. */
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

/** `answer` gives the newest version, null when there is none, or throws. */
function setup(t: TestContext, answer: () => string | null) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  t.mock.method(console, "error", () => {});
  const log = { checks: 0, phases: [] as string[], installs: [] as boolean[][] };
  const updater: Updater = {
    checkForUpdates: async () => {
      log.checks++;
      const version = answer();
      return { isUpdateAvailable: version != null, updateInfo: { version: version ?? "1.0.0" }, downloadPromise: Promise.resolve() };
    },
    quitAndInstall: (...args) => { log.installs.push(args); },
  };
  const updates = createUpdates(updater, (s) => log.phases.push(s.version ? `${s.phase} ${s.version}` : s.phase));
  const pass = async (ms: number) => { t.mock.timers.tick(ms); await settle(); };
  return { updates, log, pass };
}
const offline = () => { throw new Error("offline"); };

test("a new version is downloaded and then ready to install", async (t) => {
  const { updates, log } = setup(t, () => "1.1.0");
  updates.install();
  assert.deepEqual(log.installs, []);
  await updates.check();
  assert.deepEqual(log.phases, ["checking", "downloading 1.1.0", "ready 1.1.0"]);
  updates.install();
  assert.deepEqual(log.installs, [[true, true]]);
});

test("checks at the start and then at the interval", async (t) => {
  const { updates, log, pass } = setup(t, () => null);
  updates.schedule(60);
  updates.start();
  await settle();
  assert.equal(log.checks, 1);
  assert.equal(updates.get().phase, "current");
  await pass(59 * MINUTE);
  assert.equal(log.checks, 1);
  await pass(MINUTE);
  assert.equal(log.checks, 2);
  updates.schedule(15);
  await pass(15 * MINUTE);
  assert.equal(log.checks, 3);
  updates.stop();
  await pass(60 * MINUTE);
  assert.equal(log.checks, 3);
});

test("never checks by itself when that is off, but does when asked", async (t) => {
  const { updates, log, pass } = setup(t, offline);
  updates.schedule(0);
  updates.start();
  updates.wake();
  await pass(1440 * MINUTE);
  assert.equal(log.checks, 0);
  await updates.check();
  assert.equal(updates.get().phase, "failed");
  await pass(1440 * MINUTE);
  assert.equal(log.checks, 1);
});

test("a failed check is tried three more times, and again after waking", async (t) => {
  const { updates, log, pass } = setup(t, offline);
  updates.schedule(1440);
  updates.start();
  await settle();
  for (const seconds of [30, 60, 120]) await pass(seconds * 1000);
  assert.equal(log.checks, 4);
  await pass(60 * MINUTE);
  assert.equal(log.checks, 4);
  updates.wake();
  await pass(15_000);
  assert.equal(log.checks, 5);
});

test("a ready version stays ready until a newer one is", async (t) => {
  let answer: () => string | null = () => "1.1.0";
  const { updates, log } = setup(t, () => answer());
  await updates.check();
  log.phases.length = 0;
  await updates.check();
  answer = offline;
  await updates.check();
  assert.deepEqual(log.phases, []);
  answer = () => "1.2.0";
  await updates.check();
  assert.deepEqual(log.phases, ["ready 1.2.0"]);
});

test("checks at the same time are one check", async (t) => {
  const { updates, log } = setup(t, () => null);
  await Promise.all([updates.check(), updates.check()]);
  assert.equal(log.checks, 1);
});

test("a repository without releases is not a failure", async (t) => {
  // as electron-updater 6.8 words it for an empty list of releases
  const { updates, log, pass } = setup(t, () => { throw new Error("No published versions on GitHub"); });
  updates.schedule(60);
  updates.start();
  await pass(30 * MINUTE);
  assert.equal(updates.get().phase, "unpublished");
  assert.equal(log.checks, 1);
});

test("without an updater nothing happens, until the user asks", async () => {
  const phases: string[] = [];
  const updates = createUpdates(null, (s) => phases.push(s.phase));
  updates.schedule(15);
  updates.start();
  updates.wake();
  assert.deepEqual(phases, []);
  await updates.check();
  assert.deepEqual(phases, ["unsupported"]);
});
