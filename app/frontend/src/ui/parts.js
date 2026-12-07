import { hush, say, useRuntime, useSpeaking } from "../lib/hooks.js";
import { html, useEffect, useRef } from "../lib/ui.js";
import { splitArticle } from "../lib/words.js";
import { Icon } from "./icons.js";

const ITEM_ART = new Set([
  "apple",
  "banana",
  "canned_corn",
  "chewing_gum",
  "energy_drink",
  "health_supplement",
  "pasta",
  "shower_gel",
  "toothpaste",
  "yoghurt_drink",
]);

export function cx(...names) {
  return names.filter(Boolean).join(" ");
}

export function Button({
  variant = "secondary",
  size = "md",
  icon,
  iconEnd,
  href,
  block = false,
  class: className = "",
  children,
  ...rest
}) {
  const classes = cx("btn", `btn--${variant}`, `btn--${size}`, block && "btn--block", className);
  const content = html`${icon && html`<${Icon} name=${icon} />`}<span class="btn__label">${children}</span>${iconEnd &&
    html`<${Icon} name=${iconEnd} />`}`;
  if (href) {
    return html`<a class=${classes} href=${href} ...${rest}>${content}</a>`;
  }
  return html`<button type="button" class=${classes} ...${rest}>${content}</button>`;
}

export function IconButton({ icon, label, class: className = "", size = 22, ...rest }) {
  return html`<button type="button" class=${cx("icon-btn", className)} aria-label=${label} title=${label} ...${rest}>
    <${Icon} name=${icon} size=${size} />
  </button>`;
}

export function Norwegian({ text, article = true, class: className = "" }) {
  const parts = article ? splitArticle(text) : { article: "", rest: text };
  return html`<span class=${cx("no", className)} lang="nb">
    ${parts.article && html`<span class="no__article">${parts.article}</span>${" "}`}${parts.rest}
  </span>`;
}

export function HearButton({ text, label = "Hear it", variant = "secondary", size = "md", rate, compact = false, class: className = "" }) {
  const voice = useRuntime().voice;
  const speaking = useSpeaking();
  const active = speaking === text;
  const missing = voice.loaded && !voice.available;
  const press = () => {
    if (active) {
      hush();
      return;
    }
    say(text, { rate });
  };
  if (compact) {
    return html`<button
      type="button"
      class=${cx("icon-btn icon-btn--hear", active && "is-speaking", className)}
      aria-label=${`${label}: ${text}`}
      title=${missing ? "No Norwegian voice on this device" : label}
      disabled=${missing}
      onClick=${press}
    >
      <${Icon} name="sound" size=${20} />
    </button>`;
  }
  return html`<button
    type="button"
    class=${cx("btn", `btn--${variant}`, `btn--${size}`, active && "is-speaking", className)}
    title=${missing ? "No Norwegian voice on this device" : null}
    disabled=${missing}
    onClick=${press}
  >
    <${Icon} name="sound" /><span class="btn__label">${label}</span>
  </button>`;
}

export function VoiceNote() {
  const voice = useRuntime().voice;
  if (!voice.loaded || voice.available) {
    return null;
  }
  return html`<p class="note note--quiet">
    <${Icon} name="info" size=${18} />
    <span>Listening is off because this browser has no Norwegian voice. You can still read, type and speak.</span>
  </p>`;
}

export function Meter({ value, max, label, tone = "ink" }) {
  const safeMax = Math.max(1, max);
  const ratio = Math.min(1, Math.max(0, value / safeMax));
  return html`<div
    class=${cx("meter", `meter--${tone}`)}
    role="progressbar"
    aria-label=${label}
    aria-valuemin="0"
    aria-valuemax=${safeMax}
    aria-valuenow=${Math.min(value, safeMax)}
  >
    <div class="meter__fill" style=${`width:${(ratio * 100).toFixed(1)}%`}></div>
  </div>`;
}

export function ItemArt({ word, class: className = "" }) {
  const key = word && word.object && ITEM_ART.has(word.object) ? word.object : "custom";
  return html`<img class=${cx("item-art", className)} src=${`assets/items/${key}.svg`} alt="" width="120" height="120" />`;
}

