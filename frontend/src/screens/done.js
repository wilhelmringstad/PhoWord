import { useAppState } from "../lib/hooks.js";
import { href } from "../lib/router.js";
import { streakInfo, todayStatus } from "../lib/store.js";
import { html } from "../lib/ui.js";
import { Bear } from "../ui/bear.js";
import { Icon } from "../ui/icons.js";
import { Button, cx, Flame } from "../ui/parts.js";

const STEPS = [
  { key: "collect", label: "Collect", text: "Saved a new word", to: "/collect", action: "Scan a thing" },
  { key: "practise", label: "Practise", text: "Used a word in the shop", to: "/shop", action: "Practise in the shop" },
  { key: "talk", label: "Talk", text: "Talked with a buddy", to: "/talk", action: "Talk to a buddy" },
];

export function Done() {
  const state = useAppState();
  const today = todayStatus(state);
  const streak = streakInfo(state);
  const done = STEPS.filter((step) => today[step.key]).length;
  const all = done === STEPS.length;
  const next = STEPS.find((step) => !today[step.key]);

  return html`<div class="page page--done">
    <div class="summary">
      <${Bear} mood=${done > 0 ? "cheer" : "idle"} class="summary__bear" />
      <h1 class="summary__title" tabindex="-1" data-page-title>
        ${all
          ? html`<span class="no" lang="nb">Ferdig!</span> Today's session is done.`
          : done > 0
          ? `${done} of 3 steps done today`
          : "Nothing done yet today"}
      </h1>
      <p class="muted">
        ${all
          ? "You collected a word, used it in the shop and talked with a buddy. Come back tomorrow to keep going."
          : "Each step takes a few minutes. You can do the rest now or later today."}
      </p>
      <ol class="donelist">
        ${STEPS.map(
          (step, index) => html`<li key=${step.key} class=${cx("donelist__item", today[step.key] && "is-done")}>
            <span class="donelist__mark">${today[step.key] ? html`<${Icon} name="check" size=${16} />` : index + 1}</span>
            <span class="donelist__text">
              <strong>${step.label}</strong>
              <span class="muted small">${today[step.key] ? step.text : "Not done yet"}</span>
            </span>
            ${!today[step.key] && html`<a class="link" href=${href(step.to)}>${step.action}</a>`}
          </li>`
        )}
      </ol>
      <p class="streak-note">
        <${Flame} lit=${streak.doneToday} size=${28} />
        <span>
          ${streak.doneToday
            ? html`<strong>${streak.current}-day streak.</strong> Today's practice is done.`
            : streak.current > 0
            ? html`<strong>${streak.current}-day streak.</strong> Finish a shop scene or a quiz today to keep it.`
            : html`<strong>No streak yet.</strong> Finish a shop scene or a quiz to start one.`}
        </span>
      </p>
      <div class="summary__actions">
        ${next && !streak.doneToday
          ? html`<${Button} href=${href("/shop")} variant="primary" size="lg" iconEnd="arrow-right">Practise in the shop<//>
              <${Button} href=${href("/")}>Back to home<//>`
          : html`<${Button} href=${href("/")} variant="primary" size="lg">Back to home<//>`}
        <${Button} href=${href("/words")}>See my words<//>
        <${Button} href=${href("/progress")} variant="quiet">My progress<//>
      </div>
    </div>
  </div>`;
}
