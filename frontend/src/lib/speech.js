const state = {
  voice: null,
  loaded: false,
  current: null,
  primed: false,
};

const listeners = new Set();

function synth() {
  return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
}

export function rankVoice(voice) {
  const lang = String(voice.lang || "").toLowerCase().replace("_", "-");
  let score = 0;
  if (lang.startsWith("nb")) {
    score = 3;
  } else if (lang.startsWith("no")) {
    score = 2;
  } else if (lang.startsWith("nn")) {
    score = 1;
  }
  if (score && voice.localService) {
    score += 0.5;
  }
  if (score && /enhanced|premium|natural/i.test(String(voice.name || ""))) {
    score += 0.25;
  }
  return score;
}

export function pickNorwegian(voices) {
  const sorted = [...voices].filter((voice) => rankVoice(voice) > 0).sort((a, b) => rankVoice(b) - rankVoice(a));
  return sorted[0] || null;
}

export function voiceInfo() {
  return {
    supported: Boolean(synth()),
    loaded: state.loaded,
    available: Boolean(state.voice),
    name: state.voice ? state.voice.name : "",
    language: state.voice ? state.voice.lang : "",
  };
}

function refresh(markLoaded) {
  const engine = synth();
  const voices = engine ? engine.getVoices() : [];
  state.voice = pickNorwegian(voices);
  if (markLoaded || voices.length) {
    state.loaded = true;
  }
  const info = voiceInfo();
  listeners.forEach((listener) => listener(info));
}

export function watchVoice(listener) {
  listeners.add(listener);
  const engine = synth();
  if (!engine) {
    refresh(true);
    return;
  }
  refresh(false);
  const onChange = () => refresh(true);
  if (typeof engine.addEventListener === "function") {
    engine.addEventListener("voiceschanged", onChange);
  } else {
    engine.onvoiceschanged = onChange;
  }
  setTimeout(() => refresh(true), 1500);
}

export function primeSpeech() {
  const engine = synth();
  if (!engine || state.primed) {
    return;
  }
  state.primed = true;
  if (engine.speaking || engine.pending) {
    return;
  }
  try {
    const silent = new SpeechSynthesisUtterance(" ");
    silent.volume = 0;
    if (state.voice) {
      silent.voice = state.voice;
      silent.lang = state.voice.lang || "nb-NO";
    }
    engine.speak(silent);
  } catch (error) {
    return;
  }
}

export function stopSpeaking() {
  const engine = synth();
  state.current = null;
  if (engine && (engine.speaking || engine.pending)) {
    engine.cancel();
  }
}

export function speak(text, handlers = {}) {
  const engine = synth();
  const voice = state.voice;
  if (!engine || !voice || !text) {
    return false;
  }
  stopSpeaking();
  const utterance = new SpeechSynthesisUtterance(String(text));
  utterance.voice = voice;
  utterance.lang = voice.lang || "nb-NO";
  utterance.rate = handlers.rate || 0.9;
  let ended = false;
  const finish = () => {
    if (ended) {
      return;
    }
    ended = true;
    if (state.current === utterance) {
      state.current = null;
    }
    if (handlers.onEnd) {
      handlers.onEnd();
    }
  };
  utterance.onstart = () => handlers.onStart && handlers.onStart();
  utterance.onend = finish;
  utterance.onerror = finish;
  state.current = utterance;
  state.primed = true;
  if (engine.paused) {
    engine.resume();
  }
  engine.speak(utterance);
  return true;
}
