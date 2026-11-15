import assert from "node:assert/strict";
import { test } from "node:test";
import { buildBadges } from "../../src/lib/badges.js";
import { SAMPLE_WORDS } from "../../src/lib/demo.js";
import { href, parseHash } from "../../src/lib/router.js";
import { buildScenario, targetStepIndex } from "../../src/lib/scenario.js";
import { talkLines } from "../../src/lib/talk.js";
import { makeCustomWord, upsertWord } from "../../src/lib/words.js";

test("the fallback shop scene follows the agreed four lines", () => {
  const scene = buildScenario(SAMPLE_WORDS[0]);
  assert.deepEqual(
    scene.steps.map((step) => [step.cashier, step.expected]),
    [
      ["Hei!", "Hei!"],
      ["Hva skal du ha?", "Jeg vil gjerne kjøpe en banan."],
      ["Trenger du pose?", "Nei takk."],
      ["Det blir tjue kroner.", "Takk, ha det!"],
    ]
  );
  assert.ok(scene.steps.every((step) => step.cashier_english && step.expected_english));
});

test("an own word gets its own sentence in the scene", () => {
  const scene = buildScenario(makeCustomWord("en appelsin", "an orange"));
  assert.equal(scene.steps[1].expected, "En appelsin, takk.");
  assert.equal(scene.steps[1].expected_english, "An orange, please.");
});

test("an own word that is not a thing is asked for as a word", () => {
  const word = makeCustomWord("takk", "thanks");
  const scene = buildScenario(word);
  assert.equal(scene.steps.length, 4);
  assert.equal(scene.steps[1].cashier, "Hvilket ord har du lært i dag?");
  assert.equal(scene.steps[1].cashier_english, "Which word have you learned today?");
  assert.equal(scene.steps[1].expected, "Takk.");
  assert.equal(scene.steps[1].expected_english, "Thanks.");
  assert.equal(targetStepIndex(scene.steps, word), 1);
  assert.equal(buildScenario(makeCustomWord("en appelsin", "an orange")).steps[1].cashier, "Hva skal du ha?");
});

test("the line that uses the word is found", () => {
  const word = SAMPLE_WORDS[2];
  assert.equal(targetStepIndex(buildScenario(word).steps, word), 1);
  const other = [
    { expected: "Hei!" },
    { expected: "Nei takk." },
    { expected: "Kan jeg få en energidrikk?" },
  ];
  assert.equal(targetStepIndex(other, word), 2);
  assert.equal(targetStepIndex([{ expected: "Hei!" }], word), -1);
});

test("talk lines use the practised word", () => {
  const lines = talkLines(SAMPLE_WORDS[0]);
  assert.equal(lines.length, 5);
  assert.equal(lines[0].norwegian, "Hei! Hva heter du?");
  assert.ok(lines[1].norwegian.includes("en banan"));
  assert.ok(lines[1].english.includes("a banana"));
  assert.equal(talkLines(null).length, 4);
  assert.ok(talkLines(null).every((line) => !line.norwegian.includes("undefined")));
});

test("routes are read from the address", () => {
  assert.deepEqual(parseHash(""), { path: "/", params: {} });
  assert.deepEqual(parseHash("#/collect"), { path: "/collect", params: {} });
  assert.deepEqual(parseHash("#/shop?word=energy_drink"), { path: "/shop", params: { word: "energy_drink" } });
  assert.deepEqual(parseHash("#/nothing"), { path: "/", params: {} });
  assert.equal(href("/shop", { word: "custom:en-appelsin" }), "#/shop?word=custom%3Aen-appelsin");
  assert.equal(parseHash(href("/shop", { word: "custom:en-appelsin" })).params.word, "custom:en-appelsin");
  assert.equal(href("/words"), "#/words");
});

function stateWith({ words = [], days = {}, stats = {} }) {
  return { words, days, stats: { scenes: 0, quizzes: 0, talks: 0, sessions: 0, ...stats } };
}

function earned(state) {
  return buildBadges(state, SAMPLE_WORDS)
    .filter((badge) => badge.earned)
    .map((badge) => badge.id);
}

test("a new learner has no badges", () => {
  assert.deepEqual(earned(stateWith({})), []);
  assert.equal(buildBadges(stateWith({}), SAMPLE_WORDS).length, 6);
});

test("badges follow words, scenes, chats and streaks", () => {
  const one = upsertWord([], SAMPLE_WORDS[0], "camera", "t").words;
  assert.deepEqual(earned(stateWith({ words: one })), ["first-word"]);
  assert.deepEqual(earned(stateWith({ words: one, stats: { scenes: 1, talks: 1 } })), ["first-word", "at-the-till", "said-hei"]);
  const all = SAMPLE_WORDS.reduce((list, word) => upsertWord(list, word, "camera", "t").words, []);
  assert.ok(earned(stateWith({ words: all })).includes("all-things"));
  const practised = { collect: true, practise: true, talk: false };
  const three = { "2026-11-11": practised, "2026-11-12": practised, "2026-11-13": practised };
  assert.ok(earned(stateWith({ days: three })).includes("streak-3"));
  assert.equal(earned(stateWith({ days: three })).includes("streak-7"), false);
});

test("own words do not count as camera things", () => {
  const own = upsertWord([], makeCustomWord("en appelsin", "an orange"), "typed", "t").words;
  assert.deepEqual(earned(stateWith({ words: own })), ["first-word"]);
});
