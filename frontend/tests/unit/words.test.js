import assert from "node:assert/strict";
import { test } from "node:test";
import {
  exactMatch,
  filterWords,
  findWord,
  fold,
  isLearned,
  makeCustomWord,
  markCorrect,
  normalizeText,
  searchWords,
  splitArticle,
  tillSentence,
  upsertWord,
  wordId,
} from "../../src/lib/words.js";
import { SAMPLE_WORDS } from "../../src/lib/demo.js";

const banana = SAMPLE_WORDS[0];

test("the five model classes keep their exact keys", () => {
  assert.deepEqual(
    SAMPLE_WORDS.map((word) => [word.object, word.norwegian, word.english]),
    [
      ["banana", "en banan", "a banana"],
      ["apple", "et eple", "an apple"],
      ["energy_drink", "en energidrikk", "an energy drink"],
      ["chewing_gum", "en pakke tyggegummi", "a pack of chewing gum"],
      ["health_supplement", "en flaske tran", "a bottle of cod liver oil"],
    ]
  );
});

test("text is compared without case and punctuation", () => {
  assert.equal(normalizeText("  Jeg vil gjerne kjøpe en banan. "), "jeg vil gjerne kjøpe en banan");
  assert.equal(normalizeText("«Hei!»"), "hei");
  assert.equal(normalizeText(null), "");
});

test("folding lets a keyboard without Norwegian letters match", () => {
  assert.equal(fold("Kjøpe"), "kjope");
  assert.equal(fold("å lære"), "a laere");
  assert.equal(fold("café"), "cafe");
});

test("model words use the class key as id and own words get a stable id", () => {
  assert.equal(wordId(banana), "banana");
  assert.equal(wordId({ object: null, norwegian: "en Appelsin" }), "custom:en-appelsin");
  assert.equal(wordId({ object: null, norwegian: "et brød" }), "custom:et-brod");
});

test("the article is split from the noun", () => {
  assert.deepEqual(splitArticle("en banan"), { article: "en", rest: "banan" });
  assert.deepEqual(splitArticle("et eple"), { article: "et", rest: "eple" });
  assert.deepEqual(splitArticle("ei bok"), { article: "ei", rest: "bok" });
  assert.deepEqual(splitArticle("en pakke tyggegummi"), { article: "en", rest: "pakke tyggegummi" });
  assert.deepEqual(splitArticle("tran"), { article: "", rest: "tran" });
  assert.deepEqual(splitArticle("en"), { article: "", rest: "en" });
});

test("the till sentence comes from the API and falls back for own words", () => {
  assert.deepEqual(tillSentence(banana), {
    norwegian: "Jeg vil gjerne kjøpe en banan.",
    english: "I would like to buy a banana.",
  });
  assert.deepEqual(tillSentence({ norwegian: "en appelsin", english: "an orange" }), {
    norwegian: "En appelsin, takk.",
    english: "An orange, please.",
  });
});

test("an own word without an article gets a plain sentence", () => {
  assert.deepEqual(tillSentence({ norwegian: "takk", english: "thanks" }), { norwegian: "Takk.", english: "Thanks." });
  assert.deepEqual(tillSentence({ norwegian: "Tusen takk!", english: "" }), { norwegian: "Tusen takk.", english: "" });
  assert.equal(makeCustomWord("skål", "cheers").sentence, "Skål.");
});

test("an own word is tidied and gets a sentence", () => {
  const word = makeCustomWord("  en   appelsin ", " an orange ");
  assert.equal(word.object, null);
  assert.equal(word.norwegian, "en appelsin");
  assert.equal(word.english, "an orange");
  assert.equal(word.sentence, "En appelsin, takk.");
});

test("search finds words in English and Norwegian", () => {
  assert.equal(searchWords(SAMPLE_WORDS, "banana")[0].object, "banana");
  assert.equal(searchWords(SAMPLE_WORDS, "eple")[0].object, "apple");
  assert.equal(searchWords(SAMPLE_WORDS, "energy")[0].object, "energy_drink");
  assert.equal(searchWords(SAMPLE_WORDS, "gum")[0].object, "chewing_gum");
  assert.equal(searchWords(SAMPLE_WORDS, "tran")[0].object, "health_supplement");
  assert.equal(searchWords(SAMPLE_WORDS, "cod liver")[0].object, "health_supplement");
  assert.deepEqual(searchWords(SAMPLE_WORDS, "orange"), []);
  assert.deepEqual(searchWords(SAMPLE_WORDS, "  "), []);
});

test("an exact match ignores the article", () => {
  assert.equal(exactMatch(SAMPLE_WORDS, "Banan").object, "banana");
  assert.equal(exactMatch(SAMPLE_WORDS, "en banan").object, "banana");
  assert.equal(exactMatch(SAMPLE_WORDS, "apple").object, "apple");
  assert.equal(exactMatch(SAMPLE_WORDS, "ban"), null);
});

test("a word is looked up by its class key", () => {
  assert.equal(findWord(SAMPLE_WORDS, "energy_drink").norwegian, "en energidrikk");
  assert.equal(findWord(SAMPLE_WORDS, "pizza"), null);
});

test("the same word is only saved once", () => {
  const first = upsertWord([], banana, "camera", "2026-11-13T10:00:00.000Z");
  assert.equal(first.added, true);
  assert.equal(first.words.length, 1);
  assert.equal(first.entry.id, "banana");
  assert.equal(first.entry.source, "camera");
  assert.equal(first.entry.learnedAt, null);
  const second = upsertWord(first.words, { ...banana }, "upload", "2026-11-13T11:00:00.000Z");
  assert.equal(second.added, false);
  assert.equal(second.words.length, 1);
  assert.equal(second.entry.addedAt, "2026-11-13T10:00:00.000Z");
});

test("new words go first and own words do not collide", () => {
  let list = upsertWord([], banana, "camera", "t1").words;
  list = upsertWord(list, makeCustomWord("en appelsin", "an orange"), "typed", "t2").words;
  list = upsertWord(list, makeCustomWord("En Appelsin", "orange"), "typed", "t3").words;
  assert.deepEqual(
    list.map((entry) => entry.id),
    ["custom:en-appelsin", "banana"]
  );
});

test("a correct answer makes a word learned and keeps the first date", () => {
  const list = upsertWord([], banana, "camera", "t1").words;
  assert.equal(isLearned(list[0]), false);
  const once = markCorrect(list, "banana", "2026-11-13T10:00:00.000Z");
  assert.equal(isLearned(once[0]), true);
  assert.equal(once[0].correct, 1);
  const twice = markCorrect(once, "banana", "2026-11-14T10:00:00.000Z");
  assert.equal(twice[0].correct, 2);
  assert.equal(twice[0].learnedAt, "2026-11-13T10:00:00.000Z");
  assert.equal(markCorrect(list, "apple", "t")[0].correct, 0);
});

test("filters split new and learned words", () => {
  let list = upsertWord([], banana, "camera", "t1").words;
  list = upsertWord(list, SAMPLE_WORDS[1], "camera", "t2").words;
  list = markCorrect(list, "banana", "t3");
  assert.deepEqual(filterWords(list, "all").map((entry) => entry.id), ["apple", "banana"]);
  assert.deepEqual(filterWords(list, "new").map((entry) => entry.id), ["apple"]);
  assert.deepEqual(filterWords(list, "learned").map((entry) => entry.id), ["banana"]);
});
