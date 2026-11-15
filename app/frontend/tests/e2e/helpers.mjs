import { createRequire } from "node:module";
import { listen } from "../../tools/serve.mjs";

const require = createRequire(import.meta.url);

function loadPlaywright() {
  for (const name of ["playwright-core", "playwright"]) {
    try {
      return require(name);
    } catch (error) {
      continue;
    }
  }
  return null;
}

export const playwright = loadPlaywright();

export const skip = playwright
  ? false
  : "Browser tests need Playwright. Run: npm install --no-save playwright-core";

export const VIEWPORTS = {
  mobile: { width: 390, height: 844 },
  tablet: { width: 820, height: 1180 },
  laptop: { width: 1280, height: 720 },
  desktop: { width: 1440, height: 900 },
};

export const WORDS = [
  {
    object: "banana",
    norwegian: "en banan",
    english: "a banana",
    sentence: "Jeg vil gjerne kjøpe en banan.",
    sentence_english: "I would like to buy a banana.",
  },
  {
    object: "apple",
    norwegian: "et eple",
    english: "an apple",
    sentence: "Jeg vil gjerne kjøpe et eple.",
    sentence_english: "I would like to buy an apple.",
  },
  {
    object: "energy_drink",
    norwegian: "en energidrikk",
    english: "an energy drink",
    sentence: "Jeg vil gjerne kjøpe en energidrikk.",
    sentence_english: "I would like to buy an energy drink.",
  },
  {
    object: "chewing_gum",
    norwegian: "en pakke tyggegummi",
    english: "a pack of chewing gum",
    sentence: "Jeg vil gjerne kjøpe en pakke tyggegummi.",
    sentence_english: "I would like to buy a pack of chewing gum.",
  },
  {
    object: "health_supplement",
    norwegian: "en flaske tran",
    english: "a bottle of cod liver oil",
    sentence: "Jeg vil gjerne kjøpe en flaske tran.",
    sentence_english: "I would like to buy a bottle of cod liver oil.",
  },
];

const API_PATHS = ["/words", "/recognize", "/scenario", "/check-text", "/check-audio"];

export const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFklEQVR4nGP8z8DAwMDAxAAFNGIAAEM4AQ8dZ0bMAAAAAElFTkSuQmCC",
  "base64"
);

export async function startSuite() {
  const server = await listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const args = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"];
  if (process.platform === "linux" && process.getuid && process.getuid() === 0) {
    args.push("--no-sandbox");
  }
  const options = { args };
  if (process.env.PHOWORD_CHROME) {
    options.executablePath = process.env.PHOWORD_CHROME;
  } else {
    options.channel = "chrome";
  }
  const browser = await playwright.chromium.launch(options);
  return {
    browser,
    base,
    async close() {
      await browser.close();
      await new Promise((done) => server.close(done));
    },
  };
}

function plain(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[.,!?;:"“”«»()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function readMultipart(buffer, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/.exec(contentType || "");
  if (!buffer || !match) {
    return {};
  }
  const boundary = Buffer.from(`--${match[1] || match[2]}`);
  const fields = {};
  let start = buffer.indexOf(boundary);
  while (start !== -1) {
    const next = buffer.indexOf(boundary, start + boundary.length);
    if (next === -1) {
      break;
    }
    const chunk = buffer.subarray(start + boundary.length + 2, next - 2);
    const split = chunk.indexOf("\r\n\r\n");
    if (split !== -1) {
      const head = chunk.subarray(0, split).toString("utf8");
      const name = /name="([^"]*)"/.exec(head);
      const filename = /filename="([^"]*)"/.exec(head);
      if (name && !filename) {
        fields[name[1]] = chunk.subarray(split + 4).toString("utf8");
      }
    }
    start = next;
  }
  return fields;
}

function scenarioFor(word) {
  return {
    steps: [
      { cashier: "Hei!", cashier_english: "Hi!", expected: "Hei!", expected_english: "Hi!" },
      {
        cashier: "Hva skal du ha?",
        cashier_english: "What would you like?",
        expected: word.sentence,
        expected_english: word.sentence_english,
      },
      { cashier: "Trenger du pose?", cashier_english: "Do you need a bag?", expected: "Nei takk.", expected_english: "No thanks." },
      {
        cashier: "Det blir tjue kroner.",
        cashier_english: "That will be twenty kroner.",
        expected: "Takk, ha det!",
        expected_english: "Thanks, bye!",
      },
    ],
  };
}

function recognitionFor(next) {
  const word = WORDS.find((item) => item.object === next.object);
  const confidence = next.confidence === undefined ? 0.92 : next.confidence;
  const others = WORDS.filter((item) => item.object !== word.object).slice(0, 2);
  const rest = Number((1 - confidence).toFixed(2));
  return {
    ...word,
    confidence,
    sure: next.sure === undefined ? confidence >= 0.6 : next.sure,
    alternatives:
      next.alternatives ||
      others.map((item, index) => ({
        object: item.object,
        norwegian: item.norwegian,
        confidence: Number((rest * (index === 0 ? 0.6 : 0.3)).toFixed(2)),
      })),
  };
}

