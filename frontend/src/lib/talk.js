export function talkLines(word) {
  const lines = [{ key: "hi", label: "Say hi", norwegian: "Hei! Hva heter du?", english: "Hi! What's your name?" }];
  if (word) {
    lines.push({
      key: "word",
      label: "Use your new word",
      norwegian: `Jeg har lært et nytt ord: ${word.norwegian}.`,
      english: word.english ? `I have learned a new word: ${word.english}.` : "I have learned a new word.",
    });
    lines.push({ key: "check", label: "Ask for help", norwegian: "Sa jeg det riktig?", english: "Did I say it right?" });
  } else {
    lines.push({
      key: "teach",
      label: "Ask for a word",
      norwegian: "Kan du lære meg et norsk ord?",
      english: "Can you teach me a Norwegian word?",
    });
  }
  lines.push({
    key: "question",
    label: "Ask a question",
    norwegian: "Hvor pleier du å handle mat?",
    english: "Where do you usually buy food?",
  });
  lines.push({ key: "bye", label: "Say goodbye", norwegian: "Takk for praten. Ha det bra!", english: "Thanks for the chat. Goodbye!" });
  return lines;
}

export const BUDDY_TIPS = [
  "Speak slowly and answer in Norwegian first.",
  "Say the learner's word back, so they hear it from you.",
  "Teach one new word before you say goodbye.",
];
