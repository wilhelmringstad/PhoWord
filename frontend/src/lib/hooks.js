import { currentRoute } from "./router.js";
import { createStore, runtime, store } from "./store.js";
import { speak, stopSpeaking } from "./speech.js";
import { useEffect, useRef, useState } from "./ui.js";

const speaking = createStore(null);

export function say(text, options = {}) {
  const key = options.key || text;
  const started = speak(text, {
    rate: options.rate,
    onStart: () => speaking.set(key),
    onEnd: () => {
      speaking.set((current) => (current === key ? null : current));
      if (options.onEnd) {
        options.onEnd();
      }
    },
  });
  if (started) {
    speaking.set(key);
  }
  return started;
}

export function hush() {
  stopSpeaking();
  speaking.set(null);
}

export function useStore(source) {
  const [value, setValue] = useState(source.get());
  useEffect(() => {
    setValue(source.get());
    return source.subscribe(setValue);
  }, [source]);
  return value;
}

export function useAppState() {
  return useStore(store);
}

export function useRuntime() {
  return useStore(runtime);
}

export function useSpeaking() {
  return useStore(speaking);
}

export function useRoute() {
  const [route, setRoute] = useState(currentRoute());
  useEffect(() => {
    const update = () => setRoute(currentRoute());
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return route;
}

export function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, [query]);
  return matches;
}

export function useLatest(value) {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}
