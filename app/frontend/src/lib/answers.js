import { fold, normalizeText } from "./words.js";

export function tokenize(value) {
  const text = normalizeText(value);
  return text ? text.split(" ") : [];
}

function matchedExpectedIndexes(expected, heard) {
  const a = expected.map(fold);
  const b = heard.map(fold);
  const table = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const matched = new Set();
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      matched.add(i);
      i += 1;
      j += 1;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      i += 1;
    } else {
      j += 1;
    }
  }
  return matched;
}

export function compareAnswer(expected, heard) {
  const expectedTokens = tokenize(expected);
  const heardTokens = tokenize(heard);
  const matched = matchedExpectedIndexes(expectedTokens, heardTokens);
  const wrongWords = expectedTokens.filter((_, index) => !matched.has(index));
  return {
    heard: normalizeText(heard),
    correct: expectedTokens.length > 0 && wrongWords.length === 0,
    wrong_words: wrongWords,
  };
}

export function feedbackLine(result) {
  if (result.correct) {
    return "Riktig! Well done.";
  }
  if (!result.wrong_words.length) {
    return "Almost! Try the whole sentence once more.";
  }
  const label = result.wrong_words.length === 1 ? "this word" : "these words";
  return `Almost! Check ${label}: ${result.wrong_words.join(", ")}`;
}

export function highlightParts(sentence, wrongWords) {
  const wrong = new Set((wrongWords || []).map(fold));
  return String(sentence || "")
    .split(/(\s+)/)
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      wrong: part.trim().length > 0 && wrong.has(fold(part)),
    }));
}