export function Chip({ selected = false, class: className = "", children, ...rest }) {
  return html`<button type="button" class=${cx("chip", selected && "is-selected", className)} aria-pressed=${selected ? "true" : "false"} ...${rest}>
    ${children}
  </button>`;
}

export function Pill({ tone = "plain", icon, children }) {
  return html`<span class=${cx("pill", `pill--${tone}`)}>${icon && html`<${Icon} name=${icon} size=${16} />`}${children}</span>`;
}

export function PageHead({ title, sub, aside, eyebrow }) {
  return html`<header class="page-head">
    <div class="page-head__text">
      ${eyebrow && html`<p class="eyebrow">${eyebrow}</p>`}
      <h1 class="page-head__title" tabindex="-1" data-page-title>${title}</h1>
      ${sub && html`<p class="page-head__sub">${sub}</p>`}
    </div>
    ${aside && html`<div class="page-head__aside">${aside}</div>`}
  </header>`;
}

export function Dialog({ open, onClose, title, children, class: className = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) {
      return;
    }
    if (open && !node.open) {
      node.showModal();
    }
    if (!open && node.open) {
      node.close();
    }
  }, [open]);
  const onBackdrop = (event) => {
    if (event.target === ref.current) {
      onClose();
    }
  };
  return html`<dialog ref=${ref} class=${cx("dialog", className)} onClose=${onClose} onClick=${onBackdrop} aria-label=${title}>
    ${open &&
    html`<div class="dialog__panel">
      <header class="dialog__head">
        <h2 class="dialog__title">${title}</h2>
        <${IconButton} icon="close" label="Close" onClick=${onClose} />
      </header>
      <div class="dialog__body">${children}</div>
    </div>`}
  </dialog>`;
}

export function WeekStrip({ week }) {
  return html`<ol class="week" aria-label="This week">
    ${week.map(
      (day) => html`<li
        key=${day.key}
        class=${cx("week__day", day.done && "is-done", day.isToday && "is-today", day.isFuture && "is-future")}
        aria-label=${`${day.name}: ${day.done ? "practised" : day.isFuture ? "not yet" : "no practice"}`}
      >
        <span class="week__dot">${day.done && html`<${Icon} name="check" size=${14} />`}</span>
        <span class="week__label" lang="nb" aria-hidden="true">${day.label}</span>
      </li>`
    )}
  </ol>`;
}

export function Flame({ lit = true, size = 28 }) {
  return html`<svg class=${cx("flame", lit ? "is-lit" : "is-out")} width=${size} height=${size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    <path
      class="flame__outer"
      d="M16 2.5c.9 4.4 3.3 6.4 5.4 8.9 2.2 2.6 3.8 5.2 3.8 8.6a9.2 9.2 0 0 1-18.4 0c0-2.6 1-4.8 2.5-6.6.5 2 1.6 3.300 3.200 3.900C12 12.700 13 7.200 16 2.500z"
    />
    <path class="flame__inner" d="M16 15.500c2.400 2 3.800 3.700 3.800 5.900a3.800 3.800 0 0 1-7.600 0c0-2.200 1.400-3.900 3.800-5.900z" />
  </svg>`;
}

export function Steps({ status, current }) {
  const items = [
    { key: "collect", label: "Collect" },
    { key: "practise", label: "Practise" },
    { key: "talk", label: "Talk" },
  ];
  return html`<ol class="steps">
    ${items.map(
      (item, index) => html`<li
        key=${item.key}
        class=${cx("steps__item", status[item.key] && "is-done", current === item.key && "is-current")}
        aria-current=${current === item.key ? "step" : null}
      >
        <span class="steps__mark">${status[item.key] ? html`<${Icon} name="check" size=${16} />` : index + 1}</span>
        <span class="steps__label">${item.label}</span>
        ${status[item.key] && html`<span class="visually-hidden"> (done)</span>`}
      </li>`
    )}
  </ol>`;
}
