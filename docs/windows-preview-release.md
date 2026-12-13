Portable preview for **Windows 10/11 x64**.

Download **Voxel-Verse-1.0.0-x64.exe** from Assets. No Python, Node.js, npm, installation, or PowerShell setup is needed to run it.

1. Open Spotify desktop and play a track.
2. Run the downloaded executable.
3. Press **Ctrl+Shift+L** to unlock the overlay controls. Select **Kinetic Karaoke** for the stacked red/orange word animation.
4. Quit from the system tray.

The app includes Electron, a private Python runtime, the Windows media-session bridge, and all bridge dependencies. It requires no Spotify Developer API credentials. Lyrics come from LRCLIB; word timings are estimated from line timestamps.

The Windows release workflow checks the build, 16 unit tests, and imports of the private Python runtime, Windows SDK, and WebSocket dependencies. Browser controls were also checked in the development environment. This is an **unsigned test build**. Live Spotify playback and native overlay interaction still need testing on a Windows PC.
