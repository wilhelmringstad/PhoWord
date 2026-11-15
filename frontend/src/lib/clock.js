import { dayKey, parseDayKey } from "./streak.js";

let override = null;

export function setDateOverride(key) {
  override = /^\d{4}-\d{2}-\d{2}$/.test(String(key || "")) ? key : null;
}

export function now() {
  const real = new Date();
  if (!override) {
    return real;
  }
  const date = parseDayKey(override);
  date.setHours(real.getHours(), real.getMinutes(), real.getSeconds(), real.getMilliseconds());
  return date;
}

export function todayKey() {
  return dayKey(now());
}
