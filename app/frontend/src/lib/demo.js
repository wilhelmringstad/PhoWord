import { compareAnswer, feedbackLine, tokenize } from "./answers.js";
import { buildScenario } from "./scenario.js";

export const SAMPLE_WORDS = [
  {
    object: "banana",
    norwegian: "en banan",
    english: "a banana",
    sentence: "Jeg vil gjerne kjøpe en banan.",
    sentence_english: "I would like to buy a banana.",
  },
  {
    object: "apple",
    norwegian: "et eple",
    english: "an apple",
    sentence: "Jeg vil gjerne kjøpe et eple.",
    sentence_english: "I would like to buy an apple.",
  },
  {
    object: "energy_drink",
    norwegian: "en energidrikk",
    english: "an energy drink",
    sentence: "Jeg vil gjerne kjøpe en energidrikk.",
    sentence_english: "I would like to buy an energy drink.",
  },
  {
    object: "chewing_gum",
    norwegian: "en pakke tyggegummi",
    english: "a pack of chewing gum",
    sentence: "Jeg vil gjerne kjøpe en pakke tyggegummi.",
    sentence_english: "I would like to buy a pack of chewing gum.",
  },
  {
    object: "health_supplement",
    norwegian: "en flaske tran",
    english: "a bottle of cod liver oil",
    sentence: "Jeg vil gjerne kjøpe en flaske tran.",
    sentence_english: "I would like to buy a bottle of cod liver oil.",
  },
];

const SAMPLE_CONFIDENCE = {
  banana: 0.92,
  apple: 0.88,
  energy_drink: 0.95,
  chewing_gum: 0.81,
  health_supplement: 0.86,
};

const ORDER = SAMPLE_WORDS.map((word) => word.object);

const state = {
  cursor: 0,
  nextSample: "auto",
  spokenTries: {},
};

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function sampleWord(key) {
  return SAMPLE_WORDS.find((word) => word.object === key);
}

function alternativesFor(key, confidences) {
  return ORDER.filter((other) => other !== key)
    .slice(0, confidences.length)
    .map((other, index) => ({
      object: other,
      norwegian: sampleWord(other).norwegian,
      confidence: confidences[index],
    }));
}

export function sampleOptions() {
  return [
    { value: "auto", label: "Next thing in order" },
    ...SAMPLE_WORDS.map((word) => ({ value: word.object, label: word.english })),
    { value: "unsure", label: "An unsure answer" },
  ];
}

export function getNextSample() {
  return state.nextSample;
}

export function setNextSample(value) {
  state.nextSample = value;
}

export async function words() {
  await wait(120);
  return SAMPLE_WORDS.map((word) => ({ ...word }));
}

export async function recognize() {
  await wait(1100);
  const choice = state.nextSample;
  if (choice === "unsure") {
    return {
      ...sampleWord("apple"),
      confidence: 0.41,
      sure: false,
      alternatives: [
        { object: "banana", norwegian: "en banan", confidence: 0.33 },
        { object: "health_supplement", norwegian: "en flaske tran", confidence: 0.14 },
      ],
    };
  }
  let key = choice;
  if (choice === "auto" || !sampleWord(choice)) {
    key = ORDER[state.cursor % ORDER.length];
    state.cursor += 1;
  }
  const confidence = SAMPLE_CONFIDENCE[key];
  const rest = Number((1 - confidence).toFixed(2));
  const first = Number((rest * 0.65).toFixed(2));
  return {
    ...sampleWord(key),
    confidence,
    sure: true,
    alternatives: alternativesFor(key, [first, Number((rest - first).toFixed(2))]),
  };
}

export async function scenario(objectKey) {
  await wait(250);
  const word = sampleWord(objectKey);
  if (!word) {
    const error = new Error(`No sample scene for "${objectKey}".`);
    error.status = 404;
    throw error;
  }
  return buildScenario(word);
}

export async function check({ expected, audio, text }) {
  if (audio) {
    await wait(1300);
    const tokens = tokenize(expected);
    const tries = (state.spokenTries[expected] || 0) + 1;
    state.spokenTries[expected] = tries;
    if (tokens.length >= 4 && tries === 1) {
      const last = tokens[tokens.length - 1];
      const heard = [...tokens.slice(0, -1), last.slice(0, -1)].join(" ");
      const result = { heard, correct: false, wrong_words: [last] };
      return { ...result, feedback: feedbackLine(result) };
    }
    const result = { heard: tokens.join(" "), correct: true, wrong_words: [] };
    return { ...result, feedback: feedbackLine(result) };
  }
  await wait(450);
  const result = compareAnswer(expected, text);
  return { ...result, feedback: feedbackLine(result) };
}

export function reset() {
  state.cursor = 0;
  state.nextSample = "auto";
  state.spokenTries = {};
}
