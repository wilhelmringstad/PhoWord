import { now, todayKey } from "./clock.js";
import { bestStreak, currentStreak, practisedToday, streakAtRisk, weekStrip } from "./streak.js";
import { isLearned, markCorrect, upsertWord } from "./words.js";

const STORAGE_KEY = "phoword.v1";

function blankVisit() {
  return {
    startedAt: null,
    photos: 0,
    unsure: 0,
    corrections: 0,
    saved: 0,
    scenesStarted: 0,
    scenesFinished: 0,
    spoken: 0,
    typed: 0,
    correct: 0,
    quizzes: 0,
    quizCorrect: 0,
    quizTotal: 0,
    talks: 0,
    sessions: 0,
  };
}

function blankState() {
  return {
    version: 1,
    words: [],
    days: {},
    stats: { scenes: 0, quizzes: 0, talks: 0, sessions: 0 },
    session: null,
    resume: null,
    lastWordId: null,
    settings: { mode: null, testDate: null, buddyName: "" },
    visit: blankVisit(),
    visitLog: [],
  };
}

function storage() {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch (error) {
    return null;
  }
}

function read() {
  const area = storage();
  if (!area) {
    return blankState();
  }
  try {
    const raw = area.getItem(STORAGE_KEY);
    if (!raw) {
      return blankState();
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return blankState();
    }
    const base = blankState();
    return {
      ...base,
      ...parsed,
      words: Array.isArray(parsed.words) ? parsed.words : [],
      days: parsed.days && typeof parsed.days === "object" ? parsed.days : {},
      stats: { ...base.stats, ...(parsed.stats || {}) },
      settings: { ...base.settings, ...(parsed.settings || {}) },
      visit: { ...base.visit, ...(parsed.visit || {}) },
      visitLog: Array.isArray(parsed.visitLog) ? parsed.visitLog : [],
    };
  } catch (error) {
    return blankState();
  }
}

function write(state) {
  const area = storage();
  if (!area) {
    return;
  }
  try {
    area.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    return;
  }
}

