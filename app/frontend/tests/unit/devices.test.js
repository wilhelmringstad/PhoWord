import assert from "node:assert/strict";
import { test } from "node:test";
import { allowedByPage, cameraSupported, describeCameraError, sourceRegion } from "../../src/lib/camera.js";
import { describeMicrophoneError, recordingSupported } from "../../src/lib/recorder.js";
import { pickNorwegian, rankVoice } from "../../src/lib/speech.js";

function rect(left, top, width, height) {
  return { left, top, width, height, right: left + width, bottom: top + height };
}

function video({ width, height, view, mirrored = false }) {
  return {
    videoWidth: width,
    videoHeight: height,
    dataset: { mirrored: mirrored ? "true" : "false" },
    getBoundingClientRect: () => view,
  };
}

function box(view) {
  return { getBoundingClientRect: () => view };
}

function rounded(region) {
  return Object.fromEntries(Object.entries(region).map(([key, value]) => [key, Math.round(value)]));
}

test("the whole camera picture is sent in full mode", () => {
  const region = sourceRegion(video({ width: 1280, height: 720, view: rect(0, 0, 640, 480) }), "full", null);
  assert.deepEqual(region, { x: 0, y: 0, width: 1280, height: 720 });
});

test("frame mode sends what the learner sees", () => {
  const region = sourceRegion(video({ width: 1280, height: 720, view: rect(100, 50, 640, 480) }), "frame", null);
  assert.deepEqual(rounded(region), { x: 160, y: 0, width: 960, height: 720 });
});

test("box mode sends only the dashed box", () => {
  const view = rect(100, 50, 640, 480);
  const guide = rect(100 + 162, 50 + 62, 316, 316);
  const region = sourceRegion(video({ width: 1280, height: 720, view }), "box", box(guide));
  assert.deepEqual(rounded(region), { x: 403, y: 93, width: 474, height: 474 });
});

test("a mirrored preview takes the box from the other side", () => {
  const view = rect(0, 0, 640, 480);
  const guide = rect(40, 80, 200, 200);
  const plain = sourceRegion(video({ width: 640, height: 480, view }), "box", box(guide));
  const flipped = sourceRegion(video({ width: 640, height: 480, view, mirrored: true }), "box", box(guide));
  assert.deepEqual(rounded(plain), { x: 40, y: 80, width: 200, height: 200 });
  assert.deepEqual(rounded(flipped), { x: 400, y: 80, width: 200, height: 200 });
});

test("box mode without a box falls back to the visible picture", () => {
  const region = sourceRegion(video({ width: 640, height: 480, view: rect(0, 0, 320, 320) }), "box", null);
  assert.deepEqual(rounded(region), { x: 80, y: 0, width: 480, height: 480 });
});

test("camera problems are explained with a way forward", () => {
  assert.equal(describeCameraError({ name: "NotAllowedError" }).kind, "denied");
  assert.equal(describeCameraError({ name: "NotFoundError" }).kind, "missing");
  assert.equal(describeCameraError({ name: "NotReadableError" }).kind, "busy");
  assert.equal(describeCameraError(new Error("x")).kind, "error");
  for (const name of ["NotAllowedError", "NotFoundError", "NotReadableError", "Other"]) {
    assert.match(describeCameraError({ name }).message, /upload a photo/i);
  }
});

test("microphone problems point to typing", () => {
  for (const name of ["NotAllowedError", "NotFoundError", "Other"]) {
    assert.match(describeMicrophoneError({ name }), /type your answers/);
  }
});

test("a Norwegian Bokmål voice is preferred", () => {
  const voices = [
    { name: "Samantha", lang: "en-US", localService: true },
    { name: "Nora", lang: "nb-NO", localService: true },
    { name: "Google norsk", lang: "no-NO", localService: false },
    { name: "Nynorsk", lang: "nn-NO", localService: true },
  ];
  assert.equal(pickNorwegian(voices).name, "Nora");
  assert.equal(pickNorwegian(voices.slice(2)).name, "Google norsk");
  assert.equal(pickNorwegian([voices[0]]), null);
  assert.equal(pickNorwegian([]), null);
  assert.equal(rankVoice({ name: "Nora", lang: "nb_NO", localService: true }) > 0, true);
  assert.equal(rankVoice({ name: "Alice", lang: "it-IT" }), 0);
});

test("camera and microphone are not offered when the surrounding page blocks them", () => {
  const before = { document: globalThis.document, navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator"), recorder: globalThis.MediaRecorder };
  const blocked = [];
  try {
    Object.defineProperty(globalThis, "navigator", { value: { mediaDevices: { getUserMedia() {} } }, configurable: true });
    globalThis.MediaRecorder = function MediaRecorder() {};
    assert.equal(allowedByPage("camera"), true);
    assert.equal(cameraSupported(), true);
    assert.equal(recordingSupported(), true);

    globalThis.document = {
      featurePolicy: {
        allowsFeature(feature) {
          return !blocked.includes(feature);
        },
      },
    };
    blocked.push("camera");
    assert.equal(cameraSupported(), false);
    assert.equal(recordingSupported(), true);
    blocked.push("microphone");
    assert.equal(recordingSupported(), false);

    globalThis.document = {
      featurePolicy: {
        allowsFeature() {
          throw new Error("unknown feature");
        },
      },
    };
    assert.equal(cameraSupported(), true);
  } finally {
    if (before.document === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = before.document;
    }
    if (before.navigator) {
      Object.defineProperty(globalThis, "navigator", before.navigator);
    } else {
      delete globalThis.navigator;
    }
    if (before.recorder === undefined) {
      delete globalThis.MediaRecorder;
    } else {
      globalThis.MediaRecorder = before.recorder;
    }
  }
});
