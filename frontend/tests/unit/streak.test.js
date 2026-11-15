import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addDays,
  bestStreak,
  currentStreak,
  dayKey,
  parseDayKey,
  practisedToday,
  recentDays,
  streakAtRisk,
  weekStrip,
} from "../../src/lib/streak.js";

const done = { collect: true, practise: true, talk: false };

function days(...keys) {
  return Object.fromEntries(keys.map((key) => [key, done]));
}

test("day keys follow the local calendar", () => {
  assert.equal(dayKey(new Date(2026, 10, 13, 23, 59)), "2026-11-13");
  assert.equal(dayKey(new Date(2026, 0, 5, 0, 1)), "2026-01-05");
  assert.equal(dayKey(parseDayKey("2026-11-13")), "2026-11-13");
});

test("adding days crosses months, years and clock changes", () => {
  assert.equal(addDays("2026-11-30", 1), "2026-12-01");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(addDays("2026-03-28", 1), "2026-03-29");
  assert.equal(addDays("2026-03-29", 1), "2026-03-30");
  assert.equal(addDays("2026-10-25", 1), "2026-10-26");
});

test("no practice gives no streak", () => {
  assert.equal(currentStreak({}, "2026-11-13"), 0);
  assert.equal(bestStreak({}), 0);
  assert.equal(practisedToday({}, "2026-11-13"), false);
});

test("a day only counts when practice is finished", () => {
  const onlyCollected = { "2026-11-13": { collect: true, practise: false, talk: true } };
  assert.equal(currentStreak(onlyCollected, "2026-11-13"), 0);
  assert.equal(practisedToday(onlyCollected, "2026-11-13"), false);
});

test("consecutive days build the streak", () => {
  const log = days("2026-11-11", "2026-11-12", "2026-11-13");
  assert.equal(currentStreak(log, "2026-11-13"), 3);
  assert.equal(bestStreak(log), 3);
});

test("yesterday keeps the streak alive until today ends", () => {
  const log = days("2026-11-11", "2026-11-12");
  assert.equal(currentStreak(log, "2026-11-13"), 2);
  assert.equal(streakAtRisk(log, "2026-11-13"), true);
  assert.equal(streakAtRisk(days("2026-11-13"), "2026-11-13"), false);
});

test("a missed day starts the streak again", () => {
  const log = days("2026-11-09", "2026-11-10", "2026-11-11", "2026-11-13");
  assert.equal(currentStreak(log, "2026-11-13"), 1);
  assert.equal(bestStreak(log), 3);
  assert.equal(currentStreak(days("2026-11-10", "2026-11-11"), "2026-11-13"), 0);
});

test("streaks run across a month change", () => {
  const log = days("2026-10-30", "2026-10-31", "2026-11-01", "2026-11-02");
  assert.equal(currentStreak(log, "2026-11-02"), 4);
});

test("the week strip starts on Monday and marks today", () => {
  const week = weekStrip(days("2026-11-11", "2026-11-12"), "2026-11-13");
  assert.deepEqual(
    week.map((day) => day.label),
    ["man", "tir", "ons", "tor", "fre", "lør", "søn"]
  );
  assert.equal(week[0].key, "2026-11-09");
  assert.equal(week[6].key, "2026-11-15");
  assert.deepEqual(
    week.map((day) => day.done),
    [false, false, true, true, false, false, false]
  );
  assert.equal(week[4].isToday, true);
  assert.equal(week[5].isFuture, true);
  assert.equal(week[3].isFuture, false);
});

test("a Sunday belongs to the week that started the Monday before", () => {
  const week = weekStrip({}, "2026-11-15");
  assert.equal(week[0].key, "2026-11-09");
  assert.equal(week[6].isToday, true);
});

test("recent days end today", () => {
  const list = recentDays(days("2026-11-12"), "2026-11-13", 14);
  assert.equal(list.length, 14);
  assert.equal(list[13].key, "2026-11-13");
  assert.equal(list[13].isToday, true);
  assert.equal(list[12].done, true);
  assert.equal(list[0].key, "2026-10-31");
  assert.equal(list[0].dayOfMonth, 31);
});
