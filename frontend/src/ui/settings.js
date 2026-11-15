import { connect, applyTestDate } from "../lib/connection.js";
import { say, useAppState, useRuntime } from "../lib/hooks.js";
import { navigate } from "../lib/router.js";
import { clearVisitLog, openSettings, pushToast, setSetting, startNewVisitor } from "../lib/store.js";
import { html, useState } from "../lib/ui.js";
import { Icon } from "./icons.js";
import { Button, Dialog } from "./parts.js";

const LOG_COLUMNS = [
  "startedAt",
  "endedAt",
  "mode",
  "photos",
  "unsure",
  "corrections",
  "saved",
  "learned",
  "scenesStarted",
  "scenesFinished",
  "spoken",
  "typed",
  "correct",
  "quizzes",
  "quizCorrect",
  "quizTotal",
  "talks",
  "sessions",
  "words",
];

function csvCell(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadLog(log) {
  const rows = [["visitor", ...LOG_COLUMNS], ...log.map((entry, index) => [index + 1, ...LOG_COLUMNS.map((key) => entry[key])])];
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\n");
  const address = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = address;
  link.download = "phoword-visitor-log.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(address), 1000);
}

function ConnectionSection() {
  const run = useRuntime();
  const status = run.connecting
    ? { tone: "plain", text: "Connecting…" }
    : run.serverProblem
    ? { tone: "bad", text: run.serverProblem }
    : { tone: "good", text: "Connected to the PhoWord server." };
  return html`<section class="settings__section">
    <h3>Server</h3>
    <p class=${`status status--${status.tone}`} role="status">${status.text}</p>
    ${run.serverProblem &&
    html`<div class="row row--wrap">
      <${Button} size="sm" icon="retry" disabled=${run.connecting} onClick=${connect}>Try again<//>
    </div>`}
  </section>`;
}

function SoundSection() {
  const voice = useRuntime().voice;
  return html`<section class="settings__section">
    <h3>Norwegian voice</h3>
    ${voice.available
      ? html`<p class="status status--good">Using the voice ${voice.name} (${voice.language}).</p>
          <div class="row"><${Button} size="sm" icon="sound" onClick=${() => say("Hei! Jeg heter Bjørn.")}>Test the voice<//></div>`
      : html`<p class="status status--almost">
          ${voice.loaded
            ? "This browser has no Norwegian voice, so the Hear buttons are off. Add a Norwegian voice in the system settings, then reload."
            : "Looking for a Norwegian voice…"}
        </p>`}
  </section>`;
}

function DeviceSection() {
  const state = useAppState();
  const [confirming, setConfirming] = useState(false);
  const reset = () => {
    startNewVisitor();
    setConfirming(false);
    openSettings(false);
    navigate("/");
    pushToast("Ready for a new visitor. Words and streak are cleared.", "good");
  };
  const setDate = (value) => {
    setSetting("testDate", value || null);
    applyTestDate();
  };
  return html`<section class="settings__section">
    <h3>This device</h3>
    <div class="settings__item">
      <p><strong>New visitor</strong><br /><span class="muted">Clears the words, streak and progress saved in this browser.</span></p>
      ${confirming
        ? html`<div class="row row--wrap">
            <${Button} size="sm" variant="danger" onClick=${reset}>Yes, clear everything<//>
            <${Button} size="sm" onClick=${() => setConfirming(false)}>Cancel<//>
          </div>`
        : html`<${Button} size="sm" icon="user" onClick=${() => setConfirming(true)}>Start fresh<//>`}
    </div>
    <details class="settings__more">
      <summary>Exhibition tools</summary>
      <label class="field">
        <span class="field__label">Buddy's name on the Talk screen</span>
        <input
          class="input"
          value=${state.settings.buddyName || ""}
          placeholder="A Norwegian student"
          autocomplete="off"
          onInput=${(event) => setSetting("buddyName", event.target.value)}
        />
      </label>
      <label class="field">
        <span class="field__label">Test date for the streak</span>
        <span class="row row--wrap">
          <input class="input input--date" type="date" value=${state.settings.testDate || ""} onChange=${(event) => setDate(event.target.value)} />
          ${state.settings.testDate && html`<${Button} size="sm" onClick=${() => setDate(null)}>Use the real date<//>`}
        </span>
        <span class="field__hint">Pretend it is another day to show how the streak grows.</span>
      </label>
      <div class="settings__item">
        <p>
          <strong>Visitor log</strong><br />
          <span class="muted"
            >${state.visitLog.length} ${state.visitLog.length === 1 ? "visitor" : "visitors"} saved. A line is added each time you start fresh. Counts
            only, nothing personal.</span
          >
        </p>
        <div class="row row--wrap">
          <${Button} size="sm" icon="download" disabled=${!state.visitLog.length} onClick=${() => downloadLog(state.visitLog)}>Download CSV<//>
          <${Button} size="sm" variant="quiet" disabled=${!state.visitLog.length} onClick=${clearVisitLog}>Clear log<//>
        </div>
      </div>
    </details>
  </section>`;
}

export function SettingsDialog() {
  const open = useRuntime().settingsOpen;
  return html`<${Dialog} open=${open} onClose=${() => openSettings(false)} title="Settings" class="settings">
    <${ConnectionSection} />
    <${SoundSection} />
    <${DeviceSection} />
    <p class="settings__about"><${Icon} name="info" size=${16} /> PhoWord · Group 4 · runs on this device only</p>
  <//>`;
}
