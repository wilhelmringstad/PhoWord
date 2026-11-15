import { isThing, tillSentence } from "./words.js";

const ASK_FOR_THING = { cashier: "Hva skal du ha?", cashier_english: "What would you like?" };
const ASK_FOR_WORD = { cashier: "Hvilket ord har du lært i dag?", cashier_english: "Which word have you learned today?" };

export function buildScenario(word) {
  const sentence = tillSentence(word);
  const ask = isThing(word) ? ASK_FOR_THING : ASK_FOR_WORD;
  return {
    steps: [
      {
        cashier: "Hei!",
        cashier_english: "Hi!",
        expected: "Hei!",
        expected_english: "Hi!",
      },
      {
        ...ask,
        expected: sentence.norwegian,
        expected_english: sentence.english,
      },
      {
        cashier: "Trenger du pose?",
        cashier_english: "Do you need a bag?",
        expected: "Nei takk.",
        expected_english: "No thanks.",
      },
      {
        cashier: "Det blir tjue kroner.",
        cashier_english: "That will be twenty kroner.",
        expected: "Takk, ha det!",
        expected_english: "Thanks, bye!",
      },
    ],
  };
}

export function targetStepIndex(steps, word) {
  const sentence = tillSentence(word).norwegian;
  const index = (steps || []).findIndex((step) => step.expected === sentence);
  if (index >= 0) {
    return index;
  }
  const noun = String(word.norwegian || "").toLowerCase();
  return (steps || []).findIndex((step) => String(step.expected || "").toLowerCase().includes(noun));
}
