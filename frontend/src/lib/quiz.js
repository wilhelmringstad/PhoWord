import { fold, isLearned, splitArticle } from "./words.js";

export const EXTRA_WORDS = [
  { norwegian: "en pose", english: "a bag" },
  { norwegian: "en kopp", english: "a cup" },
  { norwegian: "et brød", english: "a loaf of bread" },
  { norwegian: "et glass", english: "a glass" },
  { norwegian: "en kvittering", english: "a receipt" },
  { norwegian: "et egg", english: "an egg" },
];

function shuffle(list, random) {
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

function distractors(pool, field, correct, count, random) {
  const seen = new Set([fold(correct)]);
  const picked = [];
  for (const candidate of shuffle(pool, random)) {
    const label = candidate[field];
    if (!label || seen.has(fold(label))) {
      continue;
    }
    seen.add(fold(label));
    picked.push(label);
    if (picked.length === count) {
      break;
    }
  }
  return picked;
}

function typesFor(word, listening) {
  const types = [];
  if (word.english) {
    types.push("to-norwegian", "to-english");
  }
  if (splitArticle(word.norwegian).article) {
    types.push("article");
  }
  if (listening) {
    types.push("listen");
  }
  return types;
}

function buildQuestion(word, type, pool, random, index) {
  const base = { id: `${word.id}-${type}-${index}`, wordId: word.id, type, norwegian: word.norwegian, english: word.english };
  if (type === "article") {
    const parts = splitArticle(word.norwegian);
    const article = parts.article.toLowerCase();
    return {
      ...base,
      instruction: "Which little word goes in front?",
      prompt: parts.rest,
      promptLanguage: "nb",
      optionLanguage: "nb",
      options: article === "ei" ? ["en", "ei", "et"] : ["en", "et"],
      answer: article,
    };
  }
  if (type === "to-english") {
    const wrong = distractors(pool, "english", word.english, 3, random);
    return {
      ...base,
      instruction: "What does this mean?",
      prompt: word.norwegian,
      promptLanguage: "nb",
      optionLanguage: "en",
      options: shuffle([word.english, ...wrong], random),
      answer: word.english,
    };
  }
  const wrong = distractors(pool, "norwegian", word.norwegian, 3, random);
  const options = shuffle([word.norwegian, ...wrong], random);
  if (type === "listen") {
    return {
      ...base,
      instruction: "Listen. Which word do you hear?",
      prompt: "",
      promptLanguage: "nb",
      optionLanguage: "nb",
      options,
      answer: word.norwegian,
    };
  }
  return {
    ...base,
    instruction: "How do you say this in Norwegian?",
    prompt: word.english,
    promptLanguage: "en",
    optionLanguage: "nb",
    options,
    answer: word.norwegian,
  };
}

export function buildQuiz(savedWords, knownWords, settings = {}) {
  const random = settings.random || Math.random;
  const listening = Boolean(settings.listening);
  const maxQuestions = settings.max || 8;
  const saved = savedWords || [];
  const targets = shuffle(saved, random)
    .sort((a, b) => Number(isLearned(a)) - Number(isLearned(b)) || (a.correct || 0) - (b.correct || 0))
    .slice(0, 5);
  const pool = [...saved, ...(knownWords || []), ...EXTRA_WORDS];
  const plans = targets
    .map((word) => ({ word, types: shuffle(typesFor(word, listening), random) }))
    .filter((plan) => plan.types.length > 0);
  if (!plans.length) {
    return [];
  }
  const perWord = plans.length === 1 ? 4 : 2;
  const questions = [];
  for (let round = 0; round < perWord; round += 1) {
    for (const plan of plans) {
      if (questions.length >= maxQuestions) {
        break;
      }
      const type = plan.types[round];
      if (type) {
        questions.push(buildQuestion(plan.word, type, pool, random, questions.length));
      }
    }
  }
  return questions;
}

export function scoreQuiz(questions, answers) {
  const perWord = new Map();
  let correct = 0;
  questions.forEach((question) => {
    const right = answers[question.id] === question.answer;
    if (right) {
      correct += 1;
    }
    const tally = perWord.get(question.wordId) || { asked: 0, right: 0 };
    tally.asked += 1;
    tally.right += right ? 1 : 0;
    perWord.set(question.wordId, tally);
  });
  const learnedWordIds = [...perWord.entries()].filter(([, tally]) => tally.asked > 0 && tally.right === tally.asked).map(([id]) => id);
  return { correct, total: questions.length, learnedWordIds };
}
