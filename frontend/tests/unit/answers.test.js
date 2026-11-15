import assert from "node:assert/strict";
import { test } from "node:test";
import { compareAnswer, feedbackLine, highlightParts, tokenize } from "../../src/lib/answers.js";

const sentence = "Jeg vil gjerne kjøpe en banan.";

test("sentences are split into plain words", () => {
  assert.deepEqual(tokenize(sentence), ["jeg", "vil", "gjerne", "kjøpe", "en", "banan"]);
  assert.deepEqual(tokenize(""), []);
});

test("the right sentence is correct whatever the case and punctuation", () => {
  const result = compareAnswer(sentence, "jeg vil gjerne kjøpe en banan");
  assert.equal(result.correct, true);
  assert.deepEqual(result.wrong_words, []);
  assert.equal(result.heard, "jeg vil gjerne kjøpe en banan");
  assert.equal(compareAnswer("Hei!", "HEI").correct, true);
  assert.equal(compareAnswer("Takk, ha det!", "takk ha det").correct, true);
});

test("a cut-off word is pointed out", () => {
  const result = compareAnswer(sentence, "jeg vil gjerne kjøpe en bana");
  assert.equal(result.correct, false);
  assert.deepEqual(result.wrong_words, ["banan"]);
  assert.equal(feedbackLine(result), "Almost! Check this word: banan");
});

test("missing words are listed in sentence order", () => {
  const result = compareAnswer(sentence, "jeg kjøpe banan");
  assert.equal(result.correct, false);
  assert.deepEqual(result.wrong_words, ["vil", "gjerne", "en"]);
  assert.equal(feedbackLine(result), "Almost! Check these words: vil, gjerne, en");
});

test("an empty answer is never correct", () => {
  const result = compareAnswer(sentence, "");
  assert.equal(result.correct, false);
  assert.equal(result.wrong_words.length, 6);
  assert.equal(compareAnswer("", "hei").correct, false);
});

test("typing o for ø still counts", () => {
  assert.equal(compareAnswer(sentence, "Jeg vil gjerne kjope en banan").correct, true);
});

test("extra words do not hide the right ones", () => {
  assert.equal(compareAnswer("Nei takk.", "eh nei takk da").correct, true);
});

test("feedback lines match the outcome", () => {
  assert.equal(feedbackLine({ correct: true, wrong_words: [] }), "Riktig! Well done.");
  assert.equal(feedbackLine({ correct: false, wrong_words: [] }), "Almost! Try the whole sentence once more.");
});

test("wrong words are marked inside the sentence", () => {
  const parts = highlightParts(sentence, ["banan"]);
  assert.equal(parts.map((part) => part.text).join(""), sentence);
  assert.deepEqual(
    parts.filter((part) => part.wrong).map((part) => part.text),
    ["banan."]
  );
  assert.equal(highlightParts(sentence, []).some((part) => part.wrong), false);
});