function checkFor(expected, heard) {
  const wanted = plain(expected).split(" ").filter(Boolean);
  const got = plain(heard).split(" ").filter(Boolean);
  const wrong = wanted.filter((word) => !got.includes(word));
  const correct = wanted.length > 0 && wrong.length === 0;
  return {
    heard: plain(heard),
    correct,
    wrong_words: wrong,
    feedback: correct ? "Riktig! Well done." : `Almost! Check ${wrong.length === 1 ? "this word" : "these words"}: ${wrong.join(", ")}`,
  };
}

export async function mockApi(context, base, settings = {}) {
  const api = {
    calls: [],
    next: { object: "banana", confidence: 0.92, sure: true },
    heard: null,
    fail: {},
    delay: 0,
    ...settings,
  };
  const origin = new URL(base).origin;
  await context.route(
    (url) => url.origin === origin && API_PATHS.includes(url.pathname),
    async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const failing = api.fail[url.pathname];
      const call = { path: url.pathname, method: request.method(), query: Object.fromEntries(url.searchParams), failed: failing || null };
      api.calls.push(call);
      if (api.delay) {
        await new Promise((done) => setTimeout(done, api.delay));
      }
      if (failing === "offline") {
        await route.abort("connectionrefused");
        return;
      }
      if (failing === "garbage") {
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ unexpected: true }) });
        return;
      }
      if (failing === "html") {
        await route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Oops</title>" });
        return;
      }
      if (failing) {
        await route.fulfill({ status: Number(failing), contentType: "application/json", body: JSON.stringify({ detail: "test failure" }) });
        return;
      }
      let body = null;
      if (url.pathname === "/words") {
        body = WORDS;
      } else if (url.pathname === "/recognize") {
        body = recognitionFor(api.next);
      } else if (url.pathname === "/scenario") {
        const word = WORDS.find((item) => item.object === url.searchParams.get("object_name"));
        if (!word) {
          await route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ detail: "unknown object" }) });
          return;
        }
        body = scenarioFor(word);
      } else {
        const fields = readMultipart(request.postDataBuffer(), request.headers()["content-type"]);
        call.fields = fields;
        const expected = fields.expected || "";
        const heard = fields.text !== undefined ? fields.text : api.heard !== null ? api.heard : expected;
        body = checkFor(expected, heard);
      }
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    }
  );
  return api;
}

function pageTools(options) {
  window.__requests = [];
  window.__streams = [];
  window.__spoken = [];

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const entry = { url: String(input), method: init.method || "GET", fields: [] };
    if (init.body instanceof FormData) {
      for (const [name, value] of init.body.entries()) {
        if (typeof value === "string") {
          entry.fields.push({ name, value });
        } else {
          const bytes = new Uint8Array(await value.slice(0, 4).arrayBuffer());
          entry.fields.push({
            name,
            filename: value.name,
            type: value.type,
            size: value.size,
            magic: [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join(""),
          });
        }
      }
    }
    window.__requests.push(entry);
    return realFetch(input, init);
  };

  if (options.voice) {
    const voice = { name: "Nora", lang: "nb-NO", localService: true, default: false, voiceURI: "Nora" };
    const engine = {
      speaking: false,
      pending: false,
      paused: false,
      getVoices: () => [voice],
      speak(utterance) {
        window.__spoken.push({ text: utterance.text, lang: utterance.lang, rate: utterance.rate, voice: utterance.voice ? utterance.voice.name : null });
        engine.speaking = true;
        setTimeout(() => utterance.onstart && utterance.onstart(), 0);
        setTimeout(() => {
          engine.speaking = false;
          if (utterance.onend) {
            utterance.onend();
          }
        }, 150);
      },
      cancel() {
        engine.speaking = false;
      },
      resume() {},
      pause() {},
      addEventListener() {},
      removeEventListener() {},
    };
    Object.defineProperty(window, "speechSynthesis", { value: engine, configurable: true });
    window.SpeechSynthesisUtterance = function Utterance(text) {
      this.text = text;
      this.lang = "";
      this.rate = 1;
      this.volume = 1;
      this.voice = null;
    };
  }

  if (options.media === "none") {
    Object.defineProperty(navigator, "mediaDevices", { value: undefined, configurable: true });
    return;
  }
  if (!navigator.mediaDevices) {
    return;
  }
  const realGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  const refuse = (name) => Promise.reject(new DOMException("Refused by the test", name));
  navigator.mediaDevices.getUserMedia = async (constraints = {}) => {
    if (constraints.video && options.camera === "missing") {
      return refuse("NotFoundError");
    }
    if (constraints.video && options.camera === "denied") {
      return refuse("NotAllowedError");
    }
    if (constraints.audio && options.microphone === "missing") {
      return refuse("NotFoundError");
    }
    if (constraints.audio && options.microphone === "denied") {
      return refuse("NotAllowedError");
    }
    const stream = await realGetUserMedia(constraints);
    window.__streams.push(stream);
    return stream;
  };
}

