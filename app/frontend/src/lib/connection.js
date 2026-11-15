import { config } from "../../config.js";
import { ApiError, describeError, getWords, probe, resolveMode, setMode } from "./api.js";
import { setDateOverride } from "./clock.js";
import { pushToast, runtime, store } from "./store.js";
import { primeSpeech, watchVoice } from "./speech.js";

const CHOICES = ["auto", "live", "demo"];
const RECHECK_PAUSE = 5000;

let lastRecheck = 0;

export function modePreference() {
  return CHOICES.includes(config.mode) ? config.mode : "live";
}

export async function connect() {
  const preference = modePreference();
  runtime.set((state) => ({ ...state, connecting: true, preference }));
  const result = await resolveMode(preference);
  let words = result.words;
  let problem = null;
  if (!words) {
    try {
      words = await getWords();
    } catch (error) {
      words = [];
      const missing = error instanceof ApiError && error.kind === "server" && error.status === 404;
      problem = missing ? "No PhoWord server answers at this address. Start the server and try again." : describeError(error);
    }
  }
  runtime.set((state) => ({
    ...state,
    ready: true,
    connecting: false,
    mode: result.mode,
    preference,
    knownWords: words,
    serverProblem: problem,
  }));
  return result.mode;
}

export async function recheckServer() {
  const run = runtime.get();
  if (!run.ready || run.connecting) {
    return false;
  }
  const offline = Boolean(run.serverProblem);
  const waiting = run.preference === "auto" && run.mode === "demo";
  if (!offline && !waiting) {
    return false;
  }
  const stamp = Date.now();
  if (stamp - lastRecheck < RECHECK_PAUSE) {
    return false;
  }
  lastRecheck = stamp;
  if (offline) {
    await connect();
    if (runtime.get().serverProblem) {
      return false;
    }
  } else {
    const words = await probe();
    if (!words || !words.length) {
      return false;
    }
    setMode("live");
    runtime.set((state) => ({ ...state, mode: "live", knownWords: words, serverProblem: null }));
  }
  pushToast("Connected to the PhoWord server.", "good");
  return true;
}

export function watchServer() {
  const check = () => {
    if (!document.hidden) {
      recheckServer();
    }
  };
  window.addEventListener("focus", check);
  window.addEventListener("online", check);
  document.addEventListener("visibilitychange", check);
}

export function applyTestDate() {
  setDateOverride(store.get().settings.testDate);
}

export function startVoice() {
  watchVoice((voice) => runtime.set((state) => ({ ...state, voice })));
  if (window.matchMedia("(pointer: coarse)").matches) {
    window.addEventListener("click", primeSpeech, { capture: true, once: true });
  }
}
