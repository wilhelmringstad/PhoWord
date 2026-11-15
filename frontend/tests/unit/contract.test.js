import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FormatError,
  normalizeCheck,
  normalizeRecognition,
  normalizeScenario,
  normalizeWords,
} from "../../src/lib/contract.js";

const recognition = {
  object: "banana",
  norwegian: "en banan",
  english: "a banana",
  sentence: "Jeg vil gjerne kjøpe en banan.",
  sentence_english: "I would like to buy a banana.",
  confidence: 0.92,
  sure: true,
  alternatives: [
    { object: "apple", norwegian: "et eple", confidence: 0.05 },
    { object: "chewing_gum", norwegian: "en pakke tyggegummi", confidence: 0.02 },
  ],
};

test("the agreed recognition answer is read as it is", () => {
  assert.deepEqual(normalizeRecognition(recognition), recognition);
});

test("an unsure answer stays unsure", () => {
  const result = normalizeRecognition({ ...recognition, confidence: 0.41, sure: false });
  assert.equal(result.sure, false);
  assert.equal(result.confidence, 0.41);
});

test("a confidence sent as a percentage is scaled", () => {
  assert.equal(normalizeRecognition({ ...recognition, confidence: 92 }).confidence, 0.92);
  assert.equal(normalizeRecognition({ ...recognition, confidence: "0.5" }).confidence, 0.5);
});

test("a missing sure flag follows the 60 percent limit", () => {
  const { sure, ...rest } = recognition;
  assert.equal(sure, true);
  assert.equal(normalizeRecognition(rest).sure, true);
  assert.equal(normalizeRecognition({ ...rest, confidence: 0.59 }).sure, false);
  assert.equal(normalizeRecognition({ ...rest, confidence: undefined }).confidence, null);
});

test("missing alternatives become an empty list", () => {
  assert.deepEqual(normalizeRecognition({ ...recognition, alternatives: undefined }).alternatives, []);
  assert.deepEqual(normalizeRecognition({ ...recognition, alternatives: [null, {}] }).alternatives, []);
});

test("a recognition answer without a word is refused", () => {
  assert.throws(() => normalizeRecognition({ confidence: 0.9 }), FormatError);
  assert.throws(() => normalizeRecognition(null), FormatError);
  assert.throws(() => normalizeRecognition({ unexpected: true }), FormatError);
});

test("the word list is read as a list or inside words", () => {
  const list = [{ object: "banana", norwegian: "en banan", english: "a banana", sentence: "S", sentence_english: "E" }];
  assert.equal(normalizeWords(list).length, 1);
  assert.equal(normalizeWords({ words: list })[0].object, "banana");
  assert.deepEqual(normalizeWords([{ object: "x" }, null]), []);
  assert.throws(() => normalizeWords({ unexpected: true }), FormatError);
  assert.throws(() => normalizeWords("<html>"), FormatError);
});

test("a word list keyed by class name is read too", () => {
  const keyed = {
    banana: { norwegian: "en banan", english: "a banana", sentence: "S", sentence_english: "E" },
    apple: { object: "apple", norwegian: "et eple", english: "an apple" },
  };
  assert.deepEqual(
    normalizeWords(keyed).map((word) => word.object),
    ["banana", "apple"]
  );
  assert.equal(normalizeWords({ words: keyed })[1].norwegian, "et eple");
});

test("a recognition answer with only the class key is kept for lookup in the word list", () => {
  const result = normalizeRecognition({ object: "apple", confidence: 0.7, alternatives: ["banana", { object: "chewing_gum" }] });
  assert.equal(result.object, "apple");
  assert.equal(result.norwegian, "");
  assert.equal(result.sure, true);
  assert.deepEqual(result.alternatives, [
    { object: "banana", norwegian: "", confidence: null },
    { object: "chewing_gum", norwegian: "", confidence: null },
  ]);
});

test("the shop scene keeps the four fields of every step", () => {
  const scene = normalizeScenario({
    steps: [
      { cashier: "Hei!", cashier_english: "Hi!", expected: "Hei!", expected_english: "Hi!" },
      { cashier: "Hva skal du ha?", cashier_english: "What would you like?", expected: " Jeg vil gjerne kjøpe en banan. " },
    ],
  });
  assert.equal(scene.steps.length, 2);
  assert.deepEqual(scene.steps[0], { cashier: "Hei!", cashier_english: "Hi!", expected: "Hei!", expected_english: "Hi!" });
  assert.equal(scene.steps[1].expected, "Jeg vil gjerne kjøpe en banan.");
  assert.equal(scene.steps[1].expected_english, "");
});

test("a shop scene without usable steps is refused", () => {
  assert.throws(() => normalizeScenario({ steps: [] }), FormatError);
  assert.throws(() => normalizeScenario({ steps: [{ cashier: "Hei!" }] }), FormatError);
  assert.throws(() => normalizeScenario({}), FormatError);
});

test("the answer check is read as agreed", () => {
  assert.deepEqual(
    normalizeCheck({
      heard: "jeg vil gjerne kjøpe en bana",
      correct: false,
      wrong_words: ["banan"],
      feedback: "Almost! Check this word: banan",
    }),
    {
      heard: "jeg vil gjerne kjøpe en bana",
      correct: false,
      wrong_words: ["banan"],
      feedback: "Almost! Check this word: banan",
    }
  );
  assert.deepEqual(normalizeCheck({ correct: true }), { heard: "", correct: true, wrong_words: [], feedback: "" });
});

test("an answer check without a verdict is refused", () => {
  assert.throws(() => normalizeCheck({ heard: "hei" }), FormatError);
  assert.throws(() => normalizeCheck({ correct: "yes" }), FormatError);
  assert.throws(() => normalizeCheck(null), FormatError);
});
