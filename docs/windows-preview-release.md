Portable preview for **Windows 10/11 x64**.

### Changes in 1.0.1

- Word timing uses syllable estimates rather than letter counts. Clear long-gap outliers use nearby lyric pacing, with conservative handling of short held phrases and explicit rests. Recorded line-start times stay unchanged.
- Real word timestamps in enhanced LRC are preserved when supplied.
- Fast words finish their entrance animations within their timing budget.
- Small playback-position corrections are smoothed; large seeks, pause/resume, and track changes apply immediately.
- A labeled **Quit** button is available directly on the overlay, including while locked.

Line-only lyric data still needs estimated word timing; this update does not claim audio-aligned syllable accuracy. Live lyric data for the reported songs was inspected, and timing regressions were exercised with synthetic fixtures. Full listening comparison on the user's Windows PC remains necessary.

Close the previous copy before launching this version. If you cannot find its tray icon, use Windows Task Manager to end Voxel Verse once.

Download **Voxel-Verse-1.0.1-x64.exe** from Assets. No Python, Node.js, npm, installation, or PowerShell setup is needed to run it.

1. Open Spotify desktop and play a track.
2. Run the downloaded executable.
3. Press **Ctrl+Shift+L** to unlock the overlay controls. Select **Kinetic Karaoke** for the stacked red/orange word animation.
4. Click **Quit** on the floating control pill, including while locked. The system tray also has a Quit option.

The app includes Electron, a private Python runtime, the Windows media-session bridge, and all bridge dependencies. It requires no Spotify Developer API credentials. Lyrics come from LRCLIB; word timings are estimated from line timestamps.

The Windows release workflow checks the build, JavaScript and Python regression tests, and imports of the private Python runtime, Windows SDK, and WebSocket dependencies. Browser controls were also checked in the development environment. This is an **unsigned test build**. Live Spotify playback and native overlay interaction still need testing on a Windows PC.
