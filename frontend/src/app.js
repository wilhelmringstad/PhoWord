import { hush, useAppState, useMediaQuery, useRoute, useRuntime } from "./lib/hooks.js";
import { activeSession, updateSession } from "./lib/store.js";
import { html, useEffect, useLayoutEffect, useRef } from "./lib/ui.js";
import { Bear } from "./ui/bear.js";
import { cx } from "./ui/parts.js";
import { SettingsDialog } from "./ui/settings.js";
import { SESSION_STEP, SessionBar, Sidebar, TabBar, Toasts, TopBar } from "./ui/shell.js";
import { Collect } from "./screens/collect.js";
import { Done } from "./screens/done.js";
import { Home } from "./screens/home.js";
import { Progress } from "./screens/progress.js";
import { Quiz } from "./screens/quiz.js";
import { Shop } from "./screens/shop.js";
import { Talk } from "./screens/talk.js";
import { Words } from "./screens/words.js";

const SCREENS = {
  "/": Home,
  "/collect": Collect,
  "/shop": Shop,
  "/words": Words,
  "/quiz": Quiz,
  "/talk": Talk,
  "/progress": Progress,
  "/done": Done,
};

function Loading() {
  return html`<div class="loading" role="status">
    <${Bear} decorative=${true} />
    <p>Getting PhoWord ready…</p>
  </div>`;
}

export function App() {
  const route = useRoute();
  const state = useAppState();
  const run = useRuntime();
  const wide = useMediaQuery("(min-width: 1080px)");
  const mainRef = useRef(null);
  const firstRender = useRef(true);
  const session = activeSession(state);
  const step = SESSION_STEP[route.path];
  const inSession = Boolean(session && !session.paused && step);

  useLayoutEffect(() => {
    hush();
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
    const title = mainRef.current && mainRef.current.querySelector("[data-page-title]");
    if (title) {
      title.focus({ preventScroll: true });
    }
  }, [route.path]);

  useEffect(() => {
    if (!session || session.paused) {
      return;
    }
    if (!step && route.path !== "/done") {
      updateSession({ paused: true });
    } else if (step && session.step !== step) {
      updateSession({ step });
    }
  }, [route.path]);

  const Screen = SCREENS[route.path] || Home;
  const skip = (event) => {
    event.preventDefault();
    if (mainRef.current) {
      mainRef.current.focus();
    }
  };

  return html`<div class=${cx("app", inSession ? "app--session" : wide ? "app--wide" : "app--narrow")}>
    <a class="skip-link" href="#main" onClick=${skip}>Skip to content</a>
    ${inSession ? html`<${SessionBar} route=${route} />` : wide ? html`<${Sidebar} route=${route} />` : html`<${TopBar} />`}
    <main id="main" class="main" tabindex="-1" ref=${mainRef}>
      ${run.ready
        ? html`<${Screen} key=${`${route.path}?${JSON.stringify(route.params)}`} route=${route} inSession=${inSession} />`
        : html`<${Loading} />`}
    </main>
    ${!inSession && !wide && html`<${TabBar} route=${route} />`}
    <${Toasts} />
    <${SettingsDialog} />
  </div>`;
}
