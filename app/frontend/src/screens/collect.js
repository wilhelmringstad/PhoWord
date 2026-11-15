import { config } from "../../config.js";
import { ApiError, describeError, getMode, recognize } from "../lib/api.js";
import {
  cameraPermission,
  cameraSupported,
  captureFrame,
  describeCameraError,
  listCameras,
  openCamera,
  stopStream,
  streamInfo,
} from "../lib/camera.js";
import { useAppState, useRuntime } from "../lib/hooks.js";
import { fileToJpeg } from "../lib/image.js";
import { href, navigate } from "../lib/router.js";
import { count, markCollected, pushToast, removeWord, saveWord, updateSession } from "../lib/store.js";
import { html, useEffect, useLayoutEffect, useMemo, useRef, useState } from "../lib/ui.js";
import { findWord, tillSentence, wordId } from "../lib/words.js";
import { Bear, Coach } from "../ui/bear.js";
import { Icon } from "../ui/icons.js";
import { Button, Chip, cx, HearButton, IconButton, ItemArt, Norwegian, PageHead, Pill, VoiceNote } from "../ui/parts.js";
import { TypeWord } from "../ui/typeword.js";

const TOUCH = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

function useCamera() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const aliveRef = useRef(true);
  const wantedRef = useRef(false);
  const [status, setStatus] = useState("off");
  const [problem, setProblem] = useState(null);
  const [mirrored, setMirrored] = useState(true);
  const [devices, setDevices] = useState([]);

  const release = () => {
    stopStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const start = async (deviceId) => {
    if (!cameraSupported()) {
      setProblem({
        kind: "unsupported",
        message: "The camera can't be opened in this browser. Upload a photo or type a word instead.",
      });
      setStatus("error");
      return false;
    }
    wantedRef.current = true;
    setProblem(null);
    setStatus("starting");
    try {
      const stream = await openCamera(deviceId);
      if (!aliveRef.current || !wantedRef.current) {
        stopStream(stream);
        return false;
      }
      release();
      streamRef.current = stream;
      const video = videoRef.current;
      video.srcObject = stream;
      try {
        await video.play();
      } catch (error) {
        video.setAttribute("data-autoplay", "blocked");
      }
      stream.getVideoTracks().forEach((track) =>
        track.addEventListener("ended", () => {
          if (streamRef.current === stream && aliveRef.current) {
            release();
            setProblem({ kind: "busy", message: "The camera stopped. Turn it on again, or upload a photo." });
            setStatus("error");
          }
        })
      );
      setMirrored(streamInfo(stream).mirrored);
      setStatus("live");
      listCameras().then((list) => aliveRef.current && setDevices(list));
      return true;
    } catch (error) {
      if (!aliveRef.current) {
        return false;
      }
      setProblem(describeCameraError(error));
      setStatus("error");
      return false;
    }
  };

  const flip = () => {
    const current = streamInfo(streamRef.current).deviceId;
    const index = devices.findIndex((device) => device.deviceId === current);
    const next = devices[(index + 1) % devices.length];
    if (next) {
      release();
      start(next.deviceId);
    }
  };

  useLayoutEffect(() => {
    aliveRef.current = true;
    cameraPermission().then((permission) => {
      if (aliveRef.current && permission === "granted" && cameraSupported() && !streamRef.current) {
        start();
      }
    });
    const onVisibility = () => {
      if (document.hidden) {
        if (streamRef.current) {
          release();
          setStatus("off");
        }
      } else if (wantedRef.current && !streamRef.current) {
        start();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      aliveRef.current = false;
      wantedRef.current = false;
      document.removeEventListener("visibilitychange", onVisibility);
      release();
    };
  }, []);

  return { videoRef, status, problem, mirrored, devices, start, flip };
}

function percent(value) {
  return `${Math.round(value * 100)}%`;
}

function sourceLabel(card) {
  if (card.source === "typed") {
    return { icon: "pencil", text: "You typed this" };
  }
  if (card.source === "list") {
    return { icon: "words", text: "From the word list" };
  }
  if (card.corrected) {
    return { icon: "check", text: "You picked this" };
  }
  return { icon: "camera", text: card.confidence === null ? "AI guess" : `${percent(card.confidence)} sure` };
}

function CardEmpty({ knownWords }) {
  const things = knownWords.filter((word) => word.object);
  return html`<div class="wordcard wordcard--empty">
    <${Coach} title="Your word shows up here">
      Hold one thing inside the box and take a photo.
    <//>
    ${things.length > 0 &&
    html`<ul class="known" aria-label="Things PhoWord can recognise">
      ${things.map(
        (word) => html`<li key=${word.object} class="known__item">
          <${ItemArt} word=${word} />
          <span>${String(word.english).replace(/^(a|an)\s+/i, "")}</span>
        </li>`
      )}
    </ul>`}
  </div>`;
}

function CardLoading() {
  return html`<div class="wordcard wordcard--loading" role="status">
    <${Bear} mood="think" decorative=${true} />
    <p class="wordcard__wait">Looking at your photo…</p>
  </div>`;
}

function CardError({ card, onRetry, onRetake, onType }) {
  return html`<div class="wordcard wordcard--error" role="alert">
    <${Pill} tone="bad" icon="alert">No answer<//>
    <h2 class="wordcard__title" tabindex="-1" data-card-title>That didn't work</h2>
    <p>${card.message}</p>
    <div class="stack stack--tight">
      <${Button} variant="primary" icon="retry" block=${true} onClick=${onRetry}>Try again<//>
      <${Button} icon="camera" block=${true} onClick=${onRetake}>Take a new photo<//>
      <${Button} icon="keyboard" block=${true} onClick=${onType}>Type a word<//>
    </div>
  </div>`;
}

function CardUnsure({ card, options, onChoose, onRetake, onType }) {
  return html`<div class="wordcard wordcard--unsure">
    <${Pill} tone="almost" icon="info">Not sure<//>
    <h2 class="wordcard__title" tabindex="-1" data-card-title>I'm not sure what this is</h2>
    <p class="muted">Take a new photo, or pick the right word.</p>
    <ul class="guesses" aria-label="My best guesses">
      ${options.map(
        (option) => html`<li key=${wordId(option.word)}>
          <button type="button" class="guess" onClick=${() => onChoose(option.word, "picked")}>
            <${ItemArt} word=${option.word} class="guess__art" />
            <span class="guess__text">
              <${Norwegian} text=${option.word.norwegian} class="guess__word" />
              <span class="muted small">${option.word.english}</span>
            </span>
            ${option.confidence !== null && html`<span class="guess__score">${percent(option.confidence)}</span>`}
          </button>
        </li>`
      )}
    </ul>
    <div class="stack stack--tight">
      <${Button} variant="primary" icon="camera" block=${true} onClick=${onRetake}>Take a new photo<//>
      <${Button} icon="keyboard" block=${true} onClick=${onType}>Type the word<//>
    </div>
  </div>`;
}

function CardReady({ card, saved, inSession, options, onSave, onPractise, onChoose, onType }) {
  const word = card.word;
  const sentence = tillSentence(word);
  const label = sourceLabel(card);
  return html`<div class="wordcard wordcard--ready">
    <${Pill} icon=${label.icon}>${label.text}<//>
    <div class="wordcard__top">
      <div class="grow">
        <h2 class="wordcard__word" tabindex="-1" data-card-title><${Norwegian} text=${word.norwegian} /></h2>
        <p class="wordcard__english">${word.english || "Your own word"}</p>
      </div>
      <${ItemArt} word=${word} class="wordcard__art" />
    </div>
    <${HearButton} text=${word.norwegian} label="Hear it" />
    <div class="sentence">
      <p class="sentence__label">Say it at the till</p>
      <p class="sentence__no"><${Norwegian} text=${sentence.norwegian} article=${false} /></p>
      ${sentence.english && html`<p class="sentence__en">${sentence.english}</p>`}
      <${HearButton} text=${sentence.norwegian} label="Hear sentence" size="sm" rate=${0.85} />
    </div>
    <${VoiceNote} />
    <div class="wordcard__actions">
      ${inSession
        ? html`<${Button} variant="primary" size="lg" block=${true} iconEnd="arrow-right" onClick=${onPractise}>
            ${saved ? "Go to step 2: Practise" : "Save and go to step 2"}
          <//>`
        : html`${saved
              ? html`<p class="saved" role="status"><${Icon} name="check" /> Saved in your words</p>`
              : html`<${Button} variant="primary" size="lg" block=${true} icon="words" onClick=${onSave}>Save to my words<//>`}
            <${Button} variant=${saved ? "primary" : "secondary"} block=${true} iconEnd="arrow-right" onClick=${onPractise}>
              ${saved ? "Practise this word in the shop" : "Save and practise in the shop"}
            <//>`}
    </div>
    <div class="notright">
      <p class="notright__label">Not right? Pick the right word:</p>
      <div class="chips">
        ${options.map(
          (option) => html`<${Chip} key=${wordId(option.word)} onClick=${() => onChoose(option.word, "corrected")}>
            <${Norwegian} text=${option.word.norwegian} />
          <//>`
        )}
        <${Chip} onClick=${onType}><${Icon} name="pencil" size=${16} /> Type it<//>
      </div>
    </div>
  </div>`;
}

export function Collect({ route, inSession }) {
  const state = useAppState();
  const run = useRuntime();
  const camera = useCamera();
  const [photo, setPhoto] = useState(null);
  const [card, setCard] = useState(null);
  const [typing, setTyping] = useState(route.params.type === "1");
  const guideRef = useRef(null);
  const cardRef = useRef(null);
  const fileRef = useRef(null);
  const snapRef = useRef(null);
  const requestRef = useRef(0);
  const photoRef = useRef(null);
  photoRef.current = photo;

  useEffect(
    () => () => {
      requestRef.current += 1;
      if (photoRef.current) {
        URL.revokeObjectURL(photoRef.current.url);
      }
    },
    []
  );

  const cardStatus = card ? card.status : "empty";
  useEffect(() => {
    if (cardStatus === "empty" || cardStatus === "loading" || !cardRef.current) {
      return;
    }
    const node = cardRef.current;
    const rect = node.getBoundingClientRect();
    if (rect.top > window.innerHeight * 0.5) {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      node.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
    }
    const title = node.querySelector("[data-card-title]");
    if (title) {
      title.focus({ preventScroll: true });
    }
  }, [cardStatus, card && card.word && wordId(card.word)]);

  const savedEntry = card && card.word ? state.words.find((entry) => entry.id === wordId(card.word)) : null;
  const savedId = savedEntry ? savedEntry.id : null;
  useEffect(() => {
    if (savedId) {
      markCollected();
      if (inSession) {
        updateSession({ wordId: savedId });
      }
    }
  }, [savedId, inSession]);

  const fullWord = (item) => {
    const known = findWord(run.knownWords, item.object) || {};
    return {
      object: item.object || null,
      norwegian: item.norwegian || known.norwegian || "",
      english: item.english || known.english || "",
      sentence: item.sentence || known.sentence || "",
      sentence_english: item.sentence_english || known.sentence_english || "",
    };
  };

  const runRecognition = async (blob, source) => {
    requestRef.current += 1;
    const request = requestRef.current;
    const mode = getMode();
    setCard({ status: "loading", source });
    count({ photos: 1 });
    try {
      const result = await recognize(blob);
      if (requestRef.current !== request) {
        return;
      }
      const word = fullWord(result);
      if (!word.norwegian) {
        throw new ApiError("format", "The recognition answer has no Norwegian word.");
      }
      if (!result.sure) {
        count({ unsure: 1 });
      }
      setCard({
        status: "ready",
        source,
        word,
        confidence: result.confidence,
        sure: result.sure,
        alternatives: result.alternatives,
        mode,
        corrected: false,
        savedHere: false,
      });
    } catch (error) {
      if (requestRef.current !== request) {
        return;
      }
      setCard({ status: "error", source, message: describeError(error), blob });
    }
  };

  const showPhoto = (blob, source) => {
    if (photoRef.current) {
      URL.revokeObjectURL(photoRef.current.url);
    }
    setPhoto({ url: URL.createObjectURL(blob), source, mirrored: source === "camera" && camera.mirrored });
    runRecognition(blob, source);
  };

  const takePhoto = async () => {
    try {
      const blob = await captureFrame(camera.videoRef.current, {
        mode: config.capture.crop,
        box: guideRef.current,
        maxSize: config.capture.maxSize,
        quality: config.capture.quality,
      });
      showPhoto(blob, "camera");
    } catch (error) {
      pushToast(error.message, "bad");
    }
  };

  const onFile = async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    try {
      const blob = await fileToJpeg(file, { maxSize: config.capture.maxSize, quality: config.capture.quality });
      showPhoto(blob, "upload");
    } catch (error) {
      pushToast(error.message, "bad");
    }
  };

  const clearPhoto = () => {
    requestRef.current += 1;
    if (photoRef.current) {
      URL.revokeObjectURL(photoRef.current.url);
    }
    setPhoto(null);
    setCard(null);
  };

  const retake = () => {
    clearPhoto();
    if (camera.status !== "live" && camera.status !== "starting") {
      if (cameraSupported()) {
        camera.start();
      } else if (TOUCH && snapRef.current) {
        snapRef.current.click();
      }
    }
    const top = document.querySelector(".finder");
    if (top && top.getBoundingClientRect().top < 0) {
      top.scrollIntoView({ block: "start" });
    }
  };

  const choose = (word, how) => {
    const previous = card && card.status === "ready" ? card : null;
    const replacing = Boolean(previous && wordId(previous.word) !== wordId(word));
    const fromPhoto = Boolean(previous && (previous.source === "camera" || previous.source === "upload"));
    if (replacing && previous.savedHere) {
      removeWord(wordId(previous.word));
      pushToast(`Removed “${previous.word.norwegian}” from your words.`);
    }
    if (replacing && fromPhoto && how !== "picked") {
      count({ corrections: 1 });
    }
    const keepsPhoto = Boolean(previous) && (how === "corrected" || how === "picked");
    setCard({
      status: "ready",
      source: keepsPhoto ? previous.source : how,
      word,
      confidence: null,
      sure: true,
      alternatives: [],
      corrected: keepsPhoto,
      savedHere: false,
    });
    setTyping(false);
  };

  const save = () => {
    const result = saveWord(card.word, card.source);
    if (result.added) {
      setCard((current) => (current ? { ...current, savedHere: true } : current));
      pushToast(`Saved “${card.word.norwegian}” to your words.`, "good");
    }
    return result.entry;
  };

  const practise = () => {
    const entry = savedEntry || save();
    if (inSession) {
      updateSession({ wordId: entry.id });
    }
    navigate("/shop", { word: entry.id });
  };

  const options = useMemo(() => {
    if (!card || card.status !== "ready") {
      return [];
    }
    const current = wordId(card.word);
    const list = [];
    const seen = new Set();
    const push = (word, confidence) => {
      const id = wordId(word);
      if (!seen.has(id)) {
        seen.add(id);
        list.push({ word, confidence });
      }
    };
    if (!card.sure) {
      push(card.word, card.confidence);
    } else {
      seen.add(current);
    }
    (card.alternatives || []).forEach((item) => {
      const word = fullWord(item);
      if (word.norwegian) {
        push(word, item.confidence);
      }
    });
    if (card.sure && list.length < 3) {
      run.knownWords.filter((word) => word.object).forEach((word) => list.length < 3 && push(word, null));
    }
    return list;
  }, [card, run.knownWords]);

  const live = camera.status === "live";
  const busy = cardStatus === "loading";
  const canLive = cameraSupported();
  const primary = photo
    ? canLive || TOUCH
      ? { label: "New photo", icon: "retry", action: retake }
      : null
    : live
    ? { label: "Take photo", icon: "camera", action: takePhoto }
    : canLive
    ? { label: camera.status === "error" ? "Try the camera again" : "Turn on the camera", icon: "camera", action: () => camera.start() }
    : TOUCH
    ? { label: "Take photo", icon: "camera", action: () => snapRef.current && snapRef.current.click() }
    : null;

  return html`<div class="page page--collect">
    <${PageHead}
      eyebrow=${inSession ? "Step 1 of 3" : null}
      title="Collect"
      sub="Take a photo of one thing and get its Norwegian word."
    />
    <div class="split split--collect">
      <section class="stack" aria-label="Camera">
        <div class=${cx("finder", `finder--${photo ? "photo" : camera.status}`)}>
          <video
            ref=${camera.videoRef}
            class=${cx("finder__video", camera.mirrored && "is-mirrored")}
            data-mirrored=${camera.mirrored ? "true" : "false"}
            playsinline
            muted
            autoplay
            aria-label="Camera picture"
          ></video>
          ${photo && html`<img class=${cx("finder__photo", photo.mirrored && "is-mirrored")} src=${photo.url} alt="Your photo" />`}
          ${!photo && live && html`<div class="finder__guide" ref=${guideRef} aria-hidden="true"></div>`}
          ${(photo || live) && html`<span class="finder__tag">${photo ? "Your photo" : "Camera"}</span>`}
          ${!photo && live && html`<p class="finder__hint">Hold one thing inside the box</p>`}
          ${!photo &&
          live &&
          camera.devices.length > 1 &&
          html`<${IconButton} icon="swap" label="Switch camera" class="finder__flip" onClick=${camera.flip} />`}
          ${!photo &&
          camera.status === "off" &&
          html`<div class="finder__idle">
            <${Bear} decorative=${true} />
            <p>${canLive ? "Turn on the camera to scan a thing." : "Upload a photo of a thing, or type a word."}</p>
          </div>`}
          ${!photo && camera.status === "starting" && html`<div class="finder__idle" role="status"><span class="spinner"></span><p>Starting the camera…</p></div>`}
          ${!photo &&
          camera.status === "error" &&
          html`<div class="finder__idle" role="alert">
            <${Icon} name="alert" size=${32} />
            <p>${camera.problem ? camera.problem.message : "The camera couldn't start."}</p>
          </div>`}
          ${busy && html`<div class="finder__scan" aria-hidden="true"></div>`}
        </div>
        <div class="finder__actions">
          ${primary &&
          html`<${Button} variant="primary" size="lg" icon=${primary.icon} disabled=${busy || camera.status === "starting"} onClick=${primary.action}>
            ${primary.label}
          <//>`}
          <${Button} size="lg" variant=${primary ? "secondary" : "primary"} icon="upload" disabled=${busy} onClick=${() => fileRef.current && fileRef.current.click()}>
            Upload photo
          <//>
          <${Button} size="lg" icon="keyboard" onClick=${() => setTyping(true)}>Type a word<//>
        </div>
        <input ref=${fileRef} class="visually-hidden" type="file" accept="image/*" tabindex="-1" aria-hidden="true" onChange=${onFile} />
        <input
          ref=${snapRef}
          class="visually-hidden"
          type="file"
          accept="image/*"
          capture="environment"
          tabindex="-1"
          aria-hidden="true"
          onChange=${onFile}
        />
      </section>

      <section class="collect__card" ref=${cardRef} aria-label="Your word" aria-live="polite">
        ${cardStatus === "empty" && html`<${CardEmpty} knownWords=${run.knownWords} />`}
        ${cardStatus === "loading" && html`<${CardLoading} />`}
        ${cardStatus === "error" &&
        html`<${CardError} card=${card} onRetry=${() => runRecognition(card.blob, card.source)} onRetake=${retake} onType=${() => setTyping(true)} />`}
        ${cardStatus === "ready" &&
        !card.sure &&
        html`<${CardUnsure} card=${card} options=${options} onChoose=${choose} onRetake=${retake} onType=${() => setTyping(true)} />`}
        ${cardStatus === "ready" &&
        card.sure &&
        html`<${CardReady}
          card=${card}
          saved=${Boolean(savedEntry)}
          inSession=${inSession}
          options=${options}
          onSave=${save}
          onPractise=${practise}
          onChoose=${choose}
          onType=${() => setTyping(true)}
        />`}
        ${inSession &&
        cardStatus !== "ready" &&
        html`<p class="collect__skip"><a class="link" href=${href("/shop")}>Skip to step 2</a></p>`}
      </section>
    </div>
    <${TypeWord} open=${typing} onClose=${() => setTyping(false)} onPick=${choose} knownWords=${run.knownWords} />
  </div>`;
}
