import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import {
  appState,
  dayKey,
  openApp,
  playScene,
  sidewaysOverflow,
  skip,
  startScene,
  startSuite,
  takePhoto,
  typeAnswer,
  uploadPhoto,
  VIEWPORTS,
} from "./helpers.mjs";

const ANSWERS = ["Hei!", "Jeg vil gjerne kjøpe en banan.", "Nei takk.", "Takk, ha det!"];
const PRACTISED = { collect: true, practise: true, talk: false };

let suite;

before(async () => {
  if (!skip) {
    suite = await startSuite();
  }
});

after(async () => {
  if (suite) {
    await suite.close();
  }
});

async function text(page, selector) {
  return (await page.locator(selector).first().innerText()).replace(/\s+/g, " ").trim();
}

async function texts(page, selector) {
  return (await page.locator(selector).allInnerTexts()).map((value) => value.replace(/\s+/g, " ").trim());
}

function hash(page) {
  return page.evaluate(() => window.location.hash);
}

function reachable(locator) {
  return locator.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return box.top >= 0 && box.bottom <= window.innerHeight && Boolean(hit) && (hit === node || node.contains(hit));
  });
}

async function spokenTexts(app) {
  return (await app.spoken()).map((item) => item.text).filter((value) => value.trim());
}

test("1. a first-time learner opens Home, scans a thing, hears the word and saves it", { skip }, async () => {
  const app = await openApp(suite, { viewport: VIEWPORTS.laptop });
  const { page } = app;
  try {
    await page.getByRole("heading", { name: "Learn Norwegian from the things around you" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Scan your first thing" }).isVisible(), true);
    await page.getByRole("link", { name: "Scan a thing" }).click();
    await takePhoto(page);
    assert.equal(await text(page, ".wordcard__word"), "en banan");
    assert.equal(await text(page, ".wordcard__english"), "a banana");
    assert.equal(await text(page, ".sentence__no"), "Jeg vil gjerne kjøpe en banan.");
    assert.equal(await text(page, ".sentence__en"), "I would like to buy a banana.");
    assert.equal(await text(page, ".wordcard .pill"), "92% sure");

    await page.getByRole("button", { name: "Hear it", exact: true }).click();
    await page.getByRole("button", { name: "Hear sentence" }).click();
    const spoken = await app.spoken();
    assert.deepEqual(await spokenTexts(app), ["en banan", "Jeg vil gjerne kjøpe en banan."]);
    assert.equal(
      spoken.every((item) => item.lang === "nb-NO" && item.voice === "Nora"),
      true
    );

    await page.getByRole("button", { name: "Save to my words" }).click();
    await page.locator(".saved").waitFor();
    const stored = await app.stored();
    assert.deepEqual(
      stored.words.map((word) => [word.id, word.norwegian, word.english]),
      [["banana", "en banan", "a banana"]]
    );
    assert.equal(stored.days[dayKey()].collect, true);

    await page.getByRole("link", { name: "Home", exact: true }).click();
    await page.getByRole("heading", { name: "What do you want to do today?" }).waitFor();
    assert.deepEqual(await texts(page, ".tile__word"), ["en banan"]);
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("the guided session starts on Home, takes an uploaded photo and can be picked up again", { skip }, async () => {
  const app = await openApp(suite, { viewport: VIEWPORTS.laptop });
  const { page } = app;
  try {
    await page.getByRole("button", { name: "Scan your first thing" }).click();
    await page.locator(".sessionbar").waitFor();
    assert.equal(await text(page, ".steps__item.is-current"), "1 Collect");
    await uploadPhoto(page);
    await page.getByRole("button", { name: "Save and go to step 2" }).click();
    await page.waitForFunction(() => window.location.hash === "#/shop?word=banana");
    assert.equal(await text(page, ".steps__item.is-current"), "2 Practise");

    await page.getByRole("button", { name: "Save and exit" }).click();
    await page.getByRole("button", { name: /Continue: step 2/ }).click();
    await page.waitForFunction(() => window.location.hash === "#/shop?word=banana");
    await startScene(page);
    await playScene(page, ANSWERS);
    await page.getByRole("link", { name: "Continue to step 3: Talk" }).click();
    await page.getByRole("button", { name: "We had a chat" }).click();
    await page.getByRole("heading", { name: /Today's session is done/ }).waitFor();

    const stored = await app.stored();
    assert.deepEqual(stored.days[dayKey()], { collect: true, practise: true, talk: true });
    assert.equal(stored.session, null);
    assert.equal(stored.stats.sessions, 1);
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("2. an unsure answer is corrected and the corrected word is used in the shop", { skip }, async () => {
  const app = await openApp(suite, {
    path: "/collect",
    viewport: VIEWPORTS.laptop,
    api: { next: { object: "apple", confidence: 0.41, sure: false } },
  });
  const { page, api } = app;
  try {
    await takePhoto(page);
    await page.getByRole("heading", { name: "I'm not sure what this is" }).waitFor();
    assert.equal(await page.locator(".wordcard__word").count(), 0);
    assert.equal(await page.getByRole("button", { name: "Save to my words" }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Take a new photo" }).isVisible(), true);
    assert.deepEqual(await texts(page, ".guess__word"), ["et eple", "en banan", "en energidrikk"]);
    assert.equal(await text(page, ".guess__score"), "41%");

    await page.locator(".guess", { hasText: "en banan" }).click();
    await page.locator(".wordcard--ready").waitFor();
    assert.equal(await text(page, ".wordcard__word"), "en banan");
    assert.equal(await text(page, ".wordcard .pill"), "You picked this");
    assert.equal(await text(page, ".sentence__no"), "Jeg vil gjerne kjøpe en banan.");

    await page.getByRole("button", { name: "Save and practise in the shop" }).click();
    await page.waitForFunction(() => window.location.hash === "#/shop?word=banana");
    assert.deepEqual(
      (await app.stored()).words.map((word) => word.id),
      ["banana"]
    );

    await startScene(page);
    const scenes = api.calls.filter((call) => call.path === "/scenario").map((call) => call.query.object_name);
    assert.equal(scenes.length > 0 && scenes.every((key) => key === "banana"), true);
    await typeAnswer(page, "Hei!");
    await page.getByRole("button", { name: "Next line" }).click();
    await page.waitForFunction(() => document.querySelector(".turn__no").textContent.includes("en banan"));
    await typeAnswer(page, "Jeg vil gjerne kjøpe en banan.");
    await page.locator(".panel--good").waitFor();
    const check = api.calls.filter((call) => call.path === "/check-text").pop();
    assert.deepEqual(check.fields, { expected: "Jeg vil gjerne kjøpe en banan.", text: "Jeg vil gjerne kjøpe en banan." });
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("a wrong hit that was already saved is replaced by the word the learner picks", { skip }, async () => {
  const app = await openApp(suite, {
    path: "/collect",
    viewport: VIEWPORTS.laptop,
    api: { next: { object: "banana", confidence: 0.83, sure: true } },
  });
  const { page, api } = app;
  try {
    await uploadPhoto(page);
    assert.equal(await text(page, ".wordcard .pill"), "83% sure");
    await page.getByRole("button", { name: "Save to my words" }).click();
    await page.locator(".saved").waitFor();

    await page.locator(".notright .chip", { hasText: "et eple" }).click();
    await page.waitForFunction(() => document.querySelector(".wordcard__word").textContent.includes("eple"));
    assert.equal(await text(page, ".wordcard__english"), "an apple");
    assert.equal(await text(page, ".sentence__no"), "Jeg vil gjerne kjøpe et eple.");
    assert.deepEqual((await app.stored()).words, []);

    await page.getByRole("button", { name: "Save and practise in the shop" }).click();
    await page.waitForFunction(() => window.location.hash === "#/shop?word=apple");
    assert.deepEqual(
      (await app.stored()).words.map((word) => word.id),
      ["apple"]
    );
    await startScene(page);
    const scenes = api.calls.filter((call) => call.path === "/scenario").map((call) => call.query.object_name);
    assert.equal(scenes.length > 0 && scenes.every((key) => key === "apple"), true);
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("a word the camera does not know can be typed in and practised", { skip }, async () => {
  const app = await openApp(suite, { path: "/collect", viewport: VIEWPORTS.laptop, api: {} });
  const { page, api } = app;
  try {
    await uploadPhoto(page);
    await page.locator(".notright .chip", { hasText: "Type it" }).click();
    await page.getByLabel("Search in English or Norwegian").fill("orange");
    await page.getByLabel("Norwegian word").fill("en appelsin");
    await page.getByRole("button", { name: "Add this word" }).click();
    await page.waitForFunction(() => document.querySelector(".wordcard__word").textContent.includes("appelsin"));
    assert.equal(await text(page, ".wordcard .pill"), "You typed this");
    assert.equal(await text(page, ".wordcard__english"), "orange");
    assert.equal(await text(page, ".sentence__no"), "En appelsin, takk.");

    await page.getByRole("button", { name: "Save and practise in the shop" }).click();
    await page.waitForFunction(() => window.location.hash.startsWith("#/shop?word=custom"));
    await startScene(page);
    assert.equal(api.calls.filter((call) => call.path === "/scenario").length, 0);
    await typeAnswer(page, "Hei!");
    await page.getByRole("button", { name: "Next line" }).click();
    await page.waitForFunction(() => document.querySelector(".turn__no").textContent.includes("appelsin"));
    assert.equal(await text(page, ".turn__no"), "En appelsin, takk.");
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("3. a learner without camera or microphone finishes an exercise with the other inputs", { skip }, async () => {
  const app = await openApp(suite, { path: "/collect", viewport: VIEWPORTS.laptop, media: "none", permissions: [] });
  const { page } = app;
  try {
    await page.getByText("Upload a photo of a thing, or type a word.").waitFor();
    assert.equal(await page.getByRole("button", { name: "Take photo" }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Turn on the camera" }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Upload photo" }).isVisible(), true);

    await page.getByRole("button", { name: "Type a word" }).click();
    await page.getByLabel("Search in English or Norwegian").fill("banana");
    await page.locator(".result", { hasText: "en banan" }).click();
    await page.locator(".wordcard--ready").waitFor();
    assert.equal(await text(page, ".wordcard .pill"), "From the word list");
    await page.getByRole("button", { name: "Save and practise in the shop" }).click();

    await startScene(page);
    assert.equal(await page.locator(".hold").count(), 0);
    assert.equal(await page.getByRole("button", { name: "Speak instead" }).count(), 0);
    await playScene(page, ANSWERS);
    await page.getByText("You finished the shop scene.").waitFor();
    assert.equal(await text(page, ".stat strong"), "4 of 4");

    const stored = await app.stored();
    assert.equal(stored.days[dayKey()].practise, true);
    assert.equal(Boolean(stored.words[0].learnedAt), true);
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("a blocked camera still leaves upload and typing open", { skip }, async () => {
  const app = await openApp(suite, { path: "/collect", viewport: VIEWPORTS.laptop, camera: "denied", permissions: [] });
  const { page } = app;
  try {
    assert.equal((await app.tracks()).length, 0);
    await page.getByRole("button", { name: "Turn on the camera" }).click();
    await page.getByText("The camera is blocked for this page.").waitFor();
    assert.equal(await page.getByRole("button", { name: "Try the camera again" }).isVisible(), true);
    await uploadPhoto(page);
    assert.equal(await text(page, ".wordcard__word"), "en banan");
    assert.equal(await page.getByRole("button", { name: "Type a word" }).isEnabled(), true);
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("a blocked microphone moves the learner to typing", { skip }, async () => {
  const app = await openApp(suite, {
    path: "/shop?word=banana",
    viewport: VIEWPORTS.laptop,
    state: appState({ words: ["banana"] }),
    microphone: "denied",
  });
  const { page } = app;
  try {
    await startScene(page);
    await page.locator(".hold").hover();
    await page.mouse.down();
    await page.getByText("The microphone is blocked for this page, so you can type your answers instead.").waitFor();
    await page.mouse.up();
    assert.equal(await page.locator(".hold").count(), 0);
    await typeAnswer(page, "Hei!");
    await page.locator(".panel--good").waitFor();
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("4. a saved word is still there after a reload and two sessions on one day give one streak day", { skip }, async () => {
  const app = await openApp(suite, { path: "/collect", viewport: VIEWPORTS.laptop });
  const { page } = app;
  try {
    await uploadPhoto(page);
    await page.getByRole("button", { name: "Save to my words" }).click();
    await page.locator(".saved").waitFor();

    await page.reload();
    await page.waitForSelector(".page");
    await page.getByRole("link", { name: /My words/ }).click();
    await page.locator(".word").first().waitFor();
    assert.deepEqual(await texts(page, ".word__no"), ["en banan"]);
    assert.equal(await text(page, ".word .pill"), "New");

    await page.locator(".word").getByRole("link", { name: "Practise" }).click();
    await startScene(page);
    await playScene(page, ANSWERS);
    assert.equal(await text(page, ".streak-note"), "1-day streak. Today's practice is done.");

    await page.getByRole("button", { name: "Practise again" }).click();
    await page.waitForSelector(".turn");
    await playScene(page, ANSWERS);
    assert.equal(await text(page, ".streak-note"), "1-day streak. You had already practised today, so the streak stays the same.");

    await page.getByRole("link", { name: "Back to my words" }).click();
    await page.getByRole("link", { name: "Quiz me" }).click();
    for (let question = 0; question < 8; question += 1) {
      await page.locator(".option").first().click();
      const next = page.getByRole("button", { name: /Next question|See my result/ });
      const last = (await next.innerText()).includes("See my result");
      await next.click();
      if (last) {
        break;
      }
    }
    await page.locator(".summary").waitFor();

    const stored = await app.stored();
    assert.deepEqual(Object.keys(stored.days), [dayKey()]);
    assert.equal(stored.days[dayKey()].practise, true);
    assert.equal(stored.stats.scenes, 2);
    assert.equal(stored.words.length, 1);
    assert.equal(Boolean(stored.words[0].learnedAt), true);

    await page.reload();
    await page.waitForSelector(".page");
    await page.getByRole("link", { name: "Progress", exact: true }).click();
    assert.equal(await text(page, ".streak-hero__count"), "1");
    assert.equal(await text(page, ".streak-hero__best strong"), "1 day");
    assert.equal(await page.locator(".days__day.is-done").count(), 1);
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("the streak grows on consecutive days and starts again after a gap", { skip }, async () => {
  const run = async (days) => {
    const app = await openApp(suite, {
      path: "/shop?word=banana",
      viewport: VIEWPORTS.laptop,
      state: appState({ words: ["banana"], days }),
    });
    try {
      const before = await text(app.page, ".streak-mini strong");
      await startScene(app.page);
      await playScene(app.page, ANSWERS);
      const note = await text(app.page, ".streak-note");
      await app.page.getByRole("link", { name: "Progress", exact: true }).click();
      const best = await text(app.page, ".streak-hero__best strong");
      assert.deepEqual(app.problems, []);
      return { before, note, best };
    } finally {
      await app.close();
    }
  };

  const consecutive = await run({ [dayKey(-2)]: PRACTISED, [dayKey(-1)]: PRACTISED });
  assert.equal(consecutive.before, "2-day streak");
  assert.equal(consecutive.note, "3-day streak. Today's practice is done.");
  assert.equal(consecutive.best, "3 days");

  const gap = await run({ [dayKey(-4)]: PRACTISED, [dayKey(-3)]: PRACTISED });
  assert.equal(gap.before, "No streak yet");
  assert.equal(gap.note, "1-day streak. Today's practice is done.");
  assert.equal(gap.best, "2 days");
});

test("the test date in Settings shows the streak growing on the next day", { skip }, async () => {
  const app = await openApp(suite, {
    path: "/shop?word=banana",
    viewport: VIEWPORTS.laptop,
    state: appState({ words: ["banana"] }),
  });
  const { page } = app;
  try {
    await startScene(page);
    await playScene(page, ANSWERS);
    assert.equal(await text(page, ".streak-note"), "1-day streak. Today's practice is done.");

    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByText("Exhibition tools").click();
    await page.getByLabel("Test date for the streak").fill(dayKey(1));
    await page.getByRole("button", { name: "Close" }).click();
    await page.getByRole("button", { name: "Practise again" }).click();
    await page.waitForSelector(".turn");
    await playScene(page, ANSWERS);
    assert.equal(await text(page, ".streak-note"), "2-day streak. Today's practice is done.");
    assert.deepEqual(Object.keys((await app.stored()).days).sort(), [dayKey(), dayKey(1)]);
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("the buddy's name from Settings is shown on the Talk screen with the practised word", { skip }, async () => {
  const app = await openApp(suite, {
    path: "/talk",
    viewport: VIEWPORTS.laptop,
    state: appState({ words: ["apple", "banana"], extra: { lastWordId: "banana" } }),
  });
  const { page } = app;
  try {
    assert.equal(await text(page, ".buddy__name"), "A Norwegian student");
    assert.deepEqual(await texts(page, ".talkline__no"), [
      "Hei! Hva heter du?",
      "Jeg har lært et nytt ord: en banan.",
      "Sa jeg det riktig?",
      "Hvor pleier du å handle mat?",
      "Takk for praten. Ha det bra!",
    ]);
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByText("Exhibition tools").click();
    await page.getByLabel("Buddy's name on the Talk screen").fill("Wilhelm");
    await page.getByRole("button", { name: "Close" }).click();
    assert.equal(await text(page, ".buddy__name"), "Wilhelm");

    await page.locator(".tryword .chip", { hasText: "et eple" }).click();
    assert.equal((await texts(page, ".talkline__no"))[1], "Jeg har lært et nytt ord: et eple.");
    await page.reload();
    await page.waitForSelector(".page");
    assert.equal(await text(page, ".buddy__name"), "Wilhelm");
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

const WIDTHS = {
  mobile: { viewport: VIEWPORTS.mobile, touch: true },
  tablet: { viewport: VIEWPORTS.tablet, touch: true },
  desktop: { viewport: VIEWPORTS.desktop, touch: false },
};

for (const [name, settings] of Object.entries(WIDTHS)) {
  test(`5. the core flow works at ${name} width`, { skip }, async () => {
    const app = await openApp(suite, { ...settings, api: {} });
    const { page } = app;
    const overflow = [];
    const measure = async (label) => {
      const extra = await sidewaysOverflow(page);
      if (extra > 0) {
        overflow.push(`${label}: ${extra}px`);
      }
    };
    try {
      assert.equal(await page.locator(".sidebar").count(), name === "desktop" ? 1 : 0);
      assert.equal(await page.locator(".tabbar").count(), name === "desktop" ? 0 : 1);
      await measure("home");

      await page.getByRole("link", { name: "Scan a thing" }).click();
      await takePhoto(page);
      await page.waitForTimeout(700);
      assert.equal(await text(page, ".wordcard__word"), "en banan");
      assert.equal(await text(page, ".wordcard .pill"), "92% sure");
      const finder = await page.locator(".finder").boundingBox();
      const card = await page.locator(".collect__card").boundingBox();
      if (name === "mobile") {
        assert.equal(card.y >= finder.y + finder.height, true);
      } else {
        assert.equal(card.x >= finder.x + finder.width, true);
        assert.equal(card.y < finder.y + finder.height, true);
      }
      const save = page.getByRole("button", { name: "Save to my words" });
      assert.equal(await reachable(save), true);
      await measure("word card");
      await save.click();
      await page.locator(".saved").waitFor();
      const practise = page.getByRole("button", { name: "Practise this word in the shop" });
      assert.equal(await reachable(practise), true);
      await practise.click();

      await startScene(page);
      await measure("shop scene");
      await playScene(page, ANSWERS);
      await measure("summary");
      await page.getByRole("link", { name: "Next: talk to a buddy" }).click();
      await page.getByRole("heading", { name: "Your lines" }).waitFor();
      await measure("talk");
      await page.getByRole("button", { name: "We had a chat" }).click();
      await page.getByRole("heading", { name: /Today's session is done/ }).waitFor();
      await measure("done");

      await page.getByRole("link", { name: "See my words" }).click();
      await page.locator(".word").first().waitFor();
      assert.equal(await text(page, ".word .pill"), "Learned");
      await measure("my words");

      assert.deepEqual((await app.stored()).days[dayKey()], { collect: true, practise: true, talk: true });
      assert.deepEqual(overflow, []);
      assert.deepEqual(app.problems, []);
    } finally {
      await app.close();
    }
  });
}
