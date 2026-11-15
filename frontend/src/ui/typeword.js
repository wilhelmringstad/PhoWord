import { html, useEffect, useMemo, useRef, useState } from "../lib/ui.js";
import { exactMatch, makeCustomWord, searchWords, wordId } from "../lib/words.js";
import { Icon } from "./icons.js";
import { Button, Dialog, ItemArt, Norwegian } from "./parts.js";

const DEFAULT_HINT = "Do you know the Norwegian word? Add it yourself. If not, ask your buddy in step 3.";

export function TypeWord({ open, onClose, onPick, knownWords, title = "Type a word", hint = DEFAULT_HINT }) {
  const [query, setQuery] = useState("");
  const [norwegian, setNorwegian] = useState("");
  const [english, setEnglish] = useState("");
  const [englishTouched, setEnglishTouched] = useState(false);
  const inputRef = useRef(null);
  useEffect(() => {
    if (open) {
      setQuery("");
      setNorwegian("");
      setEnglish("");
      setEnglishTouched(false);
      const timer = setTimeout(() => inputRef.current && inputRef.current.focus(), 60);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [open]);
  const trimmed = query.trim();
  const results = useMemo(() => (trimmed ? searchWords(knownWords, trimmed) : knownWords), [trimmed, knownWords]);
  const nothing = trimmed.length > 0 && results.length === 0;
  const meaning = englishTouched ? english : trimmed;
  const add = (event) => {
    event.preventDefault();
    const text = norwegian.trim();
    if (text.length < 2) {
      return;
    }
    const known = exactMatch(knownWords, text);
    onPick(known || makeCustomWord(text, meaning), known ? "list" : "typed");
  };
  return html`<${Dialog} open=${open} onClose=${onClose} title=${title} class="typeword">
    <label class="field">
      <span class="field__label">Search in English or Norwegian</span>
      <span class="search">
        <${Icon} name="search" />
        <input
          ref=${inputRef}
          class="input search__input"
          type="search"
          value=${query}
          placeholder="banana"
          autocomplete="off"
          autocapitalize="off"
          spellcheck=${false}
          onInput=${(event) => setQuery(event.target.value)}
        />
      </span>
    </label>
    ${results.length > 0 &&
    html`<ul class="results" aria-label=${trimmed ? "Matching words" : "Words PhoWord knows"}>
      ${results.map(
        (word) => html`<li key=${wordId(word)}>
          <button type="button" class="result" onClick=${() => onPick(word, "list")}>
            <${ItemArt} word=${word} class="result__art" />
            <span class="result__text">
              <${Norwegian} text=${word.norwegian} class="result__word" />
              <span class="muted small">${word.english}</span>
            </span>
            <${Icon} name="arrow-right" />
          </button>
        </li>`
      )}
    </ul>`}
    ${nothing &&
    html`<form class="addword" onSubmit=${add}>
      <p><strong>PhoWord doesn't know “${trimmed}” yet.</strong></p>
      <p class="muted">${hint}</p>
      <label class="field">
        <span class="field__label">Norwegian word</span>
        <input
          class="input"
          lang="nb"
          value=${norwegian}
          placeholder="en appelsin"
          autocomplete="off"
          autocapitalize="off"
          spellcheck=${false}
          onInput=${(event) => setNorwegian(event.target.value)}
        />
      </label>
      <label class="field">
        <span class="field__label">English meaning</span>
        <input
          class="input"
          value=${meaning}
          autocomplete="off"
          onInput=${(event) => {
            setEnglishTouched(true);
            setEnglish(event.target.value);
          }}
        />
      </label>
      <${Button} type="submit" variant="primary" icon="plus" disabled=${norwegian.trim().length < 2}>Add this word<//>
    </form>`}
  <//>`;
}
