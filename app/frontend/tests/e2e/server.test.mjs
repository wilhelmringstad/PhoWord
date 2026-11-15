import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { appState, mockApi, openApp, skip, startScene, startSuite, takePhoto, typeAnswer, uploadPhoto, VIEWPORTS } from "./helpers.mjs";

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

async function sent(app, path) {
  return (await app.requests()).filter((request) => request.url.split("?")[0].endsWith(path));
}

async function holdToSpeak(page, milliseconds = 900) {
  await page.locator(".hold").hover();
  await page.mouse.down();
  await page.locator(".hold.is-recording").waitFor();
  await page.waitForTimeout(milliseconds);
  await page.mouse.up();
  await page.waitForSelector(".feedback");
}

test("a photo goes to POST /recognize as the form field image and the card shows the model's own confidence", { skip }, async () => {
  const app = await openApp(suite, {
    path: "/collect",
    viewport: VIEWPORTS.laptop,
    api: { next: { object: "energy_drink", confidence: 0.87, sure: true } },
  });
  const { page } = app;
  try {
    assert.equal(await page.locator(".mode--demo").count(), 0);
    assert.equal(await text(page, ".mode--live"), "Server connected");
    await takePhoto(page);
    assert.equal(await text(page, ".wordcard__word"), "en energidrikk");
    assert.equal(await text(page, ".wordcard .pill"), "87% sure");

    await page.getByRole("button", { name: "New photo" }).click();
    await uploadPhoto(page);
    const photos = await sent(app, "/recognize");
    assert.equal(photos.length, 2);
    for (const photo of photos) {
      assert.equal(photo.method, "POST");
      assert.equal(photo.fields.length, 1);
      assert.equal(photo.fields[0].name, "image");
      assert.equal(photo.fields[0].filename, "photo.jpg");
      assert.equal(photo.fields[0].type, "image/jpeg");
      assert.equal(photo.fields[0].magic.startsWith("ffd8ff"), true);
      assert.equal(photo.fields[0].size > 0, true);
    }
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("the shop scene asks GET /scenario with the class key and sends spoken answers to POST /check-audio and typed answers to POST /check-text", { skip }, async () => {
  const app = await openApp(suite, {
    path: "/shop?word=health_supplement",
    viewport: VIEWPORTS.laptop,
    state: appState({ words: ["health_supplement"] }),
    api: {},
  });
  const { page, api } = app;
  try {
    await startScene(page);
    assert.deepEqual(
      api.calls.filter((call) => call.path === "/scenario").map((call) => call.query),
      [{ object_name: "health_supplement" }]
    );
    assert.equal(await text(page, ".shop__meter .muted"), "Line 1 of 4");
    assert.equal(await text(page, ".line__text"), "Hei!");
    await page.getByRole("button", { name: "Show English" }).click();
    assert.equal(await page.getByText("Hi!", { exact: true }).first().isVisible(), true);

    api.heard = "hei";
    await holdToSpeak(page);
    await page.locator(".panel--good").waitFor();
    assert.equal(await text(page, ".feedback__heard"), "We heard: «hei»");
    const spoken = (await sent(app, "/check-audio"))[0];
    assert.equal(spoken.method, "POST");
    assert.deepEqual(
      spoken.fields.map((field) => field.name),
      ["expected", "audio"]
    );
    assert.equal(spoken.fields[0].value, "Hei!");
    assert.equal(spoken.fields[1].filename, "answer.wav");
    assert.equal(spoken.fields[1].type, "audio/wav");
    assert.equal(spoken.fields[1].magic, "52494646");
    assert.equal(spoken.fields[1].size > 0, true);
    await page.getByRole("button", { name: "Next line" }).click();
    await page.waitForFunction(() => document.querySelector(".turn__no").textContent.includes("tran"));

    api.heard = "jeg vil gjerne kjøpe en flaske";
    await holdToSpeak(page);
    await page.locator(".panel--almost").waitFor();
    assert.equal(await text(page, ".feedback__title"), "Almost! Check this word: tran");
    assert.equal(await text(page, ".feedback__heard"), "We heard: «jeg vil gjerne kjøpe en flaske»");
    assert.equal(await text(page, ".feedback .miss"), "tran.");
    assert.equal(await text(page, ".hearword"), "tran");
    assert.equal(await text(page, ".feedback__tries"), "Try 1 of 3");
    await page.getByRole("button", { name: "Hear the right way" }).click();
    assert.equal((await app.spoken()).pop().text, "Jeg vil gjerne kjøpe en flaske tran.");

    await page.getByRole("button", { name: "Try again" }).click();
    await page.waitForFunction(() => !document.querySelector(".feedback"));
    await typeAnswer(page, "jeg vil gjerne kjøpe en flaske tran");
    await page.locator(".panel--good").waitFor();
    const typed = (await sent(app, "/check-text")).pop();
    assert.deepEqual(typed.fields, [
      { name: "expected", value: "Jeg vil gjerne kjøpe en flaske tran." },
      { name: "text", value: "jeg vil gjerne kjøpe en flaske tran" },
    ]);
    await page.getByRole("button", { name: "Next line" }).click();
    await page.waitForFunction(() => document.querySelector(".shop__meter .muted").textContent.includes("Line 3 "));

    await page.getByRole("button", { name: "Skip this line" }).click();
    await page.waitForFunction(() => document.querySelector(".shop__meter .muted").textContent.includes("Line 4 "));
    await typeAnswer(page, "Takk, ha det!");
    await page.getByRole("button", { name: "Finish the scene" }).click();
    await page.locator(".summary").waitFor();
    assert.equal(await text(page, ".stat strong"), "3 of 4");
    assert.equal(Boolean((await app.stored()).words[0].learnedAt), true);
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("three wrong tries show the right sentence and let the learner go on", { skip }, async () => {
  const app = await openApp(suite, {
    path: "/shop?word=banana",
    viewport: VIEWPORTS.laptop,
    state: appState({ words: ["banana"] }),
    api: {},
  });
  const { page } = app;
  try {
    await startScene(page);
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      await typeAnswer(page, "hallo");
      await page.locator(".panel--almost").waitFor();
      assert.equal(await text(page, ".feedback__tries"), `Try ${attempt} of 3`);
      if (attempt < 3) {
        await page.getByRole("button", { name: "Try again" }).click();
        await page.waitForFunction(() => !document.querySelector(".feedback"));
      }
    }
    assert.equal(await text(page, ".feedback__title"), "Let's look at it together");
    assert.equal(await page.getByRole("button", { name: "Try again" }).count(), 0);
    await page.getByRole("button", { name: "Next line" }).click();
    await page.waitForFunction(() => document.querySelector(".shop__meter .muted").textContent.includes("Line 2 "));
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("a failed call to the server shows an error with a retry and never a sample answer", { skip }, async () => {
  const app = await openApp(suite, { path: "/collect", viewport: VIEWPORTS.laptop, api: { fail: { "/recognize": "500" } } });
  const { page, api } = app;
  try {
    await takePhoto(page);
    await page.locator(".wordcard--error").waitFor();
    assert.equal(await text(page, ".wordcard--error p"), "The PhoWord server had a problem (error 500). Try again.");
    assert.equal(await page.locator(".wordcard__word").count(), 0);
    assert.equal(await page.getByText("Demo mode").count(), 0);

    api.fail = { "/recognize": "garbage" };
    await page.getByRole("button", { name: "Try again" }).click();
    await page.getByText("The PhoWord server sent an answer I couldn't read. Try again.").waitFor();
    assert.equal(await page.locator(".wordcard__word").count(), 0);

    api.fail = { "/recognize": "offline" };
    await page.getByRole("button", { name: "Try again" }).click();
    await page.getByText("I can't reach the PhoWord server. Check that it is running, then try again.").waitFor();
    assert.equal(await page.getByText("Demo mode").count(), 0);

    api.fail = {};
    await page.getByRole("button", { name: "Try again" }).click();
    await page.locator(".wordcard--ready").waitFor();
    assert.equal(await text(page, ".wordcard__word"), "en banan");
    assert.equal(await text(page, ".wordcard .pill"), "92% sure");
    assert.equal(api.calls.filter((call) => call.path === "/recognize").length, 4);
  } finally {
    await app.close();
  }
});

test("a missing server is reported and no answer is made up", { skip }, async () => {
  const app = await openApp(suite, { path: "/collect", viewport: VIEWPORTS.laptop, samples: false });
  const { page } = app;
  try {
    assert.equal(await text(page, ".mode--problem"), "Server offline");
    assert.equal(await page.getByText("Demo mode").count(), 0);
    await takePhoto(page);
    await page.locator(".wordcard--error").waitFor();
    assert.equal(await page.locator(".wordcard__word").count(), 0);
    assert.equal((await app.stored()).words.length, 0);
  } finally {
    await app.close();
  }
});

test("the app connects by itself when the server comes back", { skip }, async () => {
  const app = await openApp(suite, { path: "/collect", viewport: VIEWPORTS.laptop, samples: false });
  const { page } = app;
  try {
    await page.locator(".mode--problem").waitFor();
    await mockApi(app.context, suite.base, { next: { object: "apple", confidence: 0.9, sure: true } });
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.getByText("Connected to the PhoWord server.").waitFor();
    await page.waitForFunction(() => !document.querySelector(".mode--problem"));
    await takePhoto(page);
    assert.equal(await text(page, ".wordcard__word"), "et eple");
    assert.equal(await text(page, ".wordcard .pill"), "90% sure");
    assert.equal((await sent(app, "/recognize")).length, 1);
  } finally {
    await app.close();
  }
});

test("a scene or an answer check that fails can be asked for again", { skip }, async () => {
  const app = await openApp(suite, {
    path: "/shop?word=banana",
    viewport: VIEWPORTS.laptop,
    state: appState({ words: ["banana"] }),
    api: { fail: { "/scenario": "500" } },
  });
  const { page, api } = app;
  try {
    await page.getByText("The scene didn't load.").waitFor();
    assert.equal(await page.getByRole("button", { name: "Start the scene" }).isDisabled(), true);
    api.fail = { "/check-text": "500" };
    await page.locator(".panel--bad").getByRole("button", { name: "Try again" }).click();
    await startScene(page);

    await typeAnswer(page, "Hei!");
    await page.getByRole("heading", { name: "No answer from the server" }).waitFor();
    assert.equal(await page.locator(".panel--good").count(), 0);
    api.fail = {};
    await page.getByRole("button", { name: "Send again" }).click();
    await page.locator(".panel--good").waitFor();
    assert.equal(api.calls.filter((call) => call.path === "/check-text").length, 2);
  } finally {
    await app.close();
  }
});
