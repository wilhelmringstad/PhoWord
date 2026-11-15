export function allowedByPage(feature) {
  const policy = typeof document !== "undefined" ? document.permissionsPolicy || document.featurePolicy : null;
  if (!policy || typeof policy.allowsFeature !== "function") {
    return true;
  }
  try {
    return policy.allowsFeature(feature);
  } catch (error) {
    return true;
  }
}

export function cameraSupported() {
  return Boolean(
    typeof navigator !== "undefined" &&
      navigator.mediaDevices &&
      navigator.mediaDevices.getUserMedia &&
      allowedByPage("camera")
  );
}

export async function cameraPermission() {
  try {
    const status = await navigator.permissions.query({ name: "camera" });
    return status.state;
  } catch (error) {
    return "prompt";
  }
}

export async function openCamera(deviceId) {
  const base = { width: { ideal: 1280 }, height: { ideal: 960 } };
  const video = deviceId
    ? { ...base, deviceId: { exact: deviceId } }
    : { ...base, facingMode: { ideal: "environment" } };
  return navigator.mediaDevices.getUserMedia({ video, audio: false });
}

export function stopStream(stream) {
  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
  }
}

export function streamInfo(stream) {
  const track = stream ? stream.getVideoTracks()[0] : null;
  const settings = track && track.getSettings ? track.getSettings() : {};
  return {
    deviceId: settings.deviceId || "",
    mirrored: settings.facingMode ? settings.facingMode === "user" : true,
  };
}

export async function listCameras() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((device) => device.kind === "videoinput");
  } catch (error) {
    return [];
  }
}

export function describeCameraError(error) {
  const name = error && error.name ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return {
      kind: "denied",
      message: "The camera is blocked for this page. Allow it in the browser's address bar, or upload a photo instead.",
    };
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return { kind: "missing", message: "No camera was found on this device. Upload a photo or type a word instead." };
  }
  if (name === "NotReadableError" || name === "AbortError") {
    return {
      kind: "busy",
      message: "The camera is being used by another app. Close that app and try again, or upload a photo.",
    };
  }
  return { kind: "error", message: "The camera couldn't start. Upload a photo or type a word instead." };
}

export function sourceRegion(video, mode, box) {
  const frameWidth = video.videoWidth;
  const frameHeight = video.videoHeight;
  const view = video.getBoundingClientRect();
  if (mode === "full" || !view.width || !view.height) {
    return { x: 0, y: 0, width: frameWidth, height: frameHeight };
  }
  const scale = Math.max(view.width / frameWidth, view.height / frameHeight);
  const visibleWidth = view.width / scale;
  const visibleHeight = view.height / scale;
  const originX = (frameWidth - visibleWidth) / 2;
  const originY = (frameHeight - visibleHeight) / 2;
  if (mode === "box" && box) {
    const rect = box.getBoundingClientRect();
    const mirrored = video.dataset.mirrored === "true";
    const left = mirrored ? view.right - rect.right : rect.left - view.left;
    return {
      x: originX + left / scale,
      y: originY + (rect.top - view.top) / scale,
      width: rect.width / scale,
      height: rect.height / scale,
    };
  }
  return { x: originX, y: originY, width: visibleWidth, height: visibleHeight };
}

export function captureFrame(video, { mode = "frame", box = null, maxSize = 1280, quality = 0.9 } = {}) {
  return new Promise((resolve, reject) => {
    if (!video || !video.videoWidth) {
      reject(new Error("The camera picture is not ready yet."));
      return;
    }
    const region = sourceRegion(video, mode, box);
    const ratio = Math.min(1, maxSize / Math.max(region.width, region.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(region.width * ratio));
    canvas.height = Math.max(1, Math.round(region.height * ratio));
    const context = canvas.getContext("2d");
    context.drawImage(video, region.x, region.y, region.width, region.height, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The photo couldn't be saved."))),
      "image/jpeg",
      quality
    );
  });
}
