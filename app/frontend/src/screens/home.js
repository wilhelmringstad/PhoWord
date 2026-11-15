import { config } from "../../config.js";
import { useAppState } from "../lib/hooks.js";
import { href, navigate } from "../lib/router.js";
import { activeSession, startSession, streakInfo, todayStatus, updateSession } from "../lib/store.js";
import { html } from "../lib/ui.js";
import { Bear } from "../ui/bear.js";
import { Icon } from "../ui/icons.js";
import { Button, cx, Flame, HearButton, ItemArt, Norwegian, WeekStrip } from "../ui/parts.js";
import { STEP_ROUTE, streakLine, streakTitle } from "../ui/shell.js";

const STEP_NUMBER = { collect: 1, practise: 2, talk: 3 };
const STEP_NAME = { collect: "Collect", practise: "Practise", talk: "Talk" };

function greeting({ isNew, paused, today, streak, hasWords }) {
  if (isNew) {
    return `I'm ${config.mascotName}, your bear guide. Hold up a thing, take a photo, and I'll teach you its Norwegian name.`;
  }
  if (paused) {
    return `You stopped at step ${STEP_NUMBER[paused.step]}, ${STEP_NAME[paused.step]}. Pick it up where you left it.`;
  }
  if (today.collect && today.practise && today.talk) {
    return "Bra jobba! All three steps are done today. See you tomorrow.";
  }
  if (streak.doneToday) {
    return "Today's practice is done. Got two minutes for a chat with a buddy?";
  }
  if (streak.atRisk) {
    return `Your ${streak.current}-day streak is waiting. One shop scene or quiz keeps it going.`;
  }
  if (hasWords) {
    return "Use your words today. One shop scene starts your streak.";
  }
  return "Take a photo of a thing near you and get its Norwegian name.";
}

function StepCard({ number, title, text, action, to, primary, done, children }) {
  return html`<article class=${cx("step-card", done && "is-done")}>
    <div class="step-card__art">${children}</div>
    <div class="step-card__body">
      <p class="step-card__step">
        <span class="step-card__num">${done ? html`<${Icon} name="check" size=${14} />` : number}</span>
        ${done ? "Done today" : `Step ${number}`}
      </p>
      <h3 class="step-card__title">${title}</h3>
      <p class="step-card__text">${text}</p>
    </div>
    <${Button} href=${href(to)} variant=${primary ? "primary" : "secondary"} block=${true}>${action}<//>
  </article>`;
}

function TodayCard({ today, cta }) {
  const rows = [
    { key: "collect", label: "Collect a word", to: "/collect" },
    { key: "practise", label: "Practise it in the shop", to: "/shop" },
    { key: "talk", label: "Talk with a buddy", to: "/talk" },
  ];
  const done = rows.filter((row) => today[row.key]).length;
  return html`<section class="card today" aria-labelledby="today-title">
    <div class="row row--between">
      <h2 id="today-title">Today</h2>
      <span class="muted small">${done} of 3 done</span>
    </div>
    <ol class="today__list">
      ${rows.map(
        (row, index) => html`<li key=${row.key}>
          <a class=${cx("today__row", today[row.key] && "is-done")} href=${href(row.to)}>
            <span class="today__mark">${today[row.key] ? html`<${Icon} name="check" size=${16} />` : index + 1}</span>
            <span class="today__label">${row.label}</span>
            ${today[row.key] && html`<span class="visually-hidden"> (done)</span>`}
          </a>
        </li>`
      )}
    </ol>
    ${cta}
  </section>`;
}

