const ARTICLES = ["en", "et", "ei"];

export function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[.,!?;:"“”«»()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function fold(value) {
  return normalizeText(value)
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .replace(/å/g, "a")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function capitalize(value) {
  const text = String(value || "").trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "";
}

export function wordId(word) {
  if (word.object) {
    return String(word.object);
  }
  return `custom:${fold(word.norwegian).replace(/\s+/g, "-")}`;
}

export function splitArticle(norwegian) {
  const text = String(norwegian || "").trim();
  const [first, ...rest] = text.split(/\s+/);
  if (rest.length && ARTICLES.includes(first.toLowerCase())) {
    return { article: first, rest: rest.join(" ") };
  }
  return { article: "", rest: text };
}

export function isThing(word) {
  return Boolean(word.object || splitArticle(word.norwegian).article);
}

function sentenceStart(value) {
  return capitalize(String(value || "").replace(/[.!?,;:\s]+$/, ""));
}

export function tillSentence(word) {
  if (word.sentence) {
    return { norwegian: word.sentence, english: word.sentence_english || "" };
  }
  const ending = isThing(word) ? [", takk.", ", please."] : [".", "."];
  return {
    norwegian: `${sentenceStart(word.norwegian)}${ending[0]}`,
    english: word.english ? `${sentenceStart(word.english)}${ending[1]}` : "",
  };
}

export function makeCustomWord(norwegian, english) {
  const word = {
    object: null,
    norwegian: String(norwegian || "").trim().replace(/\s+/g, " "),
    english: String(english || "").trim().replace(/\s+/g, " "),
    sentence: "",
    sentence_english: "",
  };
  const sentence = tillSentence(word);
  word.sentence = sentence.norwegian;
  word.sentence_english = sentence.english;
  return word;
}

export function findWord(list, key) {
  return (list || []).find((word) => wordId(word) === key || word.object === key) || null;
}

export function searchWords(list, query) {
  const needle = fold(query);
  if (!needle) {
    return [];
  }
  const scored = [];
  for (const word of list || []) {
    const english = fold(word.english);
    const norwegian = fold(word.norwegian);
    const bareEnglish = english.replace(/^(a|an|the)\s+/, "");
    const bareNorwegian = fold(splitArticle(word.norwegian).rest);
    const objectName = fold(String(word.object || "").replace(/_/g, " "));
    const fields = [english, bareEnglish, norwegian, bareNorwegian, objectName].filter(Boolean);
    let score = 0;
    for (const field of fields) {
      if (field === needle) {
        score = Math.max(score, 3);
      } else if (field.startsWith(needle) || field.split(" ").some((part) => part.startsWith(needle))) {
        score = Math.max(score, 2);
      } else if (needle.length >= 3 && field.includes(needle)) {
        score = Math.max(score, 1);
      }
    }
    if (score > 0) {
      scored.push({ word, score });
    }
  }
  return scored.sort((a, b) => b.score - a.score).map((entry) => entry.word);
}

export function exactMatch(list, query) {
  const needle = fold(query);
  if (!needle) {
    return null;
  }
  return (
    (list || []).find((word) => {
      const english = fold(word.english);
      const norwegian = fold(word.norwegian);
      return (
        english === needle ||
        norwegian === needle ||
        english.replace(/^(a|an|the)\s+/, "") === needle ||
        fold(splitArticle(word.norwegian).rest) === needle
      );
    }) || null
  );
}

export function upsertWord(words, word, source, timestamp) {
  const id = wordId(word);
  const existing = (words || []).find((entry) => entry.id === id);
  if (existing) {
    return { words, entry: existing, added: false };
  }
  const sentence = tillSentence(word);
  const entry = {
    id,
    object: word.object || null,
    norwegian: word.norwegian,
    english: word.english || "",
    sentence: sentence.norwegian,
    sentence_english: sentence.english,
    source: source || "camera",
    addedAt: timestamp,
    learnedAt: null,
    correct: 0,
  };
  return { words: [entry, ...(words || [])], entry, added: true };
}

export function markCorrect(words, id, timestamp) {
  return (words || []).map((entry) =>
    entry.id === id
      ? { ...entry, correct: (entry.correct || 0) + 1, learnedAt: entry.learnedAt || timestamp }
      : entry
  );
}

export function isLearned(entry) {
  return Boolean(entry && entry.learnedAt);
}

export function filterWords(words, filter) {
  if (filter === "new") {
    return (words || []).filter((entry) => !isLearned(entry));
  }
  if (filter === "learned") {
    return (words || []).filter((entry) => isLearned(entry));
  }
  return words || [];
}
