import { useAppState, useRuntime } from "../lib/hooks.js";
import { href, navigate } from "../lib/router.js";
import { activeSession, dismissToast, openSettings, streakInfo, todayStatus, updateSession } from "../lib/store.js";
import { html } from "../lib/ui.js";
import { Icon } from "./icons.js";
import { cx, Flame, IconButton, Steps, WeekStrip } from "./parts.js";

const NAV_KEY = {
  "/": "home",
  "/collect": "collect",
  "/shop": "shop",
  "/talk": "talk",
  "/words": "words",
  "/quiz": "words",
  "/progress": "progress",
  "/done": "progress",
};

export const SESSION_STEP = {
  "/collect": "collect",
  "/shop": "practise",
  "/talk": "talk",
};

export const STEP_ROUTE = {
  collect: "/collect",
  practise: "/shop",
  talk: "/talk",
};

export function streakLine(streak) {
  if (streak.doneToday) {
    return "Today's practice is done.";
  }
  if (streak.atRisk) {
    return "Practise today to keep it.";
  }
  return "Finish a shop scene or a quiz to start.";
}

export function streakTitle(streak) {
  return streak.current > 0 ? `${streak.current}-day streak` : "No streak yet";
}

function ModeBadge() {
  const run = useRuntime();
  const state = useAppState();
  const open = () => openSettings(true);
  const badges = [];
  if (run.serverProblem) {
    badges.push(html`<button type="button" class="mode mode--problem" onClick=${open}>
      <${Icon} name="alert" size=${16} /><span>Server offline</span>
    </button>`);
  }
  if (state.settings.testDate) {
    badges.push(html`<button type="button" class="mode mode--demo" onClick=${open}>
      <span>Test date ${state.settings.testDate.slice(5)}</span>
    </button>`);
  }
  return badges.length ? html`<div class="modes">${badges}</div>` : null;
}

function NavLink({ to, active, icon, step, done, count, children }) {
  return html`<a class=${cx("nav-link", active && "is-active")} href=${href(to)} aria-current=${active ? "page" : null}>
    ${step
      ? html`<span class=${cx("nav-step", done && "is-done")}>${done ? html`<${Icon} name="check" size=${14} />` : step}</span>`
      : html`<${Icon} name=${icon} />`}
    <span class="nav-link__label">${children}</span>
    ${done && html`<span class="visually-hidden"> (done today)</span>`}
    ${count > 0 && html`<span class="nav-count">${count}</span>`}
  </a>`;
}

export function Sidebar({ route }) {
  const state = useAppState();
  const run = useRuntime();
  const key = NAV_KEY[route.path];
  const today = todayStatus(state);
  const streak = streakInfo(state);
  return html`<header class="sidebar">
    <a class="sidebar__brand" href=${href("/")} aria-label="PhoWord home">
      <img src="assets/logo/phoword-logo.svg" alt="PhoWord" width="173" height="48" />
    </a>
    <nav class="sidebar__nav" aria-label="Main">
      <${NavLink} to="/" icon="home" active=${key === "home"}>Home<//>
      <p class="nav-label">Learn</p>
      <${NavLink} to="/collect" step="1" done=${today.collect} active=${key === "collect"}>Collect<//>
      <${NavLink} to="/shop" step="2" done=${today.practise} active=${key === "shop"}>Practise<//>
      <${NavLink} to="/talk" step="3" done=${today.talk} active=${key === "talk"}>Talk<//>
      <p class="nav-label">You</p>
      <${NavLink} to="/words" icon="words" count=${state.words.length} active=${key === "words"}>My words<//>
      <${NavLink} to="/progress" icon="progress" active=${key === "progress"}>Progress<//>
    </nav>
    <div class="sidebar__foot">
      <a class="streak-mini" href=${href("/progress")}>
        <span class="streak-mini__top">
          <${Flame} lit=${streak.doneToday} size=${30} />
          <span>
            <strong>${streakTitle(streak)}</strong>
            <span class="streak-mini__line">${streakLine(streak)}</span>
          </span>
        </span>
        <${WeekStrip} week=${streak.week} />
      </a>
      <div class="sidebar__meta">
        <${ModeBadge} />
        ${run.mode === "live" && !run.serverProblem && html`<span class="mode mode--live"><span class="mode__dot"></span>Server connected</span>`}
        <${IconButton} icon="settings" label="Settings" class="sidebar__settings" onClick=${() => openSettings(true)} />
      </div>
    </div>
  </header>`;
}

