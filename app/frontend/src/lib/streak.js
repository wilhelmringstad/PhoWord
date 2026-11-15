const DAY_LABELS = ["man", "tir", "ons", "tor", "fre", "lør", "søn"];
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function pad(value) {
  return String(value).padStart(2, "0");
}

export function dayKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseDayKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(key, amount) {
  const date = parseDayKey(key);
  date.setDate(date.getDate() + amount);
  return dayKey(date);
}

export function practisedDays(days) {
  return Object.keys(days || {})
    .filter((key) => days[key] && days[key].practise)
    .sort();
}

export function currentStreak(days, todayKey) {
  const done = new Set(practisedDays(days));
  let cursor = done.has(todayKey) ? todayKey : addDays(todayKey, -1);
  let count = 0;
  while (done.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function bestStreak(days) {
  const keys = practisedDays(days);
  let best = 0;
  let run = 0;
  let previous = null;
  for (const key of keys) {
    run = previous && addDays(previous, 1) === key ? run + 1 : 1;
    best = Math.max(best, run);
    previous = key;
  }
  return best;
}

export function practisedToday(days, todayKey) {
  return Boolean(days && days[todayKey] && days[todayKey].practise);
}

export function streakAtRisk(days, todayKey) {
  return !practisedToday(days, todayKey) && currentStreak(days, todayKey) > 0;
}

export function weekStrip(days, todayKey) {
  const today = parseDayKey(todayKey);
  const mondayOffset = (today.getDay() + 6) % 7;
  const monday = addDays(todayKey, -mondayOffset);
  return DAY_LABELS.map((label, index) => {
    const key = addDays(monday, index);
    return {
      key,
      label,
      name: DAY_NAMES[index],
      done: practisedToday(days, key),
      isToday: key === todayKey,
      isFuture: key > todayKey,
    };
  });
}

export function recentDays(days, todayKey, length) {
  const result = [];
  for (let offset = length - 1; offset >= 0; offset -= 1) {
    const key = addDays(todayKey, -offset);
    const date = parseDayKey(key);
    result.push({
      key,
      dayOfMonth: date.getDate(),
      label: DAY_LABELS[(date.getDay() + 6) % 7],
      name: DAY_NAMES[(date.getDay() + 6) % 7],
      done: practisedToday(days, key),
      isToday: key === todayKey,
    });
  }
  return result;
}
