import { config } from "../../config.js";
import { highlightParts } from "../lib/answers.js";
import { checkAnswer, describeError, getScenario } from "../lib/api.js";
import { hush, say, useAppState, useLatest, useRuntime } from "../lib/hooks.js";
import {
  describeMicrophoneError,
  openMicrophone,
  recordingSupported,
  startRecording,
  stopMicrophone,
  watchLevel,
} from "../lib/recorder.js";
import { href } from "../lib/router.js";
import { buildScenario, targetStepIndex } from "../lib/scenario.js";
import { completePractice, count, saveWord, setLastWord, setResume, wordCorrect } from "../lib/store.js";
import { html, useEffect, useLayoutEffect, useRef, useState } from "../lib/ui.js";
import { isLearned, wordId } from "../lib/words.js";
import { Bear, Coach } from "../ui/bear.js";
import { Icon } from "../ui/icons.js";
import { Button, Chip, cx, Flame, HearButton, ItemArt, Meter, Norwegian, PageHead, VoiceNote } from "../ui/parts.js";

const TOUCH = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

function Scene({ word, strip = false }) {
  return html`<div class=${cx("scene", strip && "scene--strip")} aria-hidden="true">
    <img class="scene__till" src="assets/art/till.svg" alt="" width="640" height="240" />
    <${ItemArt} word=${word} class="scene__item" />
  </div>`;
}

function Marked({ sentence, wrong }) {
  return html`<span class="no" lang="nb">
    ${highlightParts(sentence, wrong).map((part, index) =>
      part.wrong ? html`<mark key=${index} class="miss">${part.text}</mark>` : html`<span key=${index}>${part.text}</span>`
    )}
  </span>`;
}

function ShopEmpty({ knownWords, onAdd }) {
  const things = knownWords.filter((word) => word.object).slice(0, 5);
  return html`<div class="empty">
    <${Bear} decorative=${true} />
    <h2>Collect a word first</h2>
    <p class="muted">Scan a thing, then say it at the till.</p>
    <${Button} href=${href("/collect")} variant="primary" size="lg" icon="camera">Scan a thing<//>
    ${things.length > 0 &&
    html`<div class="empty__more">
      <p class="muted small">Or practise one of these:</p>
      <div class="chips chips--center">
        ${things.map(
          (word) => html`<${Chip} key=${word.object} onClick=${() => onAdd(word)}>
            <${Icon} name="plus" size=${16} /> <${Norwegian} text=${word.norwegian} />
          <//>`
        )}
      </div>
    </div>`}
  </div>`;
}

