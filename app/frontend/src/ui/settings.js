import { connect } from "../lib/connection.js";
import { say, useRuntime } from "../lib/hooks.js";
import { navigate } from "../lib/router.js";
import { openSettings, pushToast, resetProgress } from "../lib/store.js";
import { html, useState } from "../lib/ui.js";
import { Icon } from "./icons.js";
import { Button, Dialog } from "./parts.js";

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

function ProgressSection() {
  const [confirming, setConfirming] = useState(false);
  const reset = () => {
    resetProgress();
    setConfirming(false);
    openSettings(false);
    navigate("/");
    pushToast("Your progress is reset. Words and streak are cleared.", "good");
  };
  return html`<section class="settings__section">
    <h3>Your progress</h3>
    <div class="settings__item">
      <p><strong>Reset progress</strong><br /><span class="muted">Clears the words, streak and progress saved in this browser.</span></p>
      ${confirming
        ? html`<div class="row row--wrap">
            <${Button} size="sm" variant="danger" onClick=${reset}>Yes, clear everything<//>
            <${Button} size="sm" onClick=${() => setConfirming(false)}>Cancel<//>
          </div>`
        : html`<${Button} size="sm" icon="retry" onClick=${() => setConfirming(true)}>Reset progress<//>`}
    </div>
  </section>`;
}

export function SettingsDialog() {
  const open = useRuntime().settingsOpen;
  return html`<${Dialog} open=${open} onClose=${() => openSettings(false)} title="Settings" class="settings">
    <${ConnectionSection} />
    <${SoundSection} />
    <${ProgressSection} />
    <p class="settings__about"><${Icon} name="info" size=${16} /> PhoWord · Group 4 · runs on this device only</p>
  <//>`;
}