export function createStore(initial, onChange) {
  let state = initial;
  const listeners = new Set();
  return {
    get() {
      return state;
    },
    set(update) {
      const next = typeof update === "function" ? update(state) : update;
      if (next === state) {
        return state;
      }
      state = next;
      if (onChange) {
        onChange(state);
      }
      listeners.forEach((listener) => listener(state));
      return state;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const store = createStore(read(), write);

export const runtime = createStore({
  ready: false,
  connecting: false,
  mode: "live",
  preference: "live",
  knownWords: [],
  serverProblem: null,
  voice: { supported: false, loaded: false, available: false, name: "", language: "" },
  toasts: [],
  settingsOpen: false,
});

export function syncFromStorage() {
  store.set(read());
}

function patchDay(state, patch) {
  const key = todayKey();
  const day = { collect: false, practise: false, talk: false, ...(state.days[key] || {}), ...patch };
  return { ...state.days, [key]: day };
}

function counted(state, changes) {
  const visit = { ...state.visit };
  if (!visit.startedAt) {
    visit.startedAt = now().toISOString();
  }
  Object.keys(changes).forEach((key) => {
    visit[key] = (visit[key] || 0) + changes[key];
  });
  return visit;
}

export function count(changes) {
  store.set((state) => ({ ...state, visit: counted(state, changes) }));
}

export function saveWord(word, source) {
  const before = store.get();
  const result = upsertWord(before.words, word, source, now().toISOString());
  store.set({
    ...before,
    words: result.words,
    days: patchDay(before, { collect: true }),
    visit: result.added ? counted(before, { saved: 1 }) : before.visit,
  });
  return result;
}

export function markCollected() {
  store.set((state) => ({ ...state, days: patchDay(state, { collect: true }) }));
}

export function removeWord(id) {
  store.set((state) => ({
    ...state,
    words: state.words.filter((entry) => entry.id !== id),
    resume: state.resume && state.resume.wordId === id ? null : state.resume,
    lastWordId: state.lastWordId === id ? null : state.lastWordId,
    session: state.session && state.session.wordId === id ? { ...state.session, wordId: null } : state.session,
  }));
}

export function wordCorrect(id) {
  store.set((state) => ({ ...state, words: markCorrect(state.words, id, now().toISOString()) }));
}

export function completePractice(kind) {
  const before = store.get();
  const key = todayKey();
  const firstToday = !practisedToday(before.days, key);
  const counter = kind === "quiz" ? "quizzes" : "scenes";
  const next = store.set({
    ...before,
    days: patchDay(before, { practise: true }),
    stats: { ...before.stats, [counter]: (before.stats[counter] || 0) + 1 },
  });
  return { firstToday, streak: currentStreak(next.days, key) };
}

export function completeTalk() {
  store.set((state) => ({
    ...state,
    days: patchDay(state, { talk: true }),
    stats: { ...state.stats, talks: (state.stats.talks || 0) + 1 },
    visit: counted(state, { talks: 1 }),
  }));
}

export function startSession() {
  store.set((state) => ({
    ...state,
    session: { day: todayKey(), step: "collect", wordId: null, paused: false },
  }));
}

export function updateSession(patch) {
  store.set((state) => (state.session ? { ...state, session: { ...state.session, ...patch } } : state));
}

export function finishSession() {
  store.set((state) => ({
    ...state,
    session: null,
    stats: { ...state.stats, sessions: (state.stats.sessions || 0) + 1 },
    visit: counted(state, { sessions: 1 }),
  }));
}

export function endSession() {
  store.set((state) => ({ ...state, session: null }));
}

export function setResume(resume) {
  store.set((state) => ({ ...state, resume }));
}

export function setLastWord(id) {
  store.set((state) => (state.lastWordId === id ? state : { ...state, lastWordId: id }));
}

export function setSetting(key, value) {
  store.set((state) => ({ ...state, settings: { ...state.settings, [key]: value } }));
}

function visitHasActivity(visit) {
  return Boolean(visit && visit.startedAt);
}

export function startNewVisitor() {
  store.set((state) => {
    const fresh = blankState();
    const visitLog = visitHasActivity(state.visit)
      ? [
          ...state.visitLog,
          {
            ...state.visit,
            endedAt: now().toISOString(),
            mode: runtime.get().mode,
            words: state.words.map((entry) => entry.object || entry.norwegian).join(" | "),
            learned: state.words.filter(isLearned).length,
          },
        ]
      : state.visitLog;
    return { ...fresh, settings: state.settings, visitLog };
  });
}

export function clearVisitLog() {
  store.set((state) => ({ ...state, visitLog: [] }));
}

export function activeSession(state) {
  const session = state.session;
  return session && session.day === todayKey() ? session : null;
}

export function todayStatus(state) {
  const key = todayKey();
  const day = state.days[key] || {};
  return { collect: Boolean(day.collect), practise: Boolean(day.practise), talk: Boolean(day.talk) };
}

export function streakInfo(state) {
  const key = todayKey();
  return {
    current: currentStreak(state.days, key),
    best: bestStreak(state.days),
    doneToday: practisedToday(state.days, key),
    atRisk: streakAtRisk(state.days, key),
    week: weekStrip(state.days, key),
  };
}

export function learnedCount(state) {
  return state.words.filter(isLearned).length;
}

export function pushToast(text, tone) {
  const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  runtime.set((state) => ({ ...state, toasts: [...state.toasts.slice(-2), { id, text, tone: tone || "plain" }] }));
  setTimeout(() => dismissToast(id), 4600);
  return id;
}

export function dismissToast(id) {
  runtime.set((state) => ({ ...state, toasts: state.toasts.filter((toast) => toast.id !== id) }));
}

export function openSettings(open) {
  runtime.set((state) => ({ ...state, settingsOpen: Boolean(open) }));
}
