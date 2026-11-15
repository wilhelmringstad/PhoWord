import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { config } from "../../config.js";
import {
  ApiError,
  checkAnswer,
  describeError,
  getMode,
  getScenario,
  getWords,
  recognize,
  resolveMode,
  setMode,
} from "../../src/lib/api.js";
import { SAMPLE_WORDS, reset as resetDemo } from "../../src/lib/demo.js";

const realFetch = globalThis.fetch;
let calls = [];

function answer(body, status = 200) {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function serve(handler) {
  globalThis.fetch = async (address, options = {}) => {
    calls.push({ address, options });
    return handler(address, options);
  };
}

const recognition = {
  ...SAMPLE_WORDS[0],
  confidence: 0.92,
  sure: true,
  alternatives: [{ object: "apple", norwegian: "et eple", confidence: 0.05 }],
};

beforeEach(() => {
  calls = [];
  resetDemo();
  setMode("live");
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

test("a photo is sent as multipart form data in the field image", async () => {
  serve(() => answer(recognition));
  const photo = new Blob([new Uint8Array([255, 216, 255, 224])], { type: "image/jpeg" });
  const result = await recognize(photo);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].address, "/recognize");
  assert.equal(calls[0].options.method, "POST");
  const form = calls[0].options.body;
  assert.ok(form instanceof FormData);
  assert.deepEqual([...form.keys()], ["image"]);
  assert.equal(form.get("image").name, "photo.jpg");
  assert.equal(form.get("image").type, "image/jpeg");
  assert.equal(form.get("image").size, 4);
  assert.equal(calls[0].options.headers, undefined);
  assert.equal(result.object, "banana");
  assert.equal(result.confidence, 0.92);
  assert.equal(result.alternatives[0].object, "apple");
});

test("a PNG photo keeps its type", async () => {
  serve(() => answer(recognition));
  await recognize(new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }));
  assert.equal(calls[0].options.body.get("image").name, "photo.png");
});

test("the word list and the scene use the agreed addresses", async () => {
  serve((address) =>
    address === "/words"
      ? answer(SAMPLE_WORDS)
      : answer({ steps: [{ cashier: "Hei!", cashier_english: "Hi!", expected: "Hei!", expected_english: "Hi!" }] })
  );
  const words = await getWords();
  assert.equal(words.length, 5);
  const scene = await getScenario("energy_drink");
  assert.equal(scene.steps.length, 1);
  assert.deepEqual(
    calls.map((call) => [call.address, call.options.method]),
    [
      ["/words", "GET"],
      ["/scenario?object_name=energy_drink", "GET"],
    ]
  );
});

test("a typed answer is sent as expected and text", async () => {
  serve(() => answer({ heard: "nei takk", correct: true, wrong_words: [], feedback: "Riktig! Well done." }));
  const result = await checkAnswer({ expected: "Nei takk.", text: "nei takk" });
  const form = calls[0].options.body;
  assert.equal(calls[0].address, "/check-text");
  assert.equal(calls[0].options.method, "POST");
  assert.deepEqual([...form.keys()].sort(), ["expected", "text"]);
  assert.equal(form.get("expected"), "Nei takk.");
  assert.equal(form.get("text"), "nei takk");
  assert.equal(result.correct, true);
});

test("a spoken answer is sent as expected and audio", async () => {
  serve(() => answer({ heard: "jeg vil gjerne kjøpe en bana", correct: false, wrong_words: ["banan"], feedback: "Almost! Check this word: banan" }));
  const clip = { blob: new Blob([new Uint8Array(64)], { type: "audio/wav" }), extension: "wav" };
  const result = await checkAnswer({ expected: "Jeg vil gjerne kjøpe en banan.", audio: clip });
  const form = calls[0].options.body;
  assert.equal(calls[0].address, "/check-audio");
  assert.deepEqual([...form.keys()].sort(), ["audio", "expected"]);
  assert.equal(form.get("audio").name, "answer.wav");
  assert.equal(form.get("audio").size, 64);
  assert.deepEqual(result.wrong_words, ["banan"]);
  assert.equal(result.feedback, "Almost! Check this word: banan");
});

test("a server error is reported and never replaced by a sample answer", async () => {
  serve(() => answer({ detail: "boom" }, 500));
  await assert.rejects(recognize(new Blob(["x"], { type: "image/jpeg" })), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.kind, "server");
    assert.equal(error.status, 500);
    assert.match(describeError(error), /error 500/);
    return true;
  });
  await assert.rejects(getScenario("banana"), ApiError);
  await assert.rejects(checkAnswer({ expected: "Hei!", text: "hei" }), ApiError);
  await assert.rejects(getWords(), ApiError);
});

