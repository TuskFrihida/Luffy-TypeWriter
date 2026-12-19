# Luffy-TypeWriter

A small, always-on-top desktop widget that turns your plan into a checklist, one task at a time, and
saves everything as **plain Markdown in your [Obsidian](https://obsidian.md) vault**. It has an
anime-style look (an original goggles-and-scarf boy captain, Ember, drawn in bold anime ink lines, a twilight indigo / rose / gold palette, manga action lines, parchment paper), original
synthesized sound effects, a first-run tutorial, and **voice input** that runs locally on your machine.

Works on **Windows, macOS (Intel and Apple Silicon) and Linux**.

> New here? Read the **[User Guide](docs/USER_GUIDE.md)**. It covers installing, using the app, a full
> example day, and how to use Obsidian if you have never opened it.

## Features
- Write a plan (Markdown), paste it, drop a `.md` file on it, or **speak it**.
- Focus mode shows one task; full-list mode shows everything. Check/uncheck with animations and sound.
- Every change is saved immediately: the plan `.md`, a `.progress.json` sidecar, and an `Activity Log.md`
  with `[[links]]` back to each plan. Obsidian doesn't need to be running.
- Finish a plan, add a session note (typed or spoken); abort with **Ctrl+C** (log it or discard).
- **Your own mascot**: pick any PNG or JPG in ⚙ and it replaces the built-in character. The picture stays on your computer.
- Skippable tutorial on first run (replay with the **?** button).
- Voice-to-text with Whisper running offline in the app (English, French, Arabic, Spanish, German, Italian, Portuguese, or auto-detect).
  Audio is never uploaded or stored. A model (Fast 45 MB, Accurate 80 MB, Best 250 MB) downloads once on first use.
- **Smart arrangement**: when you dictate a plan, the app cleans filler words ("um, so I need to..."), splits run-on speech into
  separate tasks, puts urgent items first and "at the end" items last, orders timed tasks by clock time, groups them under
  sections (University, Work, Health, Home & Errands, Personal), picks a title ("Tomorrow's Plan"), and drops duplicates (English and French cues).
- Honest failure handling: if the vault is unreachable it tells you, keeps your change in memory and retries on demand.

## Install (for users)
Go to **[Releases](../../releases)** and download:

| System | File |
|---|---|
| Windows | `Luffy-TypeWriter-Setup-x.y.z.exe` |
| Mac with Apple chip (M1/M2/M3/M4) | `Luffy-TypeWriter-x.y.z-arm64.dmg` |
| Mac with Intel chip | `Luffy-TypeWriter-x.y.z-x64.dmg` |
| Linux | `Luffy-TypeWriter-x.y.z.AppImage` |

The installers are **not code-signed** (that needs paid developer certificates), so your system will warn you once:
- **Windows:** SmartScreen → *More info* → *Run anyway*.
- **macOS:** open the `.dmg`, drag the app to Applications, then **right-click the app → Open → Open**.
  If macOS says the app is "damaged", run `xattr -cr /Applications/Luffy-TypeWriter.app` in Terminal and open it again.

## Run from source
Requires [Node.js](https://nodejs.org) 20 or newer.
```bash
git clone https://github.com/TuskFrihida/Luffy-TypeWriter.git
cd Luffy-TypeWriter
npm install      # also prepares the speech engine (scripts/vendor.js)
npm start
```

## Build your own installer
```bash
npm run dist:win     # on Windows  -> dist/Luffy-TypeWriter-Setup-x.y.z.exe
npm run dist:mac     # on a Mac    -> dist/*.dmg (x64 + arm64)
npm run dist:linux   # on Linux    -> dist/*.AppImage
```
macOS installers can only be built **on a Mac**. This repo ships a GitHub Actions workflow that does it for you:
push a tag such as `v1.3.0` (`git tag v1.3.0 && git push origin v1.3.0`) and installers for all systems appear on the Releases page.

## Tests
```bash
npm test             # unit tests: Markdown parser, vault files, session logic
npm run test:e2e     # drives the real app (uses temporary folders, never your vault)
```

## How it is built
| Path | Role |
|---|---|
| `src/main/main.js` | window, IPC (sender-checked + validated), drag, resize, mic permission, `luffy://` origin |
| `src/main/preload.js` | the only bridge the UI gets (`window.pip`) |
| `src/main/store.js` | vault files: atomic writes, path guard, activity log |
| `src/main/session.js` | active plan: toggle, add task, finish, abort, restore |
| `src/shared/markdown.js` | plan parser and line editing (pure, unit tested) |
| `src/renderer/` | UI, mascot SVG, Web Audio sounds, effects, tutorial, voice recorder |
| `src/voice/voice-worker.src.js` | Whisper worker, bundled into `src/renderer/vendor/` by `scripts/vendor.js` |

Security: context isolation on, renderer sandboxed with no Node, strict Content-Security-Policy, narrow IPC,
path validation so nothing outside your vault folder is ever written or deleted, microphone permission granted
only to the app's own page and only for audio.

Settings (vault location, window position, sound, voice options, active plan) live in the OS app-data folder
(`%APPDATA%\Luffy-TypeWriter` on Windows, `~/Library/Application Support/Luffy-TypeWriter` on macOS). Your plans live only in your vault.

## Customising the mascot
To change it for yourself, use ⚙ → **USE MY PICTURE** (no code needed). To change the built-in character:

The character is drawn as layered SVG in a single function, `mascotSVG()` in `src/renderer/mascot.js`, and the
app icon is generated from it (`npm run icon`). He is an original character called Ember. To use your own artwork, replace that
function (keep the `data-mood` values `idle | cheer | wow | oops | wave`) and run `npm run icon`.

## License
MIT. See [LICENSE](LICENSE).
