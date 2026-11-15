import { bestStreak } from "./streak.js";

export function buildBadges(state, knownWords) {
  const scannable = (knownWords || []).filter((word) => word.object).map((word) => word.object);
  const collected = new Set(state.words.filter((entry) => entry.object).map((entry) => entry.object));
  const allCollected = scannable.length > 0 && scannable.every((key) => collected.has(key));
  const best = bestStreak(state.days);
  return [
    {
      id: "first-word",
      icon: "camera",
      title: "First word",
      hint: "Save your first word",
      earned: state.words.length > 0,
    },
    {
      id: "at-the-till",
      icon: "shop",
      title: "At the till",
      hint: "Finish a shop scene",
      earned: (state.stats.scenes || 0) > 0,
    },
    {
      id: "said-hei",
      icon: "talk",
      title: "Said hei",
      hint: "Talk with a buddy",
      earned: (state.stats.talks || 0) > 0,
    },
    {
      id: "all-things",
      icon: "star",
      title: scannable.length ? `All ${scannable.length} things` : "Every thing",
      hint: "Collect every thing the camera knows",
      earned: allCollected,
    },
    {
      id: "streak-3",
      icon: "flame",
      title: "3-day streak",
      hint: "Practise 3 days in a row",
      earned: best >= 3,
    },
    {
      id: "streak-7",
      icon: "flame",
      title: "7-day streak",
      hint: "Practise 7 days in a row",
      earned: best >= 7,
    },
  ];
}