export function Home() {
  const state = useAppState();
  const today = todayStatus(state);
  const streak = streakInfo(state);
  const session = activeSession(state);
  const paused = session || null;
  const hasWords = state.words.length > 0;
  const isNew = !hasWords && Object.keys(state.days).length === 0;
  const recent = state.words.slice(0, 4);
  const allDone = today.collect && today.practise && today.talk;

  const begin = () => {
    startSession();
    navigate("/collect");
  };
  const resume = () => {
    updateSession({ paused: false });
    const params = session.step === "practise" && session.wordId ? { word: session.wordId } : undefined;
    navigate(STEP_ROUTE[session.step] || "/collect", params);
  };

  const mainAction = paused
    ? html`<${Button} variant="primary" size="lg" iconEnd="arrow-right" onClick=${resume}>
        Continue: step ${STEP_NUMBER[paused.step]} · ${STEP_NAME[paused.step]}
      <//>`
    : isNew
    ? html`<${Button} variant="primary" size="lg" icon="camera" onClick=${begin}>Scan your first thing<//>`
    : allDone
    ? html`<${Button} variant="primary" size="lg" href=${href("/shop")} iconEnd="arrow-right">Practise once more<//>`
    : html`<${Button} variant="primary" size="lg" iconEnd="arrow-right" onClick=${begin}>Start today's session<//>`;

  return html`<div class="page page--home">
    <section class="hero">
      <div class="hero__bear"><${Bear} mood=${streak.doneToday ? "cheer" : "idle"} /></div>
      <div class="hero__head">
        <p class="eyebrow"><span class="no" lang="nb">Hei!</span> That means hi.</p>
        <h1 class="hero__title" tabindex="-1" data-page-title>
          ${isNew ? "Learn Norwegian from the things around you" : "What do you want to do today?"}
        </h1>
      </div>
      <div class="hero__more">
        <p class="hero__sub">${greeting({ isNew, paused, today, streak, hasWords })}</p>
        <div class="hero__actions">
          ${mainAction}
        </div>
      </div>
    </section>

    <div class="split split--side">
      <div class="stack stack--loose">
        <section aria-labelledby="path-title" class="stack">
          <h2 id="path-title">Three steps, in this order</h2>
          <div class="path">
            <${StepCard}
              number="1"
              title="Collect new words"
              text="Point your camera at a thing, or upload a photo, and get the Norwegian word."
              action="Scan a thing"
              to="/collect"
              primary=${!hasWords}
              done=${today.collect}
            >
              <div class="art art--collect" aria-hidden="true">
                <span class="art__frame"><img src="assets/items/banana.svg" alt="" width="120" height="120" /></span>
                <span class="art__tag no" lang="nb"><span class="no__article">en</span> banan</span>
              </div>
            <//>
            <${StepCard}
              number="2"
              title="Use your words"
              text="Say your new word at the till in a short shop scene. About 2 minutes."
              action="Go to the shop"
              to="/shop"
              done=${today.practise}
            >
              <div class="art art--shop" aria-hidden="true"><img src="assets/art/till.svg" alt="" width="640" height="240" /></div>
            <//>
            <${StepCard}
              number="3"
              title="Talk"
              text="Have a short, real chat with a Norwegian student buddy."
              action="Talk to a buddy"
              to="/talk"
              done=${today.talk}
            >
              <div class="art art--talk" aria-hidden="true">
                <span class="art__bubble art__bubble--left no" lang="nb">Hei!</span>
                <span class="art__bubble art__bubble--right no" lang="nb">Hei, hei!</span>
                <img class="art__face art__face--left" src="assets/art/learner.svg" alt="" width="96" height="96" />
                <img class="art__face art__face--right" src="assets/art/buddy.svg" alt="" width="96" height="96" />
              </div>
            <//>
          </div>
        </section>

        ${state.resume &&
        !paused &&
        html`<section class="card continue" aria-label="Continue where you left off">
          <div class="grow">
            <h2 class="continue__title">Continue where you left off</h2>
            <p class="muted">Shop scene · line ${state.resume.step + 1} of ${state.resume.total}</p>
          </div>
          <${Button} href=${href("/shop", { word: state.resume.wordId })} iconEnd="arrow-right">Continue<//>
        </section>`}

        ${recent.length > 0 &&
        html`<section aria-labelledby="recent-title" class="stack">
          <div class="row row--between">
            <h2 id="recent-title">Recent words</h2>
            <a class="link" href=${href("/words")}>See all ${state.words.length}</a>
          </div>
          <ul class="tiles">
            ${recent.map(
              (entry) => html`<li key=${entry.id} class="tile">
                <a class="tile__main" href=${href("/words", { focus: entry.id })}>
                  <${ItemArt} word=${entry} class="tile__art" />
                  <span class="tile__text">
                    <${Norwegian} text=${entry.norwegian} class="tile__word" />
                    <span class="muted small">${entry.english}</span>
                  </span>
                </a>
                <${HearButton} text=${entry.norwegian} compact=${true} />
              </li>`
            )}
          </ul>
        </section>`}
      </div>

      <aside class="stack home__side">
        <${TodayCard} today=${today} />
        <a class="card streak-card home__streak" href=${href("/progress")}>
          <span class="streak-card__top">
            <${Flame} lit=${streak.doneToday} size=${40} />
            <span>
              <strong class="streak-card__title">${streakTitle(streak)}</strong>
              <span class="muted small">${streakLine(streak)}</span>
            </span>
          </span>
          <${WeekStrip} week=${streak.week} />
        </a>
        ${hasWords &&
        html`<section class="card quiz-card" aria-labelledby="quiz-card-title">
          <h2 id="quiz-card-title">Quick quiz</h2>
          <p class="muted">A few questions about your ${state.words.length === 1 ? "word" : `${state.words.length} words`}. About 1 minute.</p>
          <${Button} href=${href("/quiz")} icon="star">Quiz me<//>
        </section>`}
      </aside>
    </div>
  </div>`;
}
