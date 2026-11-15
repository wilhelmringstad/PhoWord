import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { appState, openApp, skip, startScene, startSuite, takePhoto, VIEWPORTS } from "./helpers.mjs";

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

function setHidden(page, hidden) {
  return page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { value, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

function states(tracks, kind) {
  return tracks.filter((track) => track.kind === kind).map((track) => track.state);
}

test("the camera is asked for only when the learner turns it on, and stops when they leave", { skip }, async () => {
  const app = await openApp(suite, { path: "/collect", viewport: VIEWPORTS.laptop, permissions: [] });
  const { page } = app;
  try {
    await page.locator(".finder--off").waitFor();
    assert.deepEqual(await app.tracks(), []);
    await page.getByRole("button", { name: "Turn on the camera" }).click();
    await page.locator(".finder--live").waitFor();
    assert.deepEqual(states(await app.tracks(), "video"), ["live"]);
    assert.equal(states(await app.tracks(), "audio").length, 0);

    await page.getByRole("link", { name: "Home", exact: true }).click();
    await page.locator(".hero").waitFor();
    assert.deepEqual(states(await app.tracks(), "video"), ["ended"]);
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("an allowed camera starts by itself, rests while the page is hidden and keeps working after a photo", { skip }, async () => {
  const app = await openApp(suite, { path: "/collect", viewport: VIEWPORTS.laptop });
  const { page } = app;
  try {
    await page.locator(".finder--live").waitFor();
    await setHidden(page, true);
    await page.locator(".finder--off").waitFor();
    assert.deepEqual(states(await app.tracks(), "video"), ["ended"]);
    await setHidden(page, false);
    await page.locator(".finder--live").waitFor();
    assert.deepEqual(states(await app.tracks(), "video"), ["ended", "live"]);

    await takePhoto(page);
    assert.equal(await page.locator(".finder__photo").isVisible(), true);
    await page.getByRole("button", { name: "New photo" }).click();
    await page.locator(".finder--live").waitFor();
    assert.equal(await page.getByRole("button", { name: "Take photo" }).isEnabled(), true);
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("the microphone opens on the first hold and stops when the learner leaves the scene", { skip }, async () => {
  const app = await openApp(suite, {
    path: "/shop?word=banana",
    viewport: VIEWPORTS.laptop,
    state: appState({ words: ["banana"] }),
  });
  const { page } = app;
  try {
    await startScene(page);
    assert.deepEqual(await app.tracks(), []);
    await page.locator(".hold").hover();
    await page.mouse.down();
    await page.locator(".hold.is-recording").waitFor();
    await page.waitForTimeout(700);
    await page.mouse.up();
    await page.locator(".panel--good").waitFor();
    assert.deepEqual(states(await app.tracks(), "audio"), ["live"]);
    assert.equal(states(await app.tracks(), "video").length, 0);

    await page.getByRole("link", { name: "Home", exact: true }).click();
    await page.locator(".hero").waitFor();
    assert.deepEqual(states(await app.tracks(), "audio"), ["ended"]);
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("a microphone that is allowed after the learner has left is switched off", { skip }, async () => {
  const app = await openApp(suite, {
    path: "/shop?word=banana",
    viewport: VIEWPORTS.laptop,
    state: appState({ words: ["banana"] }),
  });
  const { page } = app;
  try {
    await startScene(page);
    await page.evaluate(() => {
      const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (constraints) => {
        await new Promise((done) => setTimeout(done, 1200));
        return open(constraints);
      };
    });
    await page.locator(".hold").hover();
    await page.mouse.down();
    await page.getByText("Allow the microphone when the browser asks.").waitFor();
    await page.mouse.up();
    await page.getByRole("link", { name: "Home", exact: true }).click();
    await page.locator(".hero").waitFor();
    assert.deepEqual(await app.tracks(), []);
    await page.waitForFunction(() => window.__streams.length === 1);
    assert.deepEqual(states(await app.tracks(), "audio"), ["ended"]);
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("a hold that is too short asks the learner to hold the button while speaking", { skip }, async () => {
  const app = await openApp(suite, {
    path: "/shop?word=banana",
    viewport: VIEWPORTS.laptop,
    state: appState({ words: ["banana"] }),
  });
  const { page } = app;
  try {
    await startScene(page);
    await page.locator(".hold").hover();
    await page.mouse.down();
    await page.locator(".hold.is-recording").waitFor();
    await page.mouse.up();
    await page.getByText("Hold the button while you speak, then let go.").waitFor();
    assert.equal(await page.locator(".feedback").count(), 0);
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("the whole shop scene can be done from the keyboard with the space bar", { skip }, async () => {
  const app = await openApp(suite, {
    path: "/shop?word=banana",
    viewport: VIEWPORTS.laptop,
    state: appState({ words: ["banana"] }),
  });
  const { page } = app;
  try {
    await page.getByRole("button", { name: "Start the scene" }).focus();
    await page.keyboard.press("Enter");
    await page.waitForSelector(".turn");
    await page.locator(".hold").focus();
    await page.keyboard.down("Space");
    await page.locator(".hold.is-recording").waitFor();
    await page.waitForTimeout(700);
    await page.keyboard.up("Space");
    await page.locator(".panel--good").waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.matches("[data-feedback-title]")), true);
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), "Next line");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector(".shop__meter .muted").textContent.includes("Line 2 "));
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("the skip link, the page title and the focus ring work for keyboard users", { skip }, async () => {
  const app = await openApp(suite, { viewport: VIEWPORTS.laptop });
  const { page } = app;
  try {
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), "Skip to content");
    assert.equal(await page.evaluate(() => document.activeElement.getBoundingClientRect().top >= 0), true);
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement.id), "main");

    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => {
      const style = getComputedStyle(document.activeElement);
      return { text: document.activeElement.textContent.trim(), outline: style.outlineStyle, width: parseFloat(style.outlineWidth) };
    });
    assert.equal(focused.text, "Scan your first thing");
    assert.equal(focused.outline, "solid");
    assert.equal(focused.width >= 2, true);

    await page.keyboard.press("Enter");
    await page.getByRole("heading", { name: "Collect", exact: true }).waitFor();
    await page.waitForFunction(() => document.activeElement.matches("[data-page-title]"));
    assert.equal(await page.title(), "PhoWord");
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});

test("phones get the bottom tab bar, large touch targets and a result that scrolls into view", { skip }, async () => {
  const app = await openApp(suite, { path: "/collect", viewport: VIEWPORTS.mobile, touch: true });
  const { page } = app;
  try {
    assert.deepEqual(
      (await page.locator(".tabbar .tab__label").allInnerTexts()).map((label) => label.trim()),
      ["Home", "Collect", "Practise", "Talk", "Words"]
    );
    const small = await page.evaluate(() =>
      [...document.querySelectorAll("main button, main a.btn, .tabbar a, .topbar a, .topbar button")]
        .filter((node) => node.offsetParent !== null)
        .map((node) => {
          const box = node.getBoundingClientRect();
          const reach = node.matches("button.mode") ? 14 : 0;
          return { label: (node.getAttribute("aria-label") || node.textContent).trim(), width: box.width, height: box.height + reach };
        })
        .filter((item) => item.height < 44 || item.width < 44)
        .map((item) => `${item.label} ${Math.round(item.width)}x${Math.round(item.height)}`)
    );
    assert.deepEqual(small, []);

    await takePhoto(page);
    await page.waitForTimeout(700);
    const card = await page.locator(".wordcard__word").boundingBox();
    assert.equal(card.y >= 0 && card.y < VIEWPORTS.mobile.height / 2, true);
    assert.deepEqual(app.problems, []);
  } finally {
    await app.close();
  }
});
