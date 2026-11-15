import { App } from "./app.js";
import { applyTestDate, connect, startVoice, watchServer } from "./lib/connection.js";
import { syncFromStorage } from "./lib/store.js";
import { html, render } from "./lib/ui.js";

applyTestDate();
startVoice();

render(html`<${App} />`, document.getElementById("app"));

connect().then(() => watchServer());

window.addEventListener("storage", (event) => {
  if (event.key === "phoword.v1") {
    syncFromStorage();
    applyTestDate();
  }
});
