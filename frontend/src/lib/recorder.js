import { allowedByPage } from "./camera.js";

const FORMATS = [
  { mimeType: "audio/webm;codecs=opus", extension: "webm" },
  { mimeType: "audio/webm", extension: "webm" },
  { mimeType: "audio/mp4", extension: "mp4" },
  { mimeType: "audio/ogg;codecs=opus", extension: "ogg" },
];

export function recordingSupported() {
  return Boolean(
    typeof navigator !== "undefined" &&
      navigator.mediaDevices &&
      navigator.mediaDevices.getUserMedia &&
      typeof MediaRecorder !== "undefined" &&
      allowedByPage("microphone")
  );
}

export function openMicrophone() {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
    video: false,
  });
}

export function stopMicrophone(stream) {
  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
  }
}

export function describeMicrophoneError(error) {
  const name = error && error.name ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "The microphone is blocked for this page, so you can type your answers instead.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "No microphone was found, so you can type your answers instead.";
  }
  return "The microphone couldn't start, so you can type your answers instead.";
}

function pickFormat() {
  for (const format of FORMATS) {
    if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(format.mimeType)) {
      return format;
    }
  }
  return { mimeType: "", extension: "webm" };
}

export function startRecording(stream) {
  const format = pickFormat();
  const recorder = format.mimeType ? new MediaRecorder(stream, { mimeType: format.mimeType }) : new MediaRecorder(stream);
  const chunks = [];
  const startedAt = Date.now();
  let finished = null;
  recorder.addEventListener("dataavailable", (event) => {
    if (event.data && event.data.size) {
      chunks.push(event.data);
    }
  });
  recorder.start();
  return {
    stop() {
      if (!finished) {
        finished = new Promise((resolve) => {
          const finish = () => {
            const mimeType = recorder.mimeType || format.mimeType || "audio/webm";
            const extension = mimeType.includes("mp4") ? "mp4" : mimeType.includes("ogg") ? "ogg" : format.extension;
            resolve({
              blob: new Blob(chunks, { type: mimeType }),
              mimeType,
              extension,
              duration: Date.now() - startedAt,
            });
          };
          if (recorder.state === "inactive") {
            finish();
            return;
          }
          recorder.addEventListener("stop", finish, { once: true });
          recorder.stop();
        });
      }
      return finished;
    },
  };
}

export function watchLevel(stream, onLevel) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) {
    return () => {};
  }
  let context;
  let frame = 0;
  try {
    context = new AudioContextClass();
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const tick = () => {
      analyser.getByteTimeDomainData(samples);
      let total = 0;
      for (let index = 0; index < samples.length; index += 1) {
        const value = (samples[index] - 128) / 128;
        total += value * value;
      }
      onLevel(Math.min(1, Math.sqrt(total / samples.length) * 3.2));
      frame = requestAnimationFrame(tick);
    };
    tick();
  } catch (error) {
    return () => {};
  }
  return () => {
    cancelAnimationFrame(frame);
    if (context && context.state !== "closed") {
      context.close().catch(() => {});
    }
  };
}
