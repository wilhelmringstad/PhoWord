import { dayKey } from "./streak.js";

export function now() {
  return new Date();
}

export function todayKey() {
  return dayKey(now());
}
