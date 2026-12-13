# Voxel Verse

## Run the Windows app without development tools

Use the portable `release/Voxel-Verse-1.0.1-x64.exe` build on Windows 10/11 x64. It includes Electron, a private Python interpreter, and all bridge dependencies. No Python, Node.js, npm, administrator access, or PowerShell changes are required to run it. Open Spotify desktop, double-click the executable, and press Ctrl+Shift+L to unlock the controls. Click Quit on the overlay control pill, or use the system tray. This is an unsigned test build; Windows integration must be tested on a Windows PC.

A transparent Windows desktop lyrics overlay for Spotify. Electron owns the window and the lifecycle of a local Python SMTC bridge; React renders four animated lyric treatments. No Spotify Developer account, login, or API key is required. Track metadata is sent to LRCLIB to look up lyrics; audio and Spotify credentials are never read.

## Windows quick start

Requires **Windows 10 version 1809 or newer / Windows 11**, **Node.js 22 or 24**, and **64-bit Python 3.11**. Install Spotify's Windows desktop app (Store and standalone editions are supported). Browser Spotify is not a Spotify SMTC session and is deliberately excluded. The pinned winsdk wheel supports Python 3.11; do not use Python 3.13+ for this virtual environment.

From PowerShell:

```powershell
git clone https://github.com/c28aa1-rgb/Voxel-Verse.git
Set-Location Voxel-Verse
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd ci
npm.cmd run dev
```

The source files must first be committed to the remote if cloning a new copy. For an existing copy, start with `Set-Location` to that project directory. Explicitly invoking the virtual environment's Python avoids PowerShell activation policy changes. Electron launches the bridge automatically. Start a track in Spotify, then use the floating pill or **Ctrl+Shift+L** to unlock the overlay. If the shortcut is already taken, use the tray menu.

For a production renderer without the development server:

```powershell
npm.cmd run build
npm.cmd start
```

## Using the overlay

- **Lock:** lyric areas pass mouse clicks through to underlying apps. The small pill is an intentional interactive exception, found with native cursor hit testing even while the window ignores input. Hover it and click the lock icon to unlock.
- **Unlock:** open the style panel, change timing, or drag using the four-arrow grip. Lock again to restore click-through. Settings are saved under Electron's per-user app data directory.
- **Styles:** Apple Music Blur softly focuses the current line; Kinetic Karaoke (the default) builds short phrases word by word into oversized red/orange typographic stacks, with individual timed entrances, alternating tilts, changing scale, and occasional highlight blocks; Neon Cyber uses the same word-first composition with electric glow and stronger spring motion; Minimal Subtitle shows a single caption with progressive word emphasis. Apple Music Blur also focuses and highlights each word within its active line.
- **Timing:** −2.0s through +2.0s in 0.1s steps. Positive values advance the lyrics. Enhanced LRC word timestamps are used when present. For line-only lyrics, timing uses syllable estimates and nearby cadence, conservatively limiting obvious musical-gap outliers while keeping line starts fixed. Estimated word timing cannot match real audio-aligned timestamps exactly.
- **Desktop mode:** centers the window near the bottom of the current display, removes always-on-top, and sends it behind ordinary windows. This is a normal desktop-positioned window, not an Explorer WorkerW wallpaper attachment. Overlay mode restores the floating position and stays above ordinary apps. Exclusive fullscreen games and secure Windows screens can cover the overlay.
- **Pause / close:** lyrics fade away after five seconds paused, immediately when Spotify closes or stops, and after a stale bridge connection. The pill stays available. Unlock to see diagnostics and idle guidance.
- **Quit:** click the labeled Quit button on the floating pill. It works while locked and shuts down the bridge before the app exits.
- **Tray:** toggle lock, choose a preset, change mode, center the overlay, restart the bridge, or quit. Quit shuts down the child bridge. A single instance prevents accidental duplicate port listeners.

## Lyrics and playback

