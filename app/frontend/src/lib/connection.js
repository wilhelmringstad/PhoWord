import { ApiError, describeError, getWords } from "./api.js";
import { pushToast, runtime } from "./store.js";
import { primeSpeech, watchVoice } from "./speech.js";

const RECHECK_PAUSE = 5000;

let lastRecheck = 0;

export async function connect() {
  runtime.set((state) => ({ ...state, connecting: true }));
  let words = [];
  let problem = null;
  try {
    words = await getWords();
  } catch (error) {
    const missing = error instanceof ApiError && error.kind === "server" && error.status === 404;
    problem = missing ? "No PhoWord server answers at this address. Start the server and try again." : describeError(error);
  }
  runtime.set((state) => ({
    ...state,
    ready: true,
    connecting: false,
    knownWords: words,
    serverProblem: problem,
  }));
  return !problem;
}

export async function recheckServer() {
  const run = runtime.get();
  if (!run.ready || run.connecting || !run.serverProblem) {
    return false;
  }
  const stamp = Date.now();
  if (stamp - lastRecheck < RECHECK_PAUSE) {
    return false;
  }
  lastRecheck = stamp;
  const connected = await connect();
  if (connected) {
    pushToast("Connected to the PhoWord server.", "good");
  }
  return connected;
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

export function startVoice() {
  watchVoice((voice) => runtime.set((state) => ({ ...state, voice })));
  if (window.matchMedia("(pointer: coarse)").matches) {
    window.addEventListener("click", primeSpeech, { capture: true, once: true });
  }
}
