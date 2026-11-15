import { say, useAppState, useRuntime } from "../lib/hooks.js";
import { buildQuiz, scoreQuiz } from "../lib/quiz.js";
import { href } from "../lib/router.js";
import { completePractice, count, wordCorrect } from "../lib/store.js";
import { html, useEffect, useLayoutEffect, useRef, useState } from "../lib/ui.js";
import { Bear } from "../ui/bear.js";
import { Icon } from "../ui/icons.js";
import { Button, cx, Flame, HearButton, Meter, Norwegian, PageHead } from "../ui/parts.js";

function OptionLabel({ question, option }) {
  if (question.optionLanguage === "nb") {
    return html`<${Norwegian} text=${option} article=${question.type !== "article"} />`;
  }
  return option;
}

function Question({ question, picked, onPick }) {
  const answered = picked !== null;
  useLayoutEffect(() => {
    if (question.type === "listen") {
      const timer = setTimeout(() => say(question.norwegian), 300);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [question.id]);
  return html`<div class="question">
    <p class="question__ask">${question.instruction}</p>
    ${question.type === "listen"
      ? html`<div class="question__prompt"><${HearButton} text=${question.norwegian} label="Play the word" variant="primary" size="lg" /></div>`
      : html`<p class="question__prompt">
          ${question.promptLanguage === "nb"
            ? html`${question.type === "article" && html`<span class="question__gap" aria-label="blank">___</span>${" "}`}<${Norwegian}
                  text=${question.prompt}
                  article=${question.type !== "article"}
                />`
            : question.prompt}
        </p>`}
    <div class=${cx("options", question.options.length <= 3 && "options--row")} role="group" aria-label="Answers">
      ${question.options.map((option) => {
        const isAnswer = option === question.answer;
        const isPicked = option === picked;
        return html`<button
          key=${option}
          type="button"
          class=${cx("option", answered && isAnswer && "is-right", answered && isPicked && !isAnswer && "is-wrong")}
          disabled=${answered}
          onClick=${() => onPick(option)}
        >
          <span class="option__text"><${OptionLabel} question=${question} option=${option} /></span>
          ${answered && isAnswer && html`<${Icon} name="check" />`}
          ${answered && isPicked && !isAnswer && html`<${Icon} name="close" />`}
        </button>`;
      })}
    </div>
  </div>`;
}

export function Quiz() {
  const state = useAppState();
  const run = useRuntime();
  const [questions] = useState(() => buildQuiz(state.words, run.knownWords, { listening: run.voice.available }));
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const answers = useRef({});
  const nextRef = useRef(null);

  useEffect(() => {
    if (picked !== null && nextRef.current) {
      nextRef.current.focus();
    }
  }, [picked]);

  if (!questions.length) {
    return html`<div class="page page--quiz">
      <${PageHead} title="Quiz" />
      <div class="empty">
        <${Bear} decorative=${true} />
        <h2>${state.words.length ? "These words need an English meaning first" : "Collect a word first"}</h2>
        <p class="muted">Save a word first, then come back.</p>
        <${Button} href=${href("/collect")} variant="primary" size="lg" icon="camera">Scan a thing<//>
      </div>
    </div>`;
  }

  const question = questions[index];
  const last = index === questions.length - 1;

  const pick = (option) => {
    if (picked !== null) {
      return;
    }
    answers.current[question.id] = option;
    setPicked(option);
  };

  const next = () => {
    if (!last) {
      setPicked(null);
      setIndex(index + 1);
      return;
    }
    const score = scoreQuiz(questions, answers.current);
    score.learnedWordIds.forEach((id) => wordCorrect(id));
    const practice = score.correct > 0 ? completePractice("quiz") : null;
    count({ quizzes: 1, quizCorrect: score.correct, quizTotal: score.total });
    setOutcome({ ...score, practice });
    window.scrollTo(0, 0);
  };

  if (outcome) {
    const learnedWords = state.words.filter((entry) => outcome.learnedWordIds.includes(entry.id));
    const perfect = outcome.correct === outcome.total;
    return html`<div class="page page--quiz">
      <div class="summary">
        <${Bear} mood=${outcome.correct > 0 ? "cheer" : "idle"} class="summary__bear" />
        <h1 class="summary__title" tabindex="-1" data-page-title>
          ${perfect ? html`<span class="no" lang="nb">Helt riktig!</span> All correct.` : `${outcome.correct} of ${outcome.total} right`}
        </h1>
        <p class="muted">
          ${learnedWords.length
            ? html`Learned now: ${learnedWords.map((entry, position) => html`${position > 0 && ", "}<${Norwegian} text=${entry.norwegian} />`)}.`
            : "Get every question about a word right and it becomes a learned word."}
        </p>
        ${outcome.practice &&
        html`<p class="streak-note">
          <${Flame} lit=${true} size=${28} />
          <span>
            <strong>${outcome.practice.streak}-day streak.</strong>
            ${outcome.practice.firstToday ? " Today's practice is done." : " You had already practised today."}
          </span>
        </p>`}
        <div class="summary__actions">
          <${Button} href=${href("/words")} variant="primary" size="lg">Back to my words<//>
          <${Button} href=${href("/shop")} iconEnd="arrow-right">Practise in the shop<//>
        </div>
      </div>
    </div>`;
  }

  const right = picked !== null && picked === question.answer;
  return html`<div class="page page--quiz">
    <${PageHead} title="Quiz" aside=${html`<a class="link" href=${href("/words")}>Stop the quiz</a>`} />
    <div class="quiz">
      <div class="shop__meter">
        <${Meter} value=${index + (picked !== null ? 1 : 0)} max=${questions.length} label="Quiz progress" tone="multe" />
        <span class="muted small">Question ${index + 1} of ${questions.length}</span>
      </div>
      <${Question} key=${question.id} question=${question} picked=${picked} onPick=${pick} />
      <div class="quiz__result" aria-live="polite">
        ${picked !== null &&
        html`<div class=${cx("panel", right ? "panel--good" : "panel--almost", "quiz__feedback")}>
          <div class="grow">
            <p class="feedback__title">
              <${Icon} name=${right ? "check" : "info"} />
              ${right ? html`<span><span class="no" lang="nb">Riktig!</span> Correct.</span>` : html`<span>Not quite.</span>`}
            </p>
            <p><${Norwegian} text=${question.norwegian} class="strong" /> means ${question.english}.</p>
          </div>
          <${HearButton} text=${question.norwegian} compact=${true} />
        </div>`}
      </div>
      ${picked !== null &&
      html`<${Button} ref=${nextRef} variant="primary" size="lg" iconEnd="arrow-right" onClick=${next}>${last ? "See my result" : "Next question"}<//>`}
    </div>
  </div>`;
}
