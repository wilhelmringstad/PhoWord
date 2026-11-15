import { useAppState } from "../lib/hooks.js";
import { href } from "../lib/router.js";
import { learnedCount, pushToast, removeWord } from "../lib/store.js";
import { html, useEffect, useRef, useState } from "../lib/ui.js";
import { filterWords, isLearned, tillSentence } from "../lib/words.js";
import { Bear } from "../ui/bear.js";
import { Button, Chip, cx, HearButton, IconButton, ItemArt, Meter, Norwegian, PageHead, Pill, VoiceNote } from "../ui/parts.js";

function WordCard({ entry, focused }) {
  const [removing, setRemoving] = useState(false);
  const ref = useRef(null);
  const keepRef = useRef(null);
  const trashRef = useRef(null);
  const asked = useRef(false);
  const learned = isLearned(entry);
  const sentence = tillSentence(entry);
  useEffect(() => {
    if (focused && ref.current) {
      ref.current.scrollIntoView({ block: "center" });
    }
  }, [focused]);
  useEffect(() => {
    if (removing && keepRef.current) {
      keepRef.current.focus();
    } else if (!removing && asked.current && trashRef.current) {
      trashRef.current.focus();
    }
  }, [removing]);
  const ask = () => {
    asked.current = true;
    setRemoving(true);
  };
  const remove = () => {
    removeWord(entry.id);
    pushToast(`Removed “${entry.norwegian}” from your words.`);
    const main = document.getElementById("main");
    if (main) {
      main.focus({ preventScroll: true });
    }
  };
  return html`<li ref=${ref} class=${cx("word", focused && "is-focused")}>
    <${ItemArt} word=${entry} class="word__art" />
    <div class="word__text">
      <${Pill} tone=${learned ? "good" : "plain"} icon=${learned ? "check" : null}>${learned ? "Learned" : "New"}<//>
      <h2 class="word__no"><${Norwegian} text=${entry.norwegian} /></h2>
      <p class="muted">${entry.english || "Your own word"}</p>
      <p class="word__sentence no" lang="nb">${sentence.norwegian}</p>
    </div>
    ${removing
      ? html`<div class="word__actions" role="group" aria-label=${`Remove ${entry.norwegian}?`}>
          <${Button} size="sm" variant="danger" onClick=${remove}>Remove<//>
          <${Button} ref=${keepRef} size="sm" onClick=${() => setRemoving(false)}>Keep<//>
        </div>`
      : html`<div class="word__actions">
            <${HearButton} text=${entry.norwegian} label="Hear" size="sm" />
            <${Button} size="sm" href=${href("/shop", { word: entry.id })}>Practise<//>
          </div>
          <${IconButton} ref=${trashRef} icon="trash" label=${`Remove ${entry.norwegian}`} size=${18} class="word__remove" onClick=${ask} />`}
  </li>`;
}

export function Words({ route }) {
  const state = useAppState();
  const [filter, setFilter] = useState("all");
  const words = state.words;
  const learned = learnedCount(state);
  const shown = filterWords(words, filter);
  const filters = [
    { key: "all", label: "All", count: words.length },
    { key: "new", label: "New", count: words.length - learned },
    { key: "learned", label: "Learned", count: learned },
  ];

  if (!words.length) {
    return html`<div class="page page--words">
      <${PageHead} title="My words" sub="Every word you collect is kept here, on this device." />
      <div class="empty">
        <${Bear} decorative=${true} />
        <h2>No words yet</h2>
        <p class="muted">Words you save show up here.</p>
        <${Button} href=${href("/collect")} variant="primary" size="lg" icon="camera">Scan a thing<//>
      </div>
    </div>`;
  }

  return html`<div class="page page--words">
    <${PageHead}
      title="My words"
      sub="Every word you collect is kept here, on this device."
      aside=${html`<span class="muted">${learned} of ${words.length} learned</span>`}
    />
    <${Meter} value=${learned} max=${words.length} label="Words learned" tone="good" />
    <div class="split split--side">
      <section class="stack" aria-label="Word list">
        <div class="chips" role="group" aria-label="Show">
          ${filters.map(
            (item) => html`<${Chip} key=${item.key} selected=${filter === item.key} onClick=${() => setFilter(item.key)}>
              ${item.label} <span class="chip__count">${item.count}</span>
            <//>`
          )}
        </div>
        ${shown.length
          ? html`<ul class="words">
              ${shown.map((entry) => html`<${WordCard} key=${entry.id} entry=${entry} focused=${route.params.focus === entry.id} />`)}
            </ul>`
          : html`<p class="panel panel--plain">
              ${filter === "learned" ? "No learned words yet. Take the quiz or use a word in the shop." : "Every word here is learned. Bra jobba!"}
            </p>`}
        <${VoiceNote} />
      </section>
      <aside class="stack">
        <section class="card card--tint stack" aria-labelledby="quiz-title">
          <h2 id="quiz-title">Quiz</h2>
          <p class="muted">A few quick questions about your own words. About 1 minute.</p>
          <${Button} href=${href("/quiz")} variant="primary" icon="star" block=${true}>Quiz me<//>
        </section>
        <section class="card stack stack--tight" aria-labelledby="learned-title">
          <h2 id="learned-title">When is a word learned?</h2>
          <p class="muted">
            A word moves from New to Learned when you say or type its sentence right in the shop scene, or get all its quiz questions right.
          </p>
        </section>
      </aside>
    </div>
  </div>`;
}
