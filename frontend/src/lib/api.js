import { config } from "../../config.js";
import {
  FormatError,
  normalizeCheck,
  normalizeRecognition,
  normalizeScenario,
  normalizeWords,
} from "./contract.js";
import * as demo from "./demo.js";
import { toWav } from "./wav.js";

export class ApiError extends Error {
  constructor(kind, message, status) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status || null;
  }
}

const state = { mode: "demo" };

export function getMode() {
  return state.mode;
}

export function setMode(mode) {
  state.mode = mode === "live" ? "live" : "demo";
  return state.mode;
}

function url(path) {
  return `${String(config.apiBase || "").replace(/\/+$/, "")}${path}`;
}

async function request(path, { method = "GET", body, timeout = config.timeouts.request } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  let response;
  try {
    response = await fetch(url(path), { method, body, signal: controller.signal });
  } catch (error) {
    if (error && error.name === "AbortError") {
      throw new ApiError("timeout", "The PhoWord server took too long to answer.");
    }
    throw new ApiError("network", "The PhoWord server can't be reached.");
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    throw new ApiError("server", `The PhoWord server answered with error ${response.status}.`, response.status);
  }
  try {
    return await response.json();
  } catch (error) {
    throw new ApiError("format", "The PhoWord server sent an answer that can't be read.");
  }
}

async function shaped(task, normalize) {
  const raw = await task();
  try {
    return normalize(raw);
  } catch (error) {
    if (error instanceof FormatError) {
      throw new ApiError("format", "The PhoWord server sent an answer in an unexpected shape.");
    }
    throw error;
  }
}

export async function probe() {
  try {
    return await shaped(() => request("/words", { timeout: config.timeouts.probe }), normalizeWords);
  } catch (error) {
    return null;
  }
}

export async function resolveMode(preference) {
  if (preference === "demo") {
    setMode("demo");
    return { mode: "demo", words: await demo.words() };
  }
  if (preference === "live") {
    setMode("live");
    return { mode: "live", words: null };
  }
  const words = await probe();
  if (words && words.length) {
    setMode("live");
    return { mode: "live", words };
  }
  setMode("demo");
  return { mode: "demo", words: await demo.words() };
}

export function getWords() {
  if (state.mode === "demo") {
    return shaped(() => demo.words(), normalizeWords);
  }
  return shaped(() => request("/words"), normalizeWords);
}

export function recognize(image) {
  if (state.mode === "demo") {
    return shaped(() => demo.recognize(image), normalizeRecognition);
  }
  const form = new FormData();
  form.append("image", image, image.type === "image/png" ? "photo.png" : "photo.jpg");
  return shaped(
    () => request("/recognize", { method: "POST", body: form, timeout: config.timeouts.recognize }),
    normalizeRecognition
  );
}

export function getScenario(objectKey) {
  if (state.mode === "demo") {
    return shaped(() => demo.scenario(objectKey), normalizeScenario);
  }
  return shaped(() => request(`/scenario?object_name=${encodeURIComponent(objectKey)}`), normalizeScenario);
}

export async function checkAnswer({ expected, audio, text }) {
  if (state.mode === "demo") {
    return shaped(() => demo.check({ expected, audio, text }), normalizeCheck);
  }
  const form = new FormData();
  form.append("expected", expected);
  if (audio) {
    let wav;
    try {
      wav = await toWav(audio.blob);
    } catch (error) {
      throw new ApiError("audio", "The recording couldn't be prepared.");
    }
    form.append("audio", wav, "answer.wav");
  } else {
    form.append("text", text || "");
  }
  return shaped(
    () => request(audio ? "/check-audio" : "/check-text", { method: "POST", body: form, timeout: config.timeouts.check }),
    normalizeCheck
  );
}

export function describeError(error) {
  if (error instanceof ApiError) {
    if (error.kind === "network") {
      return "I can't reach the PhoWord server. Check that it is running, then try again.";
    }
    if (error.kind === "timeout") {
      return "The PhoWord server took too long to answer. Try again.";
    }
    if (error.kind === "audio") {
      return "I couldn't prepare your recording in this browser. Type your answer instead.";
    }
    if (error.kind === "server") {
      return `The PhoWord server had a problem (error ${error.status}). Try again.`;
    }
    return "The PhoWord server sent an answer I couldn't read. Try again.";
  }
  return "Something went wrong. Try again.";
}
