export const config = {
  mode: "live",
  apiBase: "",
  mascotName: "Bjørn",
  buddyName: "",
  capture: {
    crop: "box",
    maxSize: 1024,
    quality: 0.9,
  },
  timeouts: {
    probe: 2500,
    request: 8000,
    recognize: 30000,
    check: 60000,
  },
  recording: {
    maxSeconds: 10,
    minMilliseconds: 350,
  },
  triesBeforeAnswer: 3,
};