function seedStorage(state) {
  if (!sessionStorage.getItem("phoword.test-seeded")) {
    localStorage.setItem("phoword.v1", JSON.stringify(state));
    sessionStorage.setItem("phoword.test-seeded", "1");
  }
}

export async function openApp(suite, settings = {}) {
  const {
    path = "/",
    viewport = VIEWPORTS.desktop,
    touch = false,
    state = null,
    api = null,
    voice = true,
    media = "fake",
    camera = "ok",
    microphone = "ok",
    permissions = ["camera", "microphone"],
    samples = api === null,
  } = settings;
  const context = await suite.browser.newContext({ viewport, hasTouch: touch, isMobile: touch, permissions });
  const server = api === null ? null : await mockApi(context, suite.base, api);
  if (samples) {
    await context.route(
      (url) => url.pathname === "/config.js",
      async (route) => {
        const response = await route.fetch();
        const body = (await response.text()).replace(/mode: "[a-z]+"/, 'mode: "demo"');
        await route.fulfill({ response, body });
      }
    );
  }
  await context.addInitScript(pageTools, { voice, media, camera, microphone });
  if (state) {
    await context.addInitScript(seedStorage, state);
  }
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error" && !/Failed to load resource/.test(message.text())) {
      problems.push(`console error: ${message.text()}`);
    }
  });
  await page.goto(`${suite.base}/#${path}`);
  await page.waitForSelector(".page");
  return {
    context,
    page,
    api: server,
    problems,
    close: () => context.close(),
    requests: () => page.evaluate(() => window.__requests),
    spoken: () => page.evaluate(() => window.__spoken),
    stored: () => page.evaluate(() => JSON.parse(localStorage.getItem("phoword.v1") || "null")),
    tracks: () =>
      page.evaluate(() => window.__streams.flatMap((stream) => stream.getTracks().map((track) => ({ kind: track.kind, state: track.readyState })))),
  };
}

export function dayKey(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function savedWord(object, extra = {}) {
  const word = WORDS.find((item) => item.object === object);
  return { id: object, ...word, source: "camera", addedAt: new Date().toISOString(), learnedAt: null, correct: 0, ...extra };
}

export function appState({ words = [], days = {}, settings = {}, extra = {} } = {}) {
  return {
    version: 1,
    words: words.map((item) => (typeof item === "string" ? savedWord(item) : item)),
    days,
    stats: { scenes: 0, quizzes: 0, talks: 0, sessions: 0 },
    session: null,
    resume: null,
    lastWordId: null,
    settings: { mode: null, testDate: null, buddyName: "", ...settings },
    visit: {},
    visitLog: [],
    ...extra,
  };
}

export async function takePhoto(page) {
  await page.waitForSelector(".finder--live");
  await page.getByRole("button", { name: "Take photo" }).click();
  await page.waitForSelector(".wordcard--ready, .wordcard--unsure, .wordcard--error");
}

export async function uploadPhoto(page) {
  await page.locator('input[type="file"]:not([capture])').setInputFiles({ name: "thing.png", mimeType: "image/png", buffer: PNG });
  await page.waitForSelector(".wordcard--ready, .wordcard--unsure, .wordcard--error");
}

export async function startScene(page) {
  await page.getByRole("button", { name: /Start the scene|Continue at line/ }).click();
  await page.waitForSelector(".turn");
}

export async function typeAnswer(page, text) {
  const typeInstead = page.getByRole("button", { name: "Type instead" });
  if (await typeInstead.isVisible()) {
    await typeInstead.click();
  }
  await page.getByLabel("Type your answer in Norwegian").fill(text);
  await page.getByRole("button", { name: "Check" }).click();
  await page.waitForSelector(".feedback");
}

export async function playScene(page, answers) {
  for (const [index, text] of answers.entries()) {
    await page.waitForFunction((line) => document.querySelector(".shop__meter .muted").textContent.includes(`Line ${line} `), index + 1);
    await typeAnswer(page, text);
    await page.waitForSelector(".panel--good");
    await page.getByRole("button", { name: index === answers.length - 1 ? "Finish the scene" : "Next line" }).click();
  }
  await page.waitForSelector(".summary");
}

export async function inViewport(page, locator) {
  const box = await locator.boundingBox();
  const size = page.viewportSize();
  return Boolean(box) && box.y >= 0 && box.y + box.height <= size.height + 1 && box.x >= 0 && box.x + box.width <= size.width + 1;
}

export async function sidewaysOverflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}
