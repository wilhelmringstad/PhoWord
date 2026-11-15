import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

const memory = new Map();
globalThis.localStorage = {
  getItem: (key) => (memory.has(key) ? memory.get(key) : null),
  setItem: (key, value) => memory.set(key, String(value)),
  removeItem: (key) => memory.delete(key),
};

const { setDateOverride } = await import("../../src/lib/clock.js");
const { SAMPLE_WORDS } = await import("../../src/lib/demo.js");
const store = await import("../../src/lib/store.js");

const [banana, apple] = SAMPLE_WORDS;

function saved() {
  return JSON.parse(memory.get("phoword.v1"));
}

beforeEach(() => {
  memory.clear();
  setDateOverride("2026-11-13");
  store.syncFromStorage();
});

test("a saved word is written to the browser storage", () => {
  const result = store.saveWord(banana, "camera");
  assert.equal(result.added, true);
  assert.equal(saved().words.length, 1);
  assert.equal(saved().words[0].id, "banana");
  assert.equal(saved().words[0].norwegian, "en banan");
  assert.equal(saved().days["2026-11-13"].collect, true);
});

test("saved words come back after a reload", () => {
  store.saveWord(banana, "camera");
  store.saveWord(apple, "upload");
  const stored = memory.get("phoword.v1");
  memory.clear();
  store.syncFromStorage();
  assert.equal(store.store.get().words.length, 0);
  memory.set("phoword.v1", stored);
  store.syncFromStorage();
  assert.deepEqual(
    store.store.get().words.map((entry) => entry.id),
    ["apple", "banana"]
  );
});

test("the same word is never stored twice", () => {
  store.saveWord(banana, "camera");
  const again = store.saveWord({ ...banana }, "upload");
  assert.equal(again.added, false);
  assert.equal(store.store.get().words.length, 1);
  assert.equal(store.store.get().visit.saved, 1);
});

test("two finished sessions on one day count as one streak day", () => {
  const first = store.completePractice("scene");
  assert.deepEqual(first, { firstToday: true, streak: 1 });
  const second = store.completePractice("quiz");
  assert.deepEqual(second, { firstToday: false, streak: 1 });
  const third = store.completePractice("scene");
  assert.deepEqual(third, { firstToday: false, streak: 1 });
  const info = store.streakInfo(store.store.get());
  assert.equal(info.current, 1);
  assert.equal(info.best, 1);
  assert.equal(info.doneToday, true);
  assert.equal(Object.keys(saved().days).length, 1);
  assert.equal(saved().stats.scenes, 2);
  assert.equal(saved().stats.quizzes, 1);
});

test("the streak grows on the next day and restarts after a gap", () => {
  store.completePractice("scene");
  setDateOverride("2026-11-14");
  assert.equal(store.streakInfo(store.store.get()).current, 1);
  assert.equal(store.streakInfo(store.store.get()).doneToday, false);
  assert.equal(store.streakInfo(store.store.get()).atRisk, true);
  assert.deepEqual(store.completePractice("scene"), { firstToday: true, streak: 2 });
  setDateOverride("2026-11-15");
  assert.deepEqual(store.completePractice("quiz"), { firstToday: true, streak: 3 });
  setDateOverride("2026-11-17");
  assert.equal(store.streakInfo(store.store.get()).current, 0);
  assert.equal(store.streakInfo(store.store.get()).atRisk, false);
  assert.deepEqual(store.completePractice("scene"), { firstToday: true, streak: 1 });
  assert.equal(store.streakInfo(store.store.get()).best, 3);
});

test("today's status follows the three steps", () => {
  assert.deepEqual(store.todayStatus(store.store.get()), { collect: false, practise: false, talk: false });
  store.saveWord(banana, "camera");
  store.completePractice("scene");
  store.completeTalk();
  assert.deepEqual(store.todayStatus(store.store.get()), { collect: true, practise: true, talk: true });
  setDateOverride("2026-11-14");
  assert.deepEqual(store.todayStatus(store.store.get()), { collect: false, practise: false, talk: false });
});

test("a correct answer marks the word as learned", () => {
  store.saveWord(banana, "camera");
  store.saveWord(apple, "camera");
  assert.equal(store.learnedCount(store.store.get()), 0);
  store.wordCorrect("banana");
  assert.equal(store.learnedCount(store.store.get()), 1);
  assert.equal(saved().words.find((entry) => entry.id === "banana").correct, 1);
});

test("removing a word clears every pointer to it", () => {
  store.saveWord(banana, "camera");
  store.startSession();
  store.updateSession({ wordId: "banana" });
  store.setResume({ kind: "shop", wordId: "banana", step: 1, total: 4 });
  store.setLastWord("banana");
  store.removeWord("banana");
  const state = store.store.get();
  assert.equal(state.words.length, 0);
  assert.equal(state.resume, null);
  assert.equal(state.lastWordId, null);
  assert.equal(state.session.wordId, null);
});

test("a guided session belongs to the day it started", () => {
  store.startSession();
  assert.equal(store.activeSession(store.store.get()).step, "collect");
  store.updateSession({ step: "practise", paused: true });
  assert.equal(store.activeSession(store.store.get()).paused, true);
  setDateOverride("2026-11-14");
  assert.equal(store.activeSession(store.store.get()), null);
  setDateOverride("2026-11-13");
  store.finishSession();
  assert.equal(store.activeSession(store.store.get()), null);
  assert.equal(store.store.get().stats.sessions, 1);
});

test("starting fresh clears the learner but keeps settings and a count-only log", () => {
  store.setSetting("mode", "live");
  store.saveWord(banana, "camera");
  store.completePractice("scene");
  store.count({ photos: 2 });
  store.startNewVisitor();
  const state = store.store.get();
  assert.equal(state.words.length, 0);
  assert.deepEqual(state.days, {});
  assert.equal(state.settings.mode, "live");
  assert.equal(state.visitLog.length, 1);
  assert.equal(state.visitLog[0].photos, 2);
  assert.equal(state.visitLog[0].saved, 1);
  assert.equal(state.visitLog[0].words, "banana");
  store.startNewVisitor();
  assert.equal(store.store.get().visitLog.length, 1);
  store.clearVisitLog();
  assert.equal(store.store.get().visitLog.length, 0);
});

test("broken stored data starts the app clean", () => {
  memory.set("phoword.v1", "{not json");
  store.syncFromStorage();
  assert.deepEqual(store.store.get().words, []);
  memory.set("phoword.v1", JSON.stringify({ words: "oops", days: null, stats: null }));
  store.syncFromStorage();
  assert.deepEqual(store.store.get().words, []);
  assert.deepEqual(store.store.get().days, {});
  assert.equal(store.store.get().stats.scenes, 0);
});
