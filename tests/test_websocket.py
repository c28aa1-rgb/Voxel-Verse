import asyncio
import os
import signal
import unittest
from unittest.mock import AsyncMock, patch

from websockets.asyncio.client import connect
from websockets.exceptions import ConnectionClosedError
from bridge import EMPTY, run


class WebSocketTests(unittest.IsolatedAsyncioTestCase):
    async def test_authenticated_broadcast_and_rejection(self):
        old_signals = {s: signal.getsignal(s) for s in (signal.SIGTERM, signal.SIGINT)}
        try:
            with patch('bridge.sys.platform', 'win32'), patch.dict(os.environ, {'VOXEL_BRIDGE_TOKEN': 'test-token'}), patch('bridge.MediaMonitor.read', new=AsyncMock(return_value={**EMPTY, 'title': 'Test track', 'status': 'Playing', 'available': True})):
                server = asyncio.create_task(run())
                try:
                    for attempt in range(30):
                        try:
                            socket = await connect('ws://127.0.0.1:8765/?token=test-token')
                            break
                        except OSError:
                            await asyncio.sleep(0.02)
                    else:
                        self.fail('Bridge did not start')
                    async with socket:
                        import json
                        for _ in range(3):
                            data = json.loads(await asyncio.wait_for(socket.recv(), 0.5))
                            self.assertEqual(data['title'], 'Test track')
                    async with connect('ws://127.0.0.1:8765/?token=wrong') as rejected:
                        with self.assertRaises(ConnectionClosedError) as error:
                            await rejected.recv()
                        self.assertEqual(error.exception.rcvd.code, 1008)
                finally:
                    server.cancel()
                    with self.assertRaises(asyncio.CancelledError):
                        await server
        finally:
            for sig, previous in old_signals.items():
                signal.signal(sig, previous)
