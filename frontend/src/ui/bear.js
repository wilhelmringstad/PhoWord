import { config } from "../../config.js";
import { html } from "../lib/ui.js";

const SOURCE = "assets/mascot/bear.svg";
const BROWN = "#A16142";
const INK = "#12212E";
const MULTE = "#F4B63F";

const VIEWS = {
  full: "0 0 2248 2456",
  head: "950 -30 1330 1330",
};

function sparkle(x, y, radius) {
  const k = radius * 0.3;
  const d = `M0 ${-radius}C${k * 0.5} ${-k} ${k} ${-k * 0.5} ${radius} 0C${k} ${k * 0.5} ${k * 0.5} ${k} 0 ${radius}C${-k * 0.5} ${k} ${-k} ${k * 0.5} ${-radius} 0C${-k} ${-k * 0.5} ${-k * 0.5} ${-k} 0 ${-radius}Z`;
  return html`<g transform=${`translate(${x} ${y})`}>
    <path class="bear__spark" d=${d} fill=${MULTE} stroke=${INK} stroke-width="22" stroke-linejoin="round" />
  </g>`;
}

export function Bear({ mood = "idle", crop = "full", decorative = false, class: className = "" }) {
  const closed = mood === "cheer";
  return html`<svg
    class=${`bear bear--${mood} bear--${crop} ${className}`.trim()}
    viewBox=${VIEWS[crop] || VIEWS.full}
    role=${decorative ? null : "img"}
    aria-hidden=${decorative ? "true" : null}
    aria-label=${decorative ? null : `${config.mascotName} the bear`}
    focusable="false"
  >
    <g class="bear__body">
      <image href=${SOURCE} x="0" y="0" width="2248" height="2456" />
      <g class=${closed ? "bear__lids bear__lids--closed" : "bear__lids"}>
        <ellipse cx="1512" cy="712" rx="146" ry="138" fill=${BROWN} />
        <path d="M1824 615C1818 520 1850 466 1897 466C1946 466 1972 520 1968 607C1930 601 1862 605 1824 615Z" fill=${BROWN} />
        <path d="M1418 742C1450 668 1560 640 1612 724" fill="none" stroke=${INK} stroke-width="30" stroke-linecap="round" />
        <path d="M1846 578C1862 522 1930 520 1948 574" fill="none" stroke=${INK} stroke-width="26" stroke-linecap="round" />
      </g>
    </g>
    ${mood === "cheer" &&
    crop === "full" &&
    html`<g class="bear__fx">${sparkle(980, 190, 130)}${sparkle(2190, 250, 96)}${sparkle(1480, -60, 74)}</g>`}
    ${mood === "think" &&
    crop === "full" &&
    html`<g class="bear__fx">
      <circle cx="1150" cy="330" r="34" fill="#FFFFFF" stroke=${INK} stroke-width="20" />
      <g transform="translate(1010 150)">
        <circle r="150" fill="#FFFFFF" stroke=${INK} stroke-width="24" />
        <path
          d="M-48 -42C-48 -92 48 -96 50 -38C52 0 4 2 2 44"
          fill="none"
          stroke=${INK}
          stroke-width="30"
          stroke-linecap="round"
        />
        <circle cx="2" cy="92" r="18" fill=${INK} />
      </g>
    </g>`}
  </svg>`;
}

export function Coach({ mood = "idle", tone = "plain", title, children, class: className = "" }) {
  return html`<div class=${`coach coach--${tone} ${className}`.trim()}>
    <div class="coach__face"><${Bear} mood=${mood === "think" ? "idle" : mood} crop="head" decorative=${true} /></div>
    <div class="coach__bubble">
      ${title && html`<p class="coach__title">${title}</p>`}
      <div class="coach__text">${children}</div>
    </div>
  </div>`;
}
