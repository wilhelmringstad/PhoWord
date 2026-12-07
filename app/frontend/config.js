export const config = {
  apiBase: "",
  mascotName: "Bjørn",
  capture: {
    crop: "box",
    maxSize: 1024,
    quality: 0.9,
  },
  timeouts: {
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
