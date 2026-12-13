import { useEffect, useRef, useState } from 'react';
import { STOPPED, validPlayback, PlaybackClock } from '../utils/playback';
import { demoTrack } from '../utils/demo';

export default function usePlayback(token, demo, demoPlaying) {
  const [track, setTrack] = useState(STOPPED);
  const [position, setPosition] = useState(0);
  const [connection, setConnection] = useState('connecting');
  const [visible, setVisible] = useState(false);
  const sample = useRef({ ...STOPPED, receivedAt: performance.now() });
  const pauseSince = useRef(null);
  const clock = useRef(new PlaybackClock());

  useEffect(() => {
    if (demo) return;
    let socket, retry, disposed = false, attempt = 0;
    const connect = () => {
      if (token === null) return;
      setConnection('connecting');
      socket = new WebSocket(`ws://127.0.0.1:8765/?token=${encodeURIComponent(token)}`);
      socket.onopen = () => { attempt = 0; setConnection('connected'); };
      socket.onmessage = (event) => {
        try {
          const value = JSON.parse(event.data);
          if (!validPlayback(value)) return;
          const now = performance.now();
          clock.current.update(value, now);
          sample.current = { ...value, receivedAt: now };
          setTrack(previous => JSON.stringify(previous) === JSON.stringify({ ...value, position: 0 }) ? previous : { ...value, position: 0 });
        } catch { /* An invalid frame cannot replace the last valid playback state. */ }
      };
      socket.onerror = () => socket.close();
      socket.onclose = () => {
        if (disposed) return;
        setConnection('disconnected');
        clock.current.reset();
        sample.current = { ...STOPPED, receivedAt: performance.now() };
        setTrack(STOPPED);
        retry = setTimeout(connect, Math.min(10000, 500 * 2 ** attempt++));
      };
    };
    sample.current = { ...STOPPED, receivedAt: performance.now() };
    setTrack(STOPPED);
    clock.current.reset();
    connect();
    return () => {
      disposed = true;
      clearTimeout(retry);
      if (socket) { socket.onclose = null; socket.onerror = null; socket.close(); }
    };
  }, [token, demo]);

  useEffect(() => {
    if (!demo) return;
    sample.current = { ...demoTrack, position: 18.2, status: demoPlaying ? 'Playing' : 'Paused', receivedAt: performance.now() };
    setTrack({ ...demoTrack, position: 0, status: demoPlaying ? 'Playing' : 'Paused' });
    setConnection('demo');
  }, [demo]);

  useEffect(() => {
    if (!demo) return;
    const now = performance.now();
    const old = sample.current;
    const position = old.position + (old.status === 'Playing' ? (now - old.receivedAt) / 1000 : 0);
    sample.current = { ...old, position: position % 48, status: demoPlaying ? 'Playing' : 'Paused', receivedAt: now };
    setTrack(previous => ({ ...previous, status: sample.current.status }));
  }, [demo, demoPlaying]);

  useEffect(() => {
    let frame;
    const animate = () => {
      const now = performance.now();
      const current = sample.current;
      const stale = !demo && now - current.receivedAt > 3000;
      let seconds;
      if (demo) seconds = (current.position + (current.status === 'Playing' ? (now - current.receivedAt) / 1000 : 0)) % 48;
      else seconds = clock.current.positionAt(now);
      setPosition(seconds);
      if (current.status === 'Playing' && !stale) pauseSince.current = null;
      else if (pauseSince.current === null) pauseSince.current = now;
      setVisible(Boolean(current.available && current.status !== 'Stopped' && !stale && (pauseSince.current === null || now - pauseSince.current < 5000)));
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [demo]);
  return { track, position, connection, visible };
}