test("an unreachable server is reported as such", async () => {
  serve(() => {
    throw new TypeError("Failed to fetch");
  });
  await assert.rejects(recognize(new Blob(["x"], { type: "image/jpeg" })), (error) => {
    assert.equal(error.kind, "network");
    assert.match(describeError(error), /can't reach the PhoWord server/);
    return true;
  });
});

test("a slow server times out", async () => {
  const before = config.timeouts.request;
  config.timeouts.request = 30;
  serve(
    (address, options) =>
      new Promise((resolve, reject) => {
        options.signal.addEventListener("abort", () => {
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        });
      })
  );
  try {
    await assert.rejects(getWords(), (error) => {
      assert.equal(error.kind, "timeout");
      assert.match(describeError(error), /too long/);
      return true;
    });
  } finally {
    config.timeouts.request = before;
  }
});

test("an answer in the wrong shape is refused", async () => {
  serve(() => answer({ unexpected: true }));
  await assert.rejects(recognize(new Blob(["x"], { type: "image/jpeg" })), (error) => error.kind === "format");
  await assert.rejects(getScenario("banana"), (error) => error.kind === "format");
  await assert.rejects(checkAnswer({ expected: "Hei!", text: "hei" }), (error) => error.kind === "format");
  serve(() => answer("<html>not json</html>"));
  await assert.rejects(getWords(), (error) => {
    assert.equal(error.kind, "format");
    assert.match(describeError(error), /couldn't read/);
    return true;
  });
});

test("automatic mode uses the server when it answers", async () => {
  serve(() => answer(SAMPLE_WORDS));
  const result = await resolveMode("auto");
  assert.equal(result.mode, "live");
  assert.equal(result.words.length, 5);
  assert.equal(getMode(), "live");
  assert.equal(calls[0].address, "/words");
});

test("automatic mode falls back to demo answers when the server is silent", async () => {
  serve(() => answer("Not found", 404));
  const result = await resolveMode("auto");
  assert.equal(result.mode, "demo");
  assert.equal(getMode(), "demo");
  assert.equal(result.words.length, 5);
});

test("server-only mode never falls back", async () => {
  serve(() => answer("Not found", 404));
  const result = await resolveMode("live");
  assert.equal(result.mode, "live");
  assert.equal(result.words, null);
  assert.equal(getMode(), "live");
  await assert.rejects(getWords(), ApiError);
});

test("demo mode answers in the agreed format without calling the server", async () => {
  serve(() => {
    throw new Error("the server must not be called in demo mode");
  });
  const result = await resolveMode("demo");
  assert.equal(result.mode, "demo");
  const words = await getWords();
  assert.equal(words.length, 5);
  const first = await recognize(new Blob(["x"], { type: "image/jpeg" }));
  assert.equal(first.object, "banana");
  assert.equal(first.sure, true);
  assert.ok(first.confidence > 0.6 && first.confidence <= 1);
  assert.equal(first.alternatives.length, 2);
  const second = await recognize(new Blob(["x"], { type: "image/jpeg" }));
  assert.equal(second.object, "apple");
  const scene = await getScenario("banana");
  assert.equal(scene.steps.length, 4);
  assert.equal(scene.steps[1].expected, "Jeg vil gjerne kjøpe en banan.");
  const right = await checkAnswer({ expected: "Nei takk.", text: "nei takk" });
  assert.equal(right.correct, true);
  const wrong = await checkAnswer({ expected: "Jeg vil gjerne kjøpe en banan.", text: "jeg vil gjerne kjøpe en bana" });
  assert.equal(wrong.correct, false);
  assert.deepEqual(wrong.wrong_words, ["banan"]);
  assert.equal(calls.length, 0);
});

test("the API base address can be changed in one place", async () => {
  const before = config.apiBase;
  config.apiBase = "http://localhost:8000/";
  serve(() => answer(SAMPLE_WORDS));
  try {
    await getWords();
    assert.equal(calls[0].address, "http://localhost:8000/words");
  } finally {
    config.apiBase = before;
  }
});

test("a WAV file has the header the speech model reads", async () => {
  const { encodeWav } = await import("../../src/lib/wav.js");
  const wav = encodeWav(new Float32Array([0, 0.5, -0.5, 1]), 16000);
  const view = new DataView(await wav.arrayBuffer());
  const ascii = (start) => String.fromCharCode(...new Uint8Array(view.buffer, start, 4));
  assert.equal(wav.type, "audio/wav");
  assert.equal(view.byteLength, 52);
  assert.deepEqual([ascii(0), ascii(8), ascii(12), ascii(36)], ["RIFF", "WAVE", "fmt ", "data"]);
  assert.deepEqual([view.getUint16(20, true), view.getUint16(22, true), view.getUint32(24, true), view.getUint16(34, true)], [1, 1, 16000, 16]);
  assert.deepEqual([view.getInt16(44, true), view.getInt16(46, true), view.getInt16(48, true), view.getInt16(50, true)], [0, 16383, -16384, 32767]);
});
