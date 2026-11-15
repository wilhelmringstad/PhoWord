export class FormatError extends Error {
  constructor(message) {
    super(message);
    this.name = "FormatError";
  }
}

function text(value) {
  return value === null || value === undefined ? "" : String(value).trim();
}

function fraction(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return null;
  }
  const scaled = number > 1 ? number / 100 : number;
  return Math.min(1, Math.max(0, scaled));
}

function wordFields(raw) {
  return {
    object: text(raw.object) || null,
    norwegian: text(raw.norwegian),
    english: text(raw.english),
    sentence: text(raw.sentence),
    sentence_english: text(raw.sentence_english),
  };
}

export function normalizeWord(raw) {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const word = wordFields(raw);
  return word.norwegian ? word : null;
}

function keyedWords(source) {
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    return null;
  }
  const entries = Object.keys(source)
    .filter((key) => source[key] && typeof source[key] === "object" && !Array.isArray(source[key]))
    .map((key) => ({ object: key, ...source[key] }));
  return entries.length ? entries : null;
}

export function normalizeWords(raw) {
  const list = Array.isArray(raw) ? raw : raw && Array.isArray(raw.words) ? raw.words : keyedWords(raw && raw.words ? raw.words : raw);
  if (!list) {
    throw new FormatError("The word list has an unexpected shape.");
  }
  return list.map(normalizeWord).filter(Boolean);
}

function normalizeAlternative(item) {
  if (typeof item === "string") {
    return { object: text(item) || null, norwegian: "", confidence: null };
  }
  return {
    object: text(item && item.object) || null,
    norwegian: text(item && item.norwegian),
    confidence: fraction(item && item.confidence),
  };
}

export function normalizeRecognition(raw) {
  const word = raw && typeof raw === "object" ? wordFields(raw) : null;
  if (!word || (!word.norwegian && !word.object)) {
    throw new FormatError("The recognition answer has no word.");
  }
  const confidence = fraction(raw.confidence);
  const alternatives = Array.isArray(raw.alternatives)
    ? raw.alternatives.map(normalizeAlternative).filter((item) => item.object || item.norwegian)
    : [];
  return {
    ...word,
    confidence,
    sure: typeof raw.sure === "boolean" ? raw.sure : confidence === null ? true : confidence >= 0.6,
    alternatives,
  };
}

export function normalizeScenario(raw) {
  const list = Array.isArray(raw) ? raw : raw && Array.isArray(raw.steps) ? raw.steps : null;
  if (!list) {
    throw new FormatError("The shop scene has an unexpected shape.");
  }
  const steps = list
    .map((step) => ({
      cashier: text(step && step.cashier),
      cashier_english: text(step && step.cashier_english),
      expected: text(step && step.expected),
      expected_english: text(step && step.expected_english),
    }))
    .filter((step) => step.expected);
  if (!steps.length) {
    throw new FormatError("The shop scene has no steps.");
  }
  return { steps };
}

export function normalizeCheck(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.correct !== "boolean") {
    throw new FormatError("The answer check has an unexpected shape.");
  }
  return {
    heard: text(raw.heard),
    correct: raw.correct,
    wrong_words: Array.isArray(raw.wrong_words) ? raw.wrong_words.map(text).filter(Boolean) : [],
    feedback: text(raw.feedback),
  };
}
