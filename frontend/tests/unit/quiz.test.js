import assert from "node:assert/strict";
import { test } from "node:test";
import { SAMPLE_WORDS } from "../../src/lib/demo.js";
import { buildQuiz, scoreQuiz } from "../../src/lib/quiz.js";
import { makeCustomWord, upsertWord } from "../../src/lib/words.js";

function seeded(seed) {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

function saved(...words) {
  return words.reduce((list, word, index) => upsertWord(list, word, "camera", `t${index}`).words, []);
}

function checkQuestions(questions) {
  for (const question of questions) {
    assert.ok(question.options.includes(question.answer), `${question.id} has its answer among the options`);
    assert.equal(new Set(question.options).size, question.options.length, `${question.id} has no repeated options`);
    assert.ok(question.options.length >= 2, `${question.id} has at least two options`);
    assert.ok(question.instruction.length > 0);
  }
}

test("no saved words gives no quiz", () => {
  assert.deepEqual(buildQuiz([], SAMPLE_WORDS), []);
});

test("one saved word still gives a short quiz", () => {
  for (let seed = 1; seed <= 25; seed += 1) {
    const questions = buildQuiz(saved(SAMPLE_WORDS[0]), SAMPLE_WORDS, { random: seeded(seed) });
    assert.equal(questions.length, 3);
    assert.deepEqual([...new Set(questions.map((question) => question.type))].sort(), ["article", "to-english", "to-norwegian"]);
    assert.ok(questions.every((question) => question.wordId === "banana"));
    checkQuestions(questions);
  }
});

test("one saved word works even when the app knows no other words", () => {
  const questions = buildQuiz(saved(SAMPLE_WORDS[1]), [], { random: seeded(7) });
  assert.equal(questions.length, 3);
  checkQuestions(questions);
  const meaning = questions.find((question) => question.type === "to-english");
  assert.equal(meaning.options.length, 4);
});

test("two saved words give two questions each", () => {
  for (let seed = 1; seed <= 25; seed += 1) {
    const questions = buildQuiz(saved(SAMPLE_WORDS[0], SAMPLE_WORDS[1]), SAMPLE_WORDS, { random: seeded(seed) });
    assert.equal(questions.length, 4);
    assert.equal(questions.filter((question) => question.wordId === "banana").length, 2);
    assert.equal(questions.filter((question) => question.wordId === "apple").length, 2);
    checkQuestions(questions);
  }
});

test("five saved words stay within eight questions", () => {
  const questions = buildQuiz(saved(...SAMPLE_WORDS), SAMPLE_WORDS, { random: seeded(3) });
  assert.equal(questions.length, 8);
  checkQuestions(questions);
});

test("listening questions only appear when a Norwegian voice exists", () => {
  const without = buildQuiz(saved(SAMPLE_WORDS[0]), SAMPLE_WORDS, { random: seeded(5) });
  assert.equal(without.some((question) => question.type === "listen"), false);
  const withVoice = buildQuiz(saved(SAMPLE_WORDS[0]), SAMPLE_WORDS, { random: seeded(5), listening: true });
  assert.equal(withVoice.length, 4);
  assert.equal(withVoice.filter((question) => question.type === "listen").length, 1);
  checkQuestions(withVoice);
});

test("the article question asks for en or et", () => {
  const questions = buildQuiz(saved(SAMPLE_WORDS[1]), SAMPLE_WORDS, { random: seeded(2) });
  const article = questions.find((question) => question.type === "article");
  assert.equal(article.prompt, "eple");
  assert.equal(article.answer, "et");
  assert.deepEqual(article.options, ["en", "et"]);
});

test("an own word without an English meaning is only asked about its article", () => {
  const questions = buildQuiz(saved(makeCustomWord("en appelsin", "")), SAMPLE_WORDS, { random: seeded(4) });
  assert.deepEqual(
    questions.map((question) => question.type),
    ["article"]
  );
  assert.deepEqual(buildQuiz(saved(makeCustomWord("appelsin", "")), SAMPLE_WORDS, { random: seeded(4) }), []);
});

test("a word is learned only when all its questions are right", () => {
  const questions = buildQuiz(saved(SAMPLE_WORDS[0], SAMPLE_WORDS[1]), SAMPLE_WORDS, { random: seeded(9) });
  const answers = {};
  questions.forEach((question) => {
    answers[question.id] = question.wordId === "banana" ? question.answer : "wrong";
  });
  const score = scoreQuiz(questions, answers);
  assert.equal(score.total, 4);
  assert.equal(score.correct, 2);
  assert.deepEqual(score.learnedWordIds, ["banana"]);
  assert.deepEqual(scoreQuiz(questions, {}).learnedWordIds, []);
});