export function TopBar() {
  const state = useAppState();
  const streak = streakInfo(state);
  return html`<header class="topbar">
    <a class="topbar__brand" href=${href("/")} aria-label="PhoWord home">
      <img class="topbar__mark" src="assets/logo/phoword-mark.svg" alt="" width="36" height="36" />
      <img class="topbar__word" src="assets/logo/phoword-wordmark.svg" alt="PhoWord" width="109" height="22" />
    </a>
    <div class="topbar__right">
      <${ModeBadge} />
      <a class=${cx("streak-chip", streak.doneToday && "is-done")} href=${href("/progress")} aria-label=${`${streak.current}-day streak. ${streakLine(streak)}`}>
        <${Flame} lit=${streak.doneToday} size=${22} /><span>${streak.current}</span>
      </a>
      <${IconButton} icon="settings" label="Settings" onClick=${() => openSettings(true)} />
    </div>
  </header>`;
}

export function TabBar({ route }) {
  const state = useAppState();
  const key = NAV_KEY[route.path];
  const today = todayStatus(state);
  const tabs = [
    { key: "home", to: "/", icon: "home", label: "Home" },
    { key: "collect", to: "/collect", icon: "camera", label: "Collect", done: today.collect },
    { key: "shop", to: "/shop", icon: "shop", label: "Practise", done: today.practise },
    { key: "talk", to: "/talk", icon: "talk", label: "Talk", done: today.talk },
    { key: "words", to: "/words", icon: "words", label: "Words" },
  ];
  return html`<nav class="tabbar" aria-label="Main">
    ${tabs.map(
      (tab) => html`<a
        key=${tab.key}
        class=${cx("tab", key === tab.key && "is-active")}
        href=${href(tab.to)}
        aria-current=${key === tab.key ? "page" : null}
      >
        <span class="tab__icon">
          <${Icon} name=${tab.icon} size=${24} />
          ${tab.done && html`<span class="tab__done"><${Icon} name="check" size=${10} /></span>`}
        </span>
        <span class="tab__label">${tab.label}</span>
        ${tab.done && html`<span class="visually-hidden"> (done today)</span>`}
      </a>`
    )}
  </nav>`;
}

export function SessionBar({ route }) {
  const state = useAppState();
  const today = todayStatus(state);
  const leave = () => {
    if (activeSession(state)) {
      updateSession({ paused: true });
    }
    navigate("/");
  };
  return html`<header class="sessionbar">
    <a class="sessionbar__brand" href=${href("/")} onClick=${(event) => {
      event.preventDefault();
      leave();
    }} aria-label="Save and go to PhoWord home">
      <img src="assets/logo/phoword-mark.svg" alt="" width="36" height="36" />
    </a>
    <${Steps} status=${today} current=${SESSION_STEP[route.path]} />
    <button type="button" class="link-btn sessionbar__exit" onClick=${leave}>Save and exit</button>
  </header>`;
}

export function Toasts() {
  const toasts = useRuntime().toasts;
  return html`<div class="toasts" role="status" aria-live="polite">
    ${toasts.map(
      (toast) => html`<div key=${toast.id} class=${cx("toast", `toast--${toast.tone}`)}>
        <span>${toast.text}</span>
        <${IconButton} icon="close" label="Dismiss" size=${18} onClick=${() => dismissToast(toast.id)} />
      </div>`
    )}
  </div>`;
}