`bridge.py` checks only Spotify media sessions and broadcasts title, artist, album, duration, position, status, and availability every 100ms to `ws://localhost:8765` (IPv4 loopback). While playing, it adds elapsed UTC time since SMTC's `LastUpdatedTime` to `Position` and clamps it to the track bounds. The renderer extrapolates between samples with a monotonic animation clock, freezes on pause, and follows seek updates.

LRCLIB `/api/get` receives track, artist, album, and duration. If an exact result is missing or untimed, `/api/search` finds a matching track/artist with similar duration, preferring synced lyrics and album matches. Requests have timeouts; old song requests are discarded. A 50-track memory cache avoids repeat requests. LRC parsing supports repeated timestamps, offsets, duplicate stamps, blank instrumental sections, and fractional seconds. Untimed lyrics, instrumentals, missing results, and network errors have distinct states; untimed text is never presented as synchronized lyrics.

The Electron renderer has no Node access. A sandboxed preload exposes a narrow IPC API; lyric requests in the main process are restricted to LRCLIB. The bridge binds only to IPv4 loopback, restricts browser origins, and requires a fresh random token supplied by Electron. A manually launched standalone bridge has no token unless `VOXEL_BRIDGE_TOKEN` is set. Do not run a separate bridge alongside Electron: it owns port 8765.

## Build the portable Windows executable

Building the app requires Node.js 22+ and curl (included with current Windows 10/11). Python does not need to be installed for packaging. From PowerShell:

```powershell
npm.cmd ci
npm.cmd run dist:win
```

The bundler downloads a pinned official Python Software Foundation Windows runtime from NuGet and pinned Windows wheels from PyPI. It verifies every artifact against the SHA-512/SHA-256 digests in `scripts/windows-runtime.json`, isolates the interpreter from system Python installations, and packages the bridge next to the renderer. The result is `release/Voxel-Verse-1.0.1-x64.exe`, a portable executable that extracts its runtime into a temporary directory while running. Python and Node are bundled for end users; no source setup is needed.

For an NSIS installer, run `npm.cmd run dist:installer` on Windows. Linux can produce the unsigned portable build with `npm run build`, `npm run bridge:bundle`, and `npm exec electron-builder -- --win portable --x64 -c.win.signAndEditExecutable=false`. Disabling resource editing on Linux leaves Electron's internal executable icon/metadata intact; the portable launcher and tray use the app's icon. The builds are unsigned. Public distribution requires a Windows signing identity and electron-builder signing configuration. Never put certificates or passwords in the repository. Native Windows behavior must be tested on Windows before distributing a release.

## Validation

```powershell
npm.cmd test
.\.venv\Scripts\python.exe -m unittest discover -s tests -p "test_*.py"
npm.cmd run build
```

The unit suites cover enhanced LRC, syllable estimates, instrumental gaps, fixed line anchors, jitter correction, seeks, lookup fallback/cache, Spotify filtering, and timeline calculations. The browser smoke test also exercises a live simulated playback stream, fast words, backward seeks, pause, and the locked overlay Quit button. For real Windows acceptance, run `npm run dev` and check: play/pause/resume; seek forwards/backwards; skip tracks; close/reopen Spotify; keep another app beneath the overlay and verify click-through plus pill interaction; move the overlay while unlocked; change all four presets via panel and tray; switch desktop/overlay modes; quit and confirm the bridge exits; run the packaged installer and repeat. Pausing should hide lyrics after five seconds. Locked lyric areas should never take clicks.

For a browser-only design preview on any OS:

```powershell
npm.cmd run dev:web
```

Open `http://localhost:5173/?demo=1` locally. This explicitly labeled demo uses original text, supports pause and preset changes, and requires no external service. A browser cannot provide native transparency, desktop pinning, global shortcuts, or click-through. Without demo mode it can connect to a manually started, untokened bridge on Windows. The main process is used for LRCLIB networking in Electron; direct browser requests depend on LRCLIB's CORS policy.

Optional automated browser smoke test, using a separate install so project dependencies stay unchanged:

```powershell
npm.cmd install --prefix .browser-tools --no-save playwright
$env:VOXEL_PLAYWRIGHT_PATH = (Resolve-Path .browser-tools/node_modules/playwright).Path
node tests/browser-smoke.cjs
```

Start `npm run dev:web` first. Set `VOXEL_CHROMIUM_PATH` to a local Chromium executable, or install Playwright Chromium using `npx --prefix .browser-tools playwright install chromium`. Screenshots go to ignored `playwright-results/`.

## Troubleshooting

- **Bridge will not start:** ensure `.venv\Scripts\python.exe` exists and `pip install -r requirements.txt` completed under Python 3.11 x64. Run `.\.venv\Scripts\python.exe bridge.py` alone to read errors, stop it with Ctrl+C, then relaunch Electron. `VOXEL_PYTHON` can override the development Python executable with an absolute path.
- **Port 8765 in use:** quit the other overlay/standalone bridge and choose Restart media bridge in the tray. The app reports bind failures; resolve the conflict before using live playback.
- **No session:** use Spotify desktop and start playback. Restart Spotify if Windows does not publish its media session. Some Spotify versions or system configurations can supply delayed or incomplete SMTC metadata.
- **No lyrics:** LRCLIB coverage varies by recording/version. Allow HTTPS access to `lrclib.net`, check the track metadata, and use Retry lyrics after a network error.
- **No tray visible:** check Windows' hidden tray icons. Double-clicking the tray icon unlocks the window.

## Source map

```text
bridge.py                    Windows session monitoring + WebSocket server
requirements.txt             Python runtime dependencies
package.json / package-lock.json
vite.config.js / index.html  Vite, React, Tailwind, renderer CSP
electron/main.js             Native window, tray, IPC, bridge lifecycle
electron/preload.cjs         Sandboxed renderer API
electron/icon.png / icon.ico App and tray artwork
src/App.jsx                  Settings and overlay composition
src/index.css                Transparent layout, preset styling
src/components/Lyrics.jsx    Framer Motion lines + word fills
src/hooks/usePlayback.js     Reconnecting WebSocket + smooth clock
src/utils/lrclib.js           Lookup, cache, LRC parser, word timings
src/utils/wordTiming.js       Syllable weights, cadence inference, animation budgets
src/utils/playback.js         Playback validation and a jitter-resistant clock
src/utils/demo.js             Original demonstration text
scripts/bundle-bridge.mjs     Verified private Windows runtime bundler
scripts/windows-runtime.json Pinned runtime artifact URLs and checksums
tests/                       JS, Python, and browser validation
```

## Kinetic motion reference

The first refined preset is Kinetic Karaoke: words build into compact, tilted red/orange stacks with large size differences, timed entrances, and occasional rectangular highlights. Each short phrase has at most four words, and the layout is derived directly from the current playback time so backward and forward seeks stay correct. Browser demo mode adds a warm edge glow; the native overlay keeps its transparent background. Inter Variable is bundled locally; its OFL license is in `public/fonts/Inter-OFL.txt` and ships with the renderer.

The user-requested public website capture is stored at `reference/voxelverse-website-demo.mp4` (30 seconds, silent). It is a reference recording of the original website, excluded from Git and Electron packaging. Our separately implemented demo can be recorded with `node scripts/record-demo.cjs` while the Vite server runs, using the same optional Playwright setup as the browser smoke test and with Playwright's FFmpeg installed. The recording uses original demonstration text and writes `playwright-results/kinetic-poster-demo.webm`.

## Publish a Windows preview through GitHub

Run **Actions → Build Windows release → Run workflow** in this repository. The workflow uses a Windows runner, runs the tests, builds the portable executable, verifies imports in its private Windows Python runtime, and publishes a preview release with the executable and SHA-256 checksum. It uses GitHub's temporary workflow token with `contents: write`; no personal access token or signing secret is required. Choose a new release tag for each run.
