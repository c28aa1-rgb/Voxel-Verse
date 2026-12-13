import unittest
from datetime import datetime, timedelta, timezone
from bridge import is_spotify, position_seconds


class BridgeTests(unittest.TestCase):
    def test_session_filter(self):
        for app in ['Spotify.exe', 'SPOTIFY.EXE', 'SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify']:
            self.assertTrue(is_spotify(app))
        for app in ['Chrome.exe', 'FakeSpotify.exe', 'SpotifyAB.Fake']:
            self.assertFalse(is_spotify(app))

    def test_timeline_extrapolates_only_while_playing(self):
        now = datetime(2026, 1, 1, tzinfo=timezone.utc)
        args = (timedelta(seconds=15), now - timedelta(seconds=2))
        self.assertEqual(position_seconds(*args, 'Playing', timedelta(), timedelta(seconds=60), now), 17)
        self.assertEqual(position_seconds(*args, 'Paused', timedelta(), timedelta(seconds=60), now), 15)
        self.assertEqual(position_seconds(*args, 'Stopped', timedelta(), timedelta(seconds=60), now), 15)

    def test_timeline_bounds_and_start_offset(self):
        now = datetime.now(timezone.utc)
        self.assertEqual(position_seconds(timedelta(seconds=70), now, 'Playing', timedelta(seconds=10), timedelta(seconds=60), now), 50)
        self.assertEqual(position_seconds(timedelta(seconds=5), now, 'Paused', timedelta(seconds=10), timedelta(seconds=60), now), 0)

    def test_naive_datetime_and_future_timestamp(self):
        now = datetime(2026, 1, 1, tzinfo=timezone.utc)
        self.assertEqual(position_seconds(timedelta(seconds=10), now.replace(tzinfo=None), 'Playing', timedelta(), timedelta(seconds=60), now), 10)
        self.assertEqual(position_seconds(timedelta(seconds=10), now + timedelta(seconds=5), 'Playing', timedelta(), timedelta(seconds=60), now), 10)


if __name__ == '__main__':
    unittest.main()