function ShopIntro({ word, words, scenario, load, resumeStep, onPick, onStart, inSession }) {
  const canSpeak = recordingSupported();
  return html`<div class="split split--shop">
    <div class="stack">
      <${Scene} word=${word} />
      <div class="card stack">
        <h2>You are at the till</h2>
        <p>
          The cashier talks to you in Norwegian. You answer with a short sentence.
          ${scenario ? ` ${scenario.steps.length} lines, about 2 minutes.` : ""}
        </p>
        <div class="stack stack--tight">
          <p class="label">Your word in this scene</p>
          <div class="chips">
            ${words.slice(0, 8).map(
              (entry) => html`<${Chip} key=${entry.id} selected=${entry.id === word.id} onClick=${() => onPick(entry.id)}>
                <${Norwegian} text=${entry.norwegian} />
              <//>`
            )}
          </div>
        </div>
        ${load.status === "error" &&
        html`<div class="panel panel--bad" role="alert">
          <p><strong>The scene didn't load.</strong> ${load.message}</p>
          <${Button} size="sm" icon="retry" onClick=${load.retry}>Try again<//>
        </div>`}
        <div class="row row--wrap">
          <${Button}
            variant="primary"
            size="lg"
            iconEnd="arrow-right"
            disabled=${!scenario}
            onClick=${onStart}
          >
            ${load.status === "loading" ? "Getting the scene…" : resumeStep > 0 ? `Continue at line ${resumeStep + 1}` : "Start the scene"}
          <//>
          ${resumeStep > 0 && html`<${Button} variant="quiet" disabled=${!scenario} onClick=${() => onStart(true)}>Start from line 1<//>`}
        </div>
      </div>
    </div>
    <aside class="stack">
      <${Coach} title="How it works">
        ${canSpeak
          ? "Hold the big button while you speak, then let go. You can also type your answer."
          : "This browser can't record sound, so you type your answers here."}
      <//>
      <${VoiceNote} />
    </aside>
  </div>`;
}

function FeedbackHead({ mood, icon, children }) {
  return html`<div class="feedback__head">
    <div class="feedback__bear"><${Bear} mood=${mood} crop="head" decorative=${true} /></div>
    <h2 class="feedback__title" tabindex="-1" data-feedback-title>${icon && html`<${Icon} name=${icon} />`}<span>${children}</span></h2>
  </div>`;
}

function Feedback({ result, spoken, step, tries, revealed, last, problem, onNext, onRetry, onSkip, onResend, onType }) {
  if (problem) {
    return html`<div class="panel panel--bad feedback" role="alert">
      <h2 class="feedback__title"><${Icon} name="alert" /><span>No answer from the server</span></h2>
      <p>${problem}</p>
      <div class="feedback__row">
        <${Button} variant="primary" icon="retry" onClick=${onResend}>Send again<//>
        <${Button} icon="keyboard" onClick=${onType}>Type instead<//>
      </div>
    </div>`;
  }
  if (!result) {
    return null;
  }
  const nextLabel = last ? "Finish the scene" : "Next line";
  const heard = result.heard
    ? html`<p class="feedback__heard">${spoken ? "We heard" : "You wrote"}: <span class="no" lang="nb">«${result.heard}»</span></p>`
    : html`<p class="feedback__heard">${spoken ? "We couldn't hear any words. Speak a little louder and closer." : "You didn't write anything."}</p>`;
  if (result.correct) {
    return html`<div class="panel panel--good feedback" role="status">
      <${FeedbackHead} mood="cheer" icon="check">${result.feedback || "Riktig! Well done."}<//>
      ${result.heard && heard}
      <${Button} variant="primary" size="lg" block=${true} iconEnd="arrow-right" onClick=${onNext}>${nextLabel}<//>
    </div>`;
  }
  return html`<div class="panel panel--almost feedback" role="status">
    <${FeedbackHead} mood="idle">${revealed ? "Let's look at it together" : result.feedback || "Almost! Try once more."}<//>
    <p class="feedback__sentence"><${Marked} sentence=${step.expected} wrong=${result.wrong_words} /></p>
    ${heard}
    ${result.wrong_words.length > 0 &&
    html`<ul class="chips" aria-label=${result.wrong_words.length === 1 ? "Word to check" : "Words to check"}>
      ${result.wrong_words.map(
        (word) => html`<li key=${word} class="hearword">
          <span class="no" lang="nb">${word}</span>
          <${HearButton} text=${word} label="Hear the word" compact=${true} />
        </li>`
      )}
    </ul>`}
    <p class="feedback__tries">Try ${Math.min(tries, config.triesBeforeAnswer)} of ${config.triesBeforeAnswer}</p>
    ${revealed
      ? html`<div class="stack stack--tight">
          <${HearButton} text=${step.expected} label="Hear the right way" rate=${0.8} />
          <${Button} variant="primary" size="lg" block=${true} iconEnd="arrow-right" onClick=${onNext}>${nextLabel}<//>
        </div>`
      : html`<div class="stack stack--tight">
          <${Button} variant="primary" size="lg" block=${true} icon="retry" onClick=${onRetry}>Try again<//>
          <div class="feedback__row">
            <${HearButton} text=${step.expected} label="Hear the right way" rate=${0.8} />
            <${Button} onClick=${onSkip}>Skip<//>
          </div>
        </div>`}
  </div>`;
}

function ShopPlay({ word, scenario, startStep, onFinish, onLeave }) {
  const run = useRuntime();
  const steps = scenario.steps;
  const [index, setIndex] = useState(startStep);
  const [tries, setTries] = useState(0);
  const [status, setStatus] = useState("ready");
  const [result, setResult] = useState(null);
  const [spoken, setSpoken] = useState(false);
  const [problem, setProblem] = useState(null);
  const [mode, setMode] = useState(recordingSupported() ? "speak" : "type");
  const [typed, setTyped] = useState("");
  const [showEnglish, setShowEnglish] = useState(false);
  const [level, setLevel] = useState(0);
  const [notice, setNotice] = useState(null);
  const mic = useRef({ stream: null, recording: null, stopLevel: null, timer: null, holding: false, asking: false, left: false });
  const outcomes = useRef([]);
  const lastPayload = useRef(null);
  const inputRef = useRef(null);
  const holdRef = useRef(null);
  const panelRef = useRef(null);
  const step = steps[index];
  const last = index === steps.length - 1;
  const revealed = Boolean(result && !result.correct && tries >= config.triesBeforeAnswer);
  const progress = useLatest({ index, total: steps.length, wordId: word.id });
  const finished = useRef(false);

  useLayoutEffect(
    () => () => {
      const held = mic.current;
      held.left = true;
      held.holding = false;
      if (held.timer) {
        clearTimeout(held.timer);
        held.timer = null;
      }
      if (held.stopLevel) {
        held.stopLevel();
        held.stopLevel = null;
      }
      if (held.recording) {
        held.recording.stop();
        held.recording = null;
      }
      stopMicrophone(held.stream);
      held.stream = null;
    },
    []
  );

  useEffect(() => {
    count({ scenesStarted: 1 });
    return () => {
      hush();
      if (!finished.current && progress.current.index > 0) {
        onLeave({ wordId: progress.current.wordId, step: progress.current.index, total: progress.current.total });
      }
    };
  }, []);

  useEffect(() => {
    setTries(0);
    setResult(null);
    setProblem(null);
    setTyped("");
    setShowEnglish(false);
    setNotice(null);
    setStatus("ready");
    const timer = setTimeout(() => !mic.current.left && say(step.cashier), 250);
    return () => clearTimeout(timer);
  }, [index]);

  useEffect(() => {
    if (status === "feedback" && panelRef.current) {
      const title = panelRef.current.querySelector("[data-feedback-title]");
      if (title) {
        title.focus({ preventScroll: true });
      }
      const rect = panelRef.current.getBoundingClientRect();
      if (rect.bottom > window.innerHeight || rect.top < 0) {
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        panelRef.current.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "nearest" });
      }
    }
  }, [status, result]);

  const submit = async (payload) => {
    lastPayload.current = payload;
    setProblem(null);
    setNotice(null);
    setStatus("checking");
    setSpoken(Boolean(payload.audio));
    try {
      const answer = await checkAnswer({ expected: step.expected, ...payload });
      count({ [payload.audio ? "spoken" : "typed"]: 1, correct: answer.correct ? 1 : 0 });
      if (!answer.correct) {
        setTries((value) => value + 1);
      }
      setResult(answer);
      setStatus("feedback");
    } catch (error) {
      setProblem(describeError(error));
      setStatus("feedback");
    }
  };

  const record = (stream) => {
    const held = mic.current;
    held.recording = startRecording(stream);
    held.stopLevel = watchLevel(stream, setLevel);
    held.timer = setTimeout(() => endHold(), config.recording.maxSeconds * 1000);
    setResult(null);
    setProblem(null);
    setNotice(null);
    setStatus("recording");
  };

  const beginHold = async () => {
    const held = mic.current;
    if (held.left || held.holding || held.asking || status === "checking" || status === "recording") {
      return;
    }
    if (status === "feedback" && (result ? result.correct || revealed : false)) {
      return;
    }
    held.holding = true;
    hush();
    if (held.stream) {
      record(held.stream);
      return;
    }
    held.asking = true;
    setNotice("Allow the microphone when the browser asks.");
    try {
      const stream = await openMicrophone();
      if (held.left) {
        stopMicrophone(stream);
        return;
      }
      held.stream = stream;
      held.asking = false;
      if (held.holding) {
        record(stream);
      } else {
        setNotice("The microphone is on. Now hold the button and speak.");
      }
    } catch (error) {
      held.asking = false;
      held.holding = false;
      if (held.left) {
        return;
      }
      setMode("type");
      setNotice(describeMicrophoneError(error));
      setTimeout(() => inputRef.current && inputRef.current.focus(), 50);
    }
  };

  const endHold = async () => {
    const held = mic.current;
    held.holding = false;
    if (!held.recording) {
      return;
    }
    const recording = held.recording;
    held.recording = null;
    if (held.timer) {
      clearTimeout(held.timer);
      held.timer = null;
    }
    if (held.stopLevel) {
      held.stopLevel();
      held.stopLevel = null;
    }
    setLevel(0);
    const clip = await recording.stop();
    if (clip.duration < config.recording.minMilliseconds || !clip.blob.size) {
      setStatus("ready");
      setNotice("Hold the button while you speak, then let go.");
      return;
    }
    submit({ audio: clip });
  };

  const sendTyped = (event) => {
    event.preventDefault();
    if (!typed.trim() || status === "checking") {
      return;
    }
    submit({ text: typed.trim() });
  };

  const settle = (outcome) => {
    outcomes.current[index] = { outcome, tries: tries + (outcome === "correct" ? 1 : 0) };
    if (outcome === "correct" && targetStepIndex(steps, word) === index) {
      wordCorrect(word.id);
    }
    if (last) {
      finished.current = true;
      onFinish(outcomes.current);
      return;
    }
    setIndex(index + 1);
  };

  const retry = () => {
    setResult(null);
    setProblem(null);
    setStatus("ready");
    setTimeout(() => {
      const target = mode === "type" ? inputRef.current : holdRef.current;
      if (target) {
        target.focus();
      }
    }, 30);
  };

  const switchMode = (next) => {
    setMode(next);
    setNotice(null);
    if (next === "type") {
      setTimeout(() => inputRef.current && inputRef.current.focus(), 30);
    }
  };

  const holdKeys = {
    onKeyDown: (event) => {
      if ((event.key === " " || event.key === "Enter") && !event.repeat) {
        event.preventDefault();
        beginHold();
      }
    },
    onKeyUp: (event) => {
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        endHold();
      }
    },
  };

  const holdActions = useLatest({ beginHold, endHold, mode });
  useEffect(() => {
    const typingTarget = (target) => Boolean(target && target.closest && target.closest("input, textarea, select, button, a, dialog"));
    const down = (event) => {
      if (event.code === "Space" && !event.repeat && holdActions.current.mode === "speak" && !typingTarget(event.target)) {
        event.preventDefault();
        holdActions.current.beginHold();
      }
    };
    const up = (event) => {
      if (event.code === "Space" && holdActions.current.mode === "speak" && !typingTarget(event.target)) {
        event.preventDefault();
        holdActions.current.endHold();
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  const recording = status === "recording";
  const checking = status === "checking";
  const answered = status === "feedback" && result && (result.correct || revealed);
  const locked = checking || answered;

  return html`<div class="split split--shop">
    <div class="stack shop__col">
      <div class="shop__meter">
        <${Meter} value=${index + (answered ? 1 : 0)} max=${steps.length} label="Scene progress" tone="multe" />
        <span class="muted small">Line ${index + 1} of ${steps.length}</span>
      </div>
      <${Scene} word=${word} strip=${true} />
      <div class="line line--cashier">
        <img class="line__face" src="assets/art/cashier.svg" alt="" width="48" height="48" />
        <div class="line__bubble">
          <p class="label">Cashier</p>
          <p class="line__text"><${Norwegian} text=${step.cashier} article=${false} /></p>
          ${showEnglish && html`<p class="muted">${step.cashier_english}</p>`}
          <div class="row row--wrap">
            <${HearButton} text=${step.cashier} label="Hear it" size="sm" />
            ${step.cashier_english &&
            html`<button type="button" class="link-btn" aria-expanded=${showEnglish ? "true" : "false"} onClick=${() => setShowEnglish(!showEnglish)}>
              ${showEnglish ? "Hide English" : "Show English"}
            </button>`}
          </div>
        </div>
      </div>
      <div class="turn">
        <p class="label">Your turn. Say:</p>
        <p class="turn__no"><${Norwegian} text=${step.expected} article=${false} /></p>
        ${step.expected_english && html`<p class="turn__en">${step.expected_english}</p>`}
      </div>
      ${mode === "speak"
        ? html`<div class="controls">
            <button
              ref=${holdRef}
              type="button"
              class=${cx("hold", recording && "is-recording", checking && "is-checking")}
              disabled=${locked}
              aria-pressed=${recording ? "true" : "false"}
              style=${`--level:${level.toFixed(2)}`}
              onPointerDown=${(event) => {
                if (event.button !== undefined && event.button !== 0) {
                  return;
                }
                if (event.currentTarget.setPointerCapture && event.pointerId !== undefined) {
                  try {
                    event.currentTarget.setPointerCapture(event.pointerId);
                  } catch (error) {
                    event.currentTarget.blur();
                  }
                }
                beginHold();
              }}
              onPointerUp=${endHold}
              onPointerCancel=${endHold}
              onLostPointerCapture=${endHold}
              onContextMenu=${(event) => event.preventDefault()}
              ...${holdKeys}
            >
              <span class="hold__ring" aria-hidden="true"></span>
              <${Icon} name="mic" size=${26} />
              <span class="hold__label">${recording ? "Listening… let go when done" : checking ? "Checking…" : "Hold to speak"}</span>
            </button>
            <div class="controls__side">
              <${HearButton} text=${step.expected} label="Listen first" rate=${0.85} />
              <${Button} icon="keyboard" disabled=${checking} onClick=${() => switchMode("type")}>Type instead<//>
            </div>
          </div>`
        : html`<form class="controls controls--type" onSubmit=${sendTyped}>
            <label class="field grow">
              <span class="field__label">Type your answer in Norwegian</span>
              <input
                ref=${inputRef}
                class="input input--lg"
                lang="nb"
                value=${typed}
                disabled=${locked}
                autocomplete="off"
                autocapitalize="off"
                autocorrect="off"
                spellcheck=${false}
                onInput=${(event) => setTyped(event.target.value)}
              />
            </label>
            <div class="controls__side">
              <${Button} type="submit" variant="primary" size="lg" disabled=${locked || !typed.trim()} icon="check">
                ${checking ? "Checking…" : "Check"}
              <//>
              <${HearButton} text=${step.expected} label="Listen first" rate=${0.85} />
              ${recordingSupported() && html`<${Button} icon="mic" disabled=${checking} onClick=${() => switchMode("speak")}>Speak instead<//>`}
            </div>
          </form>`}
      ${notice && html`<p class="note" role="status"><${Icon} name="info" size=${18} /><span>${notice}</span></p>`}
      ${mode === "speak" &&
      !notice &&
      html`<p class="muted small">${TOUCH ? "Hold the button while you talk, then let go." : "Hold the button, or the space bar, while you talk."}</p>`}
      <${VoiceNote} />
    </div>
    <aside class="stack" ref=${panelRef}>
      ${status === "feedback"
        ? html`<${Feedback}
            result=${result}
            spoken=${spoken}
            step=${step}
            tries=${tries}
            revealed=${revealed}
            last=${last}
            problem=${problem}
            onNext=${() => settle(result && result.correct ? "correct" : "revealed")}
            onRetry=${retry}
            onSkip=${() => settle("skipped")}
            onResend=${() => submit(lastPayload.current)}
            onType=${() => {
              setProblem(null);
              setStatus("ready");
              switchMode("type");
            }}
          />`
        : html`<${Coach} mood=${checking ? "think" : "idle"} title=${checking ? "Let me check…" : recording ? "I'm listening" : "Take your time"}>
            ${checking
              ? "One moment."
              : recording
              ? "Say the sentence, then let go of the button."
              : "Listen to the cashier, then say the sentence under “Your turn”."}
          <//>`}
      <div class="card stack stack--tight">
        <p class="label">Your word in this scene</p>
        <div class="row">
          <${ItemArt} word=${word} class="mini-art" />
          <span>
            <${Norwegian} text=${word.norwegian} class="strong" /><br />
            <span class="muted small">${word.english}</span>
          </span>
          <span class="grow"></span>
          <${HearButton} text=${word.norwegian} compact=${true} />
        </div>
      </div>
      ${status !== "feedback" && html`<button type="button" class="link-btn" onClick=${() => settle("skipped")}>Skip this line</button>`}
    </aside>
  </div>`;
}

function ShopSummary({ word, summary, inSession, onAgain }) {
  const { lines, tries, correct, practice, learnedNow } = summary;
  return html`<div class="summary">
    <${Bear} mood=${practice ? "cheer" : "idle"} class="summary__bear" />
    <h1 class="summary__title" tabindex="-1" data-page-title>
      ${practice ? html`<span class="no" lang="nb">Bra jobba!</span> You finished the shop scene.` : "You reached the end of the scene"}
    </h1>
    ${!practice && html`<p class="muted">You skipped every line this time. Answer at least one line and it counts as today's practice.</p>`}
    <ul class="stats">
      <li class="stat"><strong>${correct} of ${lines}</strong><span>lines right</span></li>
      <li class="stat"><strong>${tries}</strong><span>${tries === 1 ? "try" : "tries"}</span></li>
      <li class="stat">
        <strong><${Norwegian} text=${word.norwegian} /></strong>
        <span>${learnedNow ? "now learned" : isLearned(word) ? "learned" : "your word"}</span>
      </li>
    </ul>
    ${practice &&
    html`<p class="streak-note">
      <${Flame} lit=${true} size=${28} />
      <span>
        ${practice.firstToday
          ? html`<strong>${practice.streak}-day streak.</strong> Today's practice is done.`
          : html`<strong>${practice.streak}-day streak.</strong> You had already practised today, so the streak stays the same.`}
      </span>
    </p>`}
    <div class="summary__actions">
      ${practice
        ? html`<${Button} href=${href("/talk")} variant="primary" size="lg" iconEnd="arrow-right">
            ${inSession ? "Continue to step 3: Talk" : "Next: talk to a buddy"}
          <//>`
        : html`<${Button} variant="primary" size="lg" icon="retry" onClick=${onAgain}>Try the scene again<//>`}
      ${practice && html`<${Button} icon="retry" onClick=${onAgain}>Practise again<//>`}
      ${!inSession && html`<${Button} href=${href("/words")} variant="quiet">Back to my words<//>`}
    </div>
  </div>`;
}

export function Shop({ route, inSession }) {
  const state = useAppState();
  const run = useRuntime();
  const words = state.words;
  const wanted = route.params.word;
  const fallback = (state.resume && state.resume.wordId) || (words[0] && words[0].id) || null;
  const [chosen, setChosen] = useState(wanted || fallback);
  const word = words.find((entry) => entry.id === chosen) || words.find((entry) => entry.id === fallback) || null;
  const [phase, setPhase] = useState("intro");
  const [scenario, setScenario] = useState(null);
  const [load, setLoad] = useState({ status: "idle", message: "" });
  const [startStep, setStartStep] = useState(0);
  const [summary, setSummary] = useState(null);
  const [round, setRound] = useState(0);
  const requestRef = useRef(0);
  const loadedFor = useRef(null);
  const activeId = word ? word.id : null;
  const resumeStep = state.resume && word && state.resume.wordId === word.id ? state.resume.step : 0;

  const fetchScenario = async () => {
    if (!word) {
      return;
    }
    requestRef.current += 1;
    const request = requestRef.current;
    setScenario(null);
    setLoad({ status: "loading", message: "" });
    try {
      const known = word.object && run.knownWords.some((item) => item.object === word.object);
      const scene = known || (word.object && run.mode === "live") ? await getScenario(word.object) : buildScenario(word);
      if (requestRef.current === request) {
        setScenario(scene);
        setLoad({ status: "ready", message: "" });
      }
    } catch (error) {
      if (requestRef.current === request) {
        setLoad({ status: "error", message: describeError(error) });
      }
    }
  };

  useEffect(() => {
    if (phase !== "intro" && scenario && loadedFor.current === activeId) {
      return undefined;
    }
    loadedFor.current = activeId;
    fetchScenario();
    return () => {
      requestRef.current += 1;
    };
  }, [activeId, run.mode]);

  if (!word) {
    return html`<div class="page page--shop">
      <${PageHead} eyebrow=${inSession ? "Step 2 of 3" : null} title="Practise in the shop" sub="Say your word at the till in a short scene." />
      <${ShopEmpty}
        knownWords=${run.knownWords}
        onAdd=${(item) => {
          const result = saveWord(item, "list");
          setChosen(result.entry.id);
        }}
      />
    </div>`;
  }

  const start = (fromTop) => {
    setStartStep(fromTop === true ? 0 : Math.min(resumeStep, scenario.steps.length - 1));
    setResume(null);
    setPhase("play");
  };

  const finish = (outcomes) => {
    const lines = scenario.steps.length;
    const correct = outcomes.filter((item) => item && item.outcome === "correct").length;
    const tries = outcomes.reduce((total, item) => total + (item ? item.tries : 0), 0);
    const wasLearned = isLearned(word);
    const target = targetStepIndex(scenario.steps, word);
    const learnedNow = !wasLearned && Boolean(outcomes[target] && outcomes[target].outcome === "correct");
    const practice = correct > 0 ? completePractice("scene") : null;
    setLastWord(word.id);
    count({ scenesFinished: 1 });
    setResume(null);
    setSummary({ lines, correct, tries, practice, learnedNow });
    setPhase("summary");
    window.scrollTo(0, 0);
  };

  const again = () => {
    setSummary(null);
    setStartStep(0);
    setRound(round + 1);
    setPhase("play");
  };

  return html`<div class="page page--shop">
    ${phase !== "summary" &&
    html`<${PageHead}
      eyebrow=${inSession ? "Step 2 of 3" : null}
      title="Shop scene: at the till"
      sub=${phase === "intro" ? "Say your word at the till in a short scene." : null}
    />`}
    ${phase === "intro" &&
    html`<${ShopIntro}
      word=${word}
      words=${words}
      scenario=${scenario}
      load=${{ ...load, retry: fetchScenario }}
      resumeStep=${resumeStep}
      inSession=${inSession}
      onPick=${setChosen}
      onStart=${start}
    />`}
    ${phase === "play" &&
    scenario &&
    html`<${ShopPlay}
      key=${`${word.id}-${round}`}
      word=${word}
      scenario=${scenario}
      startStep=${startStep}
      onFinish=${finish}
      onLeave=${(resume) => setResume({ kind: "shop", ...resume })}
    />`}
    ${phase === "summary" && summary && html`<${ShopSummary} word=${word} summary=${summary} inSession=${inSession} onAgain=${again} />`}
  </div>`;
}
