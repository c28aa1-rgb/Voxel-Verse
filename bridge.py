"""Loopback-only Windows SMTC bridge. Run with Python 3.11 on Windows 10/11."""
import asyncio
import hmac
import json
import logging
import os
import signal
import sys
from datetime import datetime, timezone
from urllib.parse import parse_qs, urlsplit

from websockets.asyncio.server import serve
from websockets.exceptions import ConnectionClosed

LOG = logging.getLogger("voxel-bridge")
EMPTY = dict(title="", artist="", album="", duration=0.0, position=0.0, status="Stopped", available=False)


def is_spotify(app_id):
    value = app_id.casefold()
    return value == "spotify.exe" or value == "spotify" or value.startswith("spotifyab.spotifymusic_")


def position_seconds(position, updated, status, start, end, now=None):
    """SMTC timestamps use UTC. Never advance a paused or stopped session."""
    duration = max(0.0, (end - start).total_seconds())
    seconds = (position - start).total_seconds()
    if status == "Playing" and updated is not None:
        if updated.tzinfo is None:
            updated = updated.replace(tzinfo=timezone.utc)
        seconds += max(0.0, ((now or datetime.now(timezone.utc)) - updated).total_seconds())
    return max(0.0, min(duration, seconds)) if duration else max(0.0, seconds)


class MediaMonitor:
    def __init__(self):
        self.manager = None
        self.session = None
        self.metadata = {}
        self.refresh_at = 0

    async def read(self):
        from winsdk.windows.media.control import (
            GlobalSystemMediaTransportControlsSessionManager as SessionManager,
        )
        if self.manager is None:
            self.manager = await SessionManager.request_async()
        sessions = [s for s in self.manager.get_sessions() if is_spotify(s.source_app_user_model_id)]
        if not sessions:
            self.session = None
            self.metadata = {}
            return dict(EMPTY)
        # Prefer a playing Spotify session if both Store and standalone versions exist.
        session = next((s for s in sessions if s.get_playback_info().playback_status.name.lower() == "playing"), sessions[0])
        loop_time = asyncio.get_running_loop().time()
        if session != self.session or loop_time >= self.refresh_at:
            media = await asyncio.wait_for(session.try_get_media_properties_async(), timeout=2)
            self.metadata = dict(title=media.title or "", artist=media.artist or "", album=media.album_title or "")
            self.session = session
            self.refresh_at = loop_time + 0.5
        info = session.get_playback_info()
        raw_status = info.playback_status.name.lower()
        status = "Playing" if raw_status == "playing" else "Paused" if raw_status == "paused" else "Stopped"
        timeline = session.get_timeline_properties()
        duration = max(0.0, (timeline.end_time - timeline.start_time).total_seconds())
        return {
            **self.metadata,
            "duration": duration,
            "position": position_seconds(timeline.position, timeline.last_updated_time, status, timeline.start_time, timeline.end_time),
            "status": status,
            "available": True,
        }


async def run():
    if sys.platform != "win32":
        raise RuntimeError("Windows 10/11 is required for Spotify media sessions.")
    token = os.environ.get("VOXEL_BRIDGE_TOKEN", "")
    clients = set()
    state = dict(EMPTY)
    sampled_at = asyncio.get_running_loop().time()
    stop = asyncio.Event()
    monitor = MediaMonitor()

    async def client(socket):
        supplied = parse_qs(urlsplit(socket.request.path).query).get("token", [""])[0]
        if token and not hmac.compare_digest(token, supplied):
            await socket.close(1008, "Unauthorized")
            return
        clients.add(socket)
        try:
            await socket.send(json.dumps(state))
            await socket.wait_closed()
        except ConnectionClosed:
            pass
        finally:
            clients.discard(socket)

    async def send(socket, message):
        try:
            await asyncio.wait_for(socket.send(message), 0.08)
        except (ConnectionClosed, TimeoutError):
            clients.discard(socket)
            await socket.close()

    def shutdown(*_):
        stop.set()

    signal.signal(signal.SIGTERM, shutdown)
    signal.signal(signal.SIGINT, shutdown)
    # Parent closes stdin on graceful quit. A killed parent also closes the pipe.
    async def parent_watch():
        while await asyncio.to_thread(sys.stdin.buffer.readline):
            pass
        stop.set()

    async def sample_media():
        nonlocal state, sampled_at
        while not stop.is_set():
            try:
                state = await monitor.read()
                sampled_at = asyncio.get_running_loop().time()
            except Exception as error:
                LOG.warning("Media session temporarily unavailable: %s", error)
                state = {**EMPTY, "error": "Media session unavailable"}
                monitor.manager = None
                await asyncio.sleep(2)
            await asyncio.sleep(0.1)

    watcher = None
    sampler = None
    try:
        async with serve(client, "127.0.0.1", 8765, origins=[None, "null", "file://", "http://localhost:5173", "http://127.0.0.1:5173"], max_size=1024, max_queue=4):
            watcher = asyncio.create_task(parent_watch()) if os.environ.get("VOXEL_MANAGED") else None
            LOG.info("Ready at ws://localhost:8765")
            sampler = asyncio.create_task(sample_media())
            while not stop.is_set():
                tick = asyncio.get_running_loop().time()
                if clients:
                    payload = dict(state)
                    if payload["status"] == "Playing":
                        elapsed = max(0.0, tick - sampled_at)
                        position = payload["position"] + elapsed
                        payload["position"] = min(payload["duration"], position) if payload["duration"] else position
                    await asyncio.gather(*(send(socket, json.dumps(payload)) for socket in tuple(clients)))
                try:
                    await asyncio.wait_for(stop.wait(), max(0.001, 0.1 - (asyncio.get_running_loop().time() - tick)))
                except TimeoutError:
                    pass
    finally:
        if sampler:
            sampler.cancel()
            await asyncio.gather(sampler, return_exceptions=True)
        if watcher:
            watcher.cancel()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    try:
        asyncio.run(run())
    except (RuntimeError, OSError, ImportError) as error:
        LOG.error("%s", error)
        sys.exit(1)
