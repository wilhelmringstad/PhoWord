# PhoWord frontend

PhoWord helps international students learn Norwegian from the things around them: take a photo of a thing, get the Norwegian word, use it in a short shop scene, then talk to a buddy. This folder is the whole web app. It is plain HTML, CSS and JavaScript, so there is nothing to install and nothing to build.

## Start the app

### With the PhoWord API (the exhibition setup)

The API in `app/api/main.py` already serves this folder, so the app and the API share `http://localhost:8000`. Put this folder at `app/frontend`, then start the API from the `app` folder:

```
cd app
uvicorn api.main:app --port 8000
```

Open `http://localhost:8000` in Chrome. The sidebar shows "Server connected" when the app talks to the real API. The API must be started from `app`, because it looks for the folder `frontend` next to where it runs.

If the app and the API run on different addresses, set `apiBase` in `config.js` (for example `"http://localhost:8000"`) and allow the app's address with CORS in the API:

```python
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_methods=["*"], allow_headers=["*"])
```

### Working on the design without the API

Set `mode: "demo"` in `config.js`, then run this from this folder:

```
python3 tools/serve.py
```

On Windows the command is `python tools/serve.py`. With Node, `node tools/serve.mjs` does the same. Open `http://localhost:5173`. The app then gives built-in sample answers in the same format as the API, without any label, so set `mode` back to `"live"` before the exhibition. Opening `index.html` directly from the file system does not work, because browsers only load JavaScript modules and the camera from a server address.

After you change files, reload with Cmd+Shift+R (Ctrl+Shift+R on Windows) so Chrome does not use old copies.

## Real API or sample answers

`mode` in `config.js` decides where answers come from. There is no switch in the app.

| Mode | What it does |
| --- | --- |
| `"live"` (default) | Always uses the API and the trained model. A failed call shows an error with "Try again". If the server is off, the app shows "Server offline" and connects by itself when the server answers again. |
| `"demo"` | Never calls the API. Only for working on the design without the server. |
| `"auto"` | Uses the API when it answers, and sample answers when it does not. |

## What the app expects from the API

All calls are in `src/lib/api.js`. Answers are checked in `src/lib/contract.js`.

| Call | The app sends | The app reads |
| --- | --- | --- |
| `POST /recognize` | `multipart/form-data` with the field `image` (a JPEG, `photo.jpg`) | `object`, `norwegian`, `english`, `sentence`, `sentence_english`, `confidence` (0 to 1), `sure`, `alternatives` (`object`, `norwegian`, `confidence`) |
| `GET /words` | nothing | a list of words with `object`, `norwegian`, `english`, `sentence`, `sentence_english` |
| `GET /scenario?object_name=banana` | the class key of the chosen word | `steps`, each with `cashier`, `cashier_english`, `expected`, `expected_english` |
| `POST /check-text` | `multipart/form-data` with `expected` and `text` | `heard`, `correct`, `wrong_words`, `feedback` |
| `POST /check-audio` | `multipart/form-data` with `expected` and `audio`, a WAV file (`answer.wav`, 16 kHz, mono, 16-bit) made in the browser from the recording | `heard`, `correct`, `wrong_words`, `feedback` |

The class keys are used exactly as they are: `banana`, `apple`, `energy_drink`, `chewing_gum`, `health_supplement`. Words the learner types in themselves have no class key. They get a scene written in the browser, and their answers are still checked by `POST /check-text` and `POST /check-audio`.

## Settings in `config.js`

| Setting | Meaning |
| --- | --- |
| `mode` | `"live"`, `"demo"` or `"auto"`, see above. |
| `apiBase` | Address of the API, or a path in front of the calls such as `"/api"`. Empty means the same address as the app. |
| `capture.crop` | `"box"` sends only the dashed box in the camera picture. `"frame"` sends what the learner sees. `"full"` sends the whole camera picture. Try `"full"` if the model does better on whole pictures. |
| `capture.maxSize`, `capture.quality` | Longest side in pixels and JPEG quality of the photo that is sent. |
| `timeouts` | How long the app waits for each call, in milliseconds. Raise `check` if the speech model is slow on the first answer. |
| `recording` | Longest and shortest recording. |
| `triesBeforeAnswer` | Wrong tries before the app shows the right sentence. |
| `mascotName`, `buddyName` | The bear's name and the buddy's name on the Talk screen. A buddy name typed in Settings wins. |

## Before the exhibition

1. Open the app in Chrome on the laptop. Allow the camera on Collect and the microphone in the shop scene once. Chrome remembers the choice for `localhost`.
2. Open Settings and press "Test the voice". If the app says there is no Norwegian voice, add one in the system settings (macOS: Accessibility, Spoken Content, System Voice, Manage Voices, Norwegian) and reload. Without a Norwegian voice the Hear buttons are switched off and everything else still works.
3. Check that `mode` in `config.js` is `"live"` and that Settings says "Connected to the PhoWord server."
4. Between visitors, use Settings, "Start fresh". It clears words, streak and progress and adds one line with counts to the visitor log, which you can download as CSV under "Exhibition tools".
5. "Exhibition tools" also has the buddy's name for the Talk screen and a test date, so you can show the streak growing from one day to the next.

## Devices

The layout follows the width: a sidebar on laptops and wide tablets, a top bar and bottom tabs on phones and narrow tablets. Camera and microphone only work on `localhost` or over HTTPS. A phone that opens the laptop's address over plain `http` gets "Take photo" through the phone's own camera app, "Upload photo", "Type a word" and typed answers instead. The same happens when the app is shown inside another page that does not pass on the camera and the microphone.

## Where things are

| Path | Content |
| --- | --- |
| `index.html`, `config.js` | Entry page and the settings above. |
| `src/lib/` | Logic without screens: API calls, sample answers for design work, storage, streak, quiz, camera, recording, speech. |
| `src/screens/` | Home, Collect, Shop, My words, Quiz, Talk, Progress, Done. |
| `src/ui/` | Shared parts: navigation, the bear, buttons, dialogs, Settings. |
| `styles/` | Colours and type in `tokens.css`, then base, components, navigation and screens. |
| `assets/logo/` | Camera mark, wordmark, full logo and app icons as SVG, plus PNG copies of the logo and the mark for reports and posters. |
| `assets/mascot/`, `assets/items/`, `assets/art/` | The bear, the five things and the shop and buddy drawings. |
| `vendor/` | Preact and htm (MIT and Apache 2.0), copied in so the app runs offline. |
| `tools/`, `tests/` | A small local server and tests. Not needed to run the app. |

Words, progress and settings are stored in the browser under the key `phoword.v1`. Photos and recordings are sent to the API and are not stored by the app.

## Tests

```
npm test
```

runs the unit tests with Node 20 or newer and needs no packages.

```
npm install --no-save playwright-core
npm run test:browser
```

runs the browser tests in the Chrome that is installed on the machine, with a fake camera and microphone. Set `PHOWORD_CHROME` to the path of Chrome if it is not found. The browser tests start their own server and their own stand-in API, so the real API does not have to run.

## Fonts and licences

Schibsted Grotesk and Fraunces are included under the SIL Open Font License, see `assets/fonts/`. Preact and htm keep their licence files in `vendor/`.
