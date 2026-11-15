import { config } from "../../config.js";
import { useAppState, useRuntime } from "../lib/hooks.js";
import { href, navigate } from "../lib/router.js";
import { activeSession, completeTalk, finishSession, pushToast, saveWord, todayStatus } from "../lib/store.js";
import { BUDDY_TIPS, talkLines } from "../lib/talk.js";
import { html, useState } from "../lib/ui.js";
import { Coach } from "../ui/bear.js";
import { Icon } from "../ui/icons.js";
import { Button, Chip, HearButton, Norwegian, PageHead, Pill, VoiceNote } from "../ui/parts.js";
import { TypeWord } from "../ui/typeword.js";

function BuddyCard({ name }) {
  return html`<section class="card buddy" aria-label="Your buddy">
    <div class="buddy__faces" aria-hidden="true">
      <img class="buddy__face" src="assets/art/learner.svg" alt="" width="72" height="72" />
      <span class="buddy__link"><${Icon} name="talk" size=${22} /></span>
      <img class="buddy__face" src="assets/art/buddy.svg" alt="" width="72" height="72" />
    </div>
    <div class="buddy__text">
      <p class="label">Your buddy</p>
      <h2 class="buddy__name">${name || "A Norwegian student"}</h2>
      <p class="muted">${name ? "A Norwegian student. Sit together so you both can see the screen." : "Find the buddy at this stand. Sit together so you both can see the screen."}</p>
    </div>
  </section>`;
}

export function Talk({ inSession }) {
  const state = useAppState();
  const run = useRuntime();
  const session = activeSession(state);
  const today = todayStatus(state);
  const words = state.words;
  const preferred = (session && session.wordId) || state.lastWordId || (words[0] && words[0].id) || null;
  const [chosen, setChosen] = useState(preferred);
  const [adding, setAdding] = useState(false);
  const word = words.find((entry) => entry.id === chosen) || words[0] || null;
  const lines = talkLines(word);
  const buddyName = String(state.settings.buddyName || config.buddyName || "").trim();

  const leave = () => {
    if (session) {
      finishSession();
    }
    navigate("/done");
  };
  const talked = () => {
    completeTalk();
    leave();
  };
  const addWord = (picked, how) => {
    const result = saveWord(picked, how === "list" ? "list" : "buddy");
    setAdding(false);
    setChosen(result.entry.id);
    pushToast(result.added ? `Saved “${result.entry.norwegian}” to your words.` : `“${result.entry.norwegian}” is already in your words.`, "good");
  };

  return html`<div class="page page--talk">
    <${PageHead}
      eyebrow=${inSession ? "Step 3 of 3" : null}
      title="Talk"
      sub="Have a short, real chat with a Norwegian student. Read the lines out loud, one at a time."
      aside=${today.talk ? html`<${Pill} tone="good" icon="check">Done today<//>` : null}
    />
    <div class="split split--side">
      <div class="stack stack--loose">
        <${BuddyCard} name=${buddyName} />
        <section class="stack" aria-labelledby="lines-title">
          <h2 id="lines-title">Your lines</h2>
          <ol class="lines">
            ${lines.map(
              (line, index) => html`<li key=${line.key} class="talkline">
                <span class="talkline__num" aria-hidden="true">${index + 1}</span>
                <div class="talkline__body">
                  <p class="label">${line.label}</p>
                  <p class="talkline__no"><${Norwegian} text=${line.norwegian} article=${false} /></p>
                  <p class="muted">${line.english}</p>
                </div>
                <${HearButton} text=${line.norwegian} label="Hear the line" compact=${true} rate=${0.85} />
              </li>`
            )}
          </ol>
          <${VoiceNote} />
        </section>
        <div class="talk__actions">
          <${Button} variant="primary" size="lg" icon="check" onClick=${talked}>We had a chat<//>
          ${inSession
            ? html`<${Button} variant="quiet" size="lg" onClick=${leave}>Skip for today<//>`
            : html`<${Button} variant="quiet" size="lg" href=${href("/")}>Back to home<//>`}
        </div>
      </div>
      <aside class="stack">
        <${Coach} title="A real chat is the best practice">Start with line 1. It is fine to mix in English when you get stuck.<//>
        <section class="card stack" aria-labelledby="try-title">
          <h2 id="try-title">Words to try</h2>
          ${words.length
            ? html`<p class="muted small">Pick the word you want to use in line 2.</p>
                <ul class="trywords">
                  ${words.slice(0, 6).map(
                    (entry) => html`<li key=${entry.id} class="tryword">
                      <${Chip} selected=${word && entry.id === word.id} onClick=${() => setChosen(entry.id)}>
                        <${Norwegian} text=${entry.norwegian} />
                      <//>
                      <${HearButton} text=${entry.norwegian} label="Hear the word" compact=${true} />
                    </li>`
                  )}
                </ul>`
            : html`<p class="muted">You have no words yet. Ask your buddy for one, or scan a thing first.</p>
                <${Button} href=${href("/collect")} icon="camera">Scan a thing<//>`}
        </section>
        <section class="card stack" aria-labelledby="buddy-tips-title">
          <h2 id="buddy-tips-title">For the buddy</h2>
          <ul class="tips">
            ${BUDDY_TIPS.map((tip) => html`<li key=${tip}><${Icon} name="check" size=${18} /><span>${tip}</span></li>`)}
          </ul>
          <${Button} icon="plus" onClick=${() => setAdding(true)}>Add your buddy's word<//>
        </section>
      </aside>
    </div>
    <${TypeWord}
      open=${adding}
      onClose=${() => setAdding(false)}
      onPick=${addWord}
      knownWords=${run.knownWords}
      title="Add a word from your buddy"
      hint="Ask your buddy to spell the Norwegian word, then add it here."
    />
  </div>`;
}
