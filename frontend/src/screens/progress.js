import { buildBadges } from "../lib/badges.js";
import { todayKey } from "../lib/clock.js";
import { useAppState, useRuntime } from "../lib/hooks.js";
import { href } from "../lib/router.js";
import { learnedCount, streakInfo } from "../lib/store.js";
import { recentDays } from "../lib/streak.js";
import { html } from "../lib/ui.js";
import { Coach } from "../ui/bear.js";
import { Icon } from "../ui/icons.js";
import { Button, cx, Flame, Meter, PageHead, WeekStrip } from "../ui/parts.js";
import { streakLine } from "../ui/shell.js";

function plural(value, one, many) {
  return value === 1 ? one : many;
}

function coachLine(streak, words) {
  if (!words) {
    return { title: "Start with one word", text: "Scan a thing, then use the word in the shop. That starts your streak." };
  }
  if (streak.doneToday) {
    return { title: "Bra jobba!", text: "Today counts. Come back tomorrow and the streak grows by one." };
  }
  if (streak.atRisk) {
    return { title: "Keep it going", text: `One shop scene or quiz today keeps your ${streak.current}-day streak.` };
  }
  return { title: "A little every day", text: "Finish one shop scene or one quiz. That is today's practice." };
}

export function Progress() {
  const state = useAppState();
  const run = useRuntime();
  const streak = streakInfo(state);
  const learned = learnedCount(state);
  const total = state.words.length;
  const badges = buildBadges(state, run.knownWords);
  const earned = badges.filter((badge) => badge.earned).length;
  const days = recentDays(state.days, todayKey(), 14);
  const coach = coachLine(streak, total);
  const numbers = [
    { value: total, label: plural(total, "word collected", "words collected") },
    { value: state.stats.scenes || 0, label: plural(state.stats.scenes || 0, "shop scene finished", "shop scenes finished") },
    { value: state.stats.quizzes || 0, label: plural(state.stats.quizzes || 0, "quiz finished", "quizzes finished") },
    { value: state.stats.talks || 0, label: plural(state.stats.talks || 0, "chat with a buddy", "chats with a buddy") },
  ];

  return html`<div class="page page--progress">
    <${PageHead} title="Progress" sub="Your streak, your words and your badges. Saved on this device." />
    <div class="split split--side">
      <div class="stack stack--loose">
        <section class="card streak-hero" aria-labelledby="streak-title">
          <div class="streak-hero__top">
            <${Flame} lit=${streak.doneToday} size=${72} />
            <div>
              <h2 id="streak-title" class="streak-hero__title">
                <span class="streak-hero__count">${streak.current}</span>
                <span>day streak</span>
              </h2>
              <p class="muted">${streakLine(streak)}</p>
            </div>
            <p class="streak-hero__best"><span class="label">Best</span><strong>${streak.best} ${plural(streak.best, "day", "days")}</strong></p>
          </div>
          <${WeekStrip} week=${streak.week} />
          ${!streak.doneToday &&
          html`<div class="row row--wrap">
            <${Button} href=${href(total ? "/shop" : "/collect")} variant="primary" iconEnd="arrow-right">
              ${total ? "Practise now" : "Scan your first thing"}
            <//>
            ${total > 0 && html`<${Button} href=${href("/quiz")} icon="star">Quick quiz<//>`}
          </div>`}
        </section>

        <section class="stack" aria-labelledby="words-progress-title">
          <div class="row row--between">
            <h2 id="words-progress-title">Words</h2>
            <span class="muted small">${learned} of ${total} learned</span>
          </div>
          <${Meter} value=${learned} max=${Math.max(total, 1)} label="Words learned" tone="good" />
          <ul class="stats stats--wide">
            ${numbers.map((item) => html`<li key=${item.label} class="stat"><strong>${item.value}</strong><span>${item.label}</span></li>`)}
          </ul>
        </section>

        <section class="stack" aria-labelledby="days-title">
          <h2 id="days-title">Last 14 days</h2>
          <ol class="days">
            ${days.map(
              (day) => html`<li
                key=${day.key}
                class=${cx("days__day", day.done && "is-done", day.isToday && "is-today")}
                aria-label=${`${day.name} ${day.dayOfMonth}: ${day.done ? "practised" : "no practice"}`}
              >
                <span class="days__label" lang="nb" aria-hidden="true">${day.label}</span>
                <span class="days__dot" aria-hidden="true">${day.done ? html`<${Icon} name="check" size=${14} />` : day.dayOfMonth}</span>
              </li>`
            )}
          </ol>
          <p class="muted small">A day counts when you finish a shop scene or a quiz. Each day counts once. Miss a day and the streak starts again.</p>
        </section>
      </div>

      <aside class="stack">
        <${Coach} title=${coach.title}>${coach.text}<//>
        <section class="card stack" aria-labelledby="badges-title">
          <div class="row row--between">
            <h2 id="badges-title">Badges</h2>
            <span class="muted small">${earned} of ${badges.length}</span>
          </div>
          <ul class="badges">
            ${badges.map(
              (badge) => html`<li key=${badge.id} class=${cx("badge", badge.earned && "is-earned")}>
                <span class="badge__icon"><${Icon} name=${badge.earned ? badge.icon : "lock"} size=${22} /></span>
                <span class="badge__text">
                  <strong>${badge.title}</strong>
                  <span class="muted small">${badge.earned ? "Earned" : badge.hint}</span>
                </span>
              </li>`
            )}
          </ul>
        </section>
      </aside>
    </div>
  </div>`;
}
