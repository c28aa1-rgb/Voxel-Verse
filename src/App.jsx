import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ArrowUpRight, Check, ChevronDown, Headphones, Layers, LockKeyhole, Monitor, Move, Pause, Play, Power, Radio, RotateCcw, Settings2, Sparkles, Unlock, X } from 'lucide-react';
import Lyrics from './components/Lyrics';
import usePlayback from './hooks/usePlayback';
import { fetchLyrics } from './utils/lrclib';
import { demoLines } from './utils/demo';

const presets = [
  { id: 'apple', name: 'Apple Music Blur', detail: 'Soft focus. Every word in its place.', glyph: 'Aa' },
  { id: 'karaoke', name: 'Kinetic Karaoke', detail: 'Big words. Tight stacks. A little attitude.', glyph: 'W̲' },
  { id: 'neon', name: 'Neon Cyber', detail: 'Word by word, with an electric edge.', glyph: '✳' },
  { id: 'minimal', name: 'Minimal Subtitle', detail: 'Just the words. Just the moment.', glyph: '―' },
];
const defaults = { preset: 'karaoke', offset: 0, mode: 'overlay', locked: true };
function loadSettings() {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem('voxel-settings') || '{}') }; }
  catch { return defaults; }
}
const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export default function App() {
  const native = Boolean(window.voxel);
  const [settings, setSettings] = useState(native ? defaults : { ...loadSettings(), locked: false });
  const [token, setToken] = useState(native ? null : '');
  const [bridgeStatus, setBridgeStatus] = useState(null);
  const [panel, setPanel] = useState(false);
  const [demo, setDemo] = useState(!native && new URLSearchParams(location.search).get('demo') === '1');
  const [demoPlaying, setDemoPlaying] = useState(true);
  const [lyrics, setLyrics] = useState({ lines: [], state: 'idle' });
  const [retry, setRetry] = useState(0);
  const controls = useRef(null);
  const { track, position, connection, visible } = usePlayback(token, demo, demoPlaying);
  const preset = presets.find(item => item.id === settings.preset) || presets[0];

  useEffect(() => {
    if (!native) return;
    let alive = true;
    window.voxel.getConfig().then(config => {
      if (alive && config) { setSettings(config.settings); setToken(config.token); setBridgeStatus(config.bridgeStatus); }
    });
    const offSettings = window.voxel.onSettings(setSettings);
    const offBridge = window.voxel.onBridge(setBridgeStatus);
    return () => { alive = false; offSettings(); offBridge(); };
  }, [native]);

  useEffect(() => {
    if (!native || !controls.current) return;
    const report = () => {
      const rect = controls.current.getBoundingClientRect();
      window.voxel.setHitRegion({ x: rect.x, y: rect.y, width: rect.width, height: rect.height });
    };
    const observer = new ResizeObserver(report);
    observer.observe(controls.current);
    window.addEventListener('resize', report);
    report();
    return () => { observer.disconnect(); window.removeEventListener('resize', report); };
  }, [native]);

  useEffect(() => {
    if (settings.locked) setPanel(false);
  }, [settings.locked]);

  useEffect(() => {
    if (demo) { setLyrics({ lines: demoLines, state: 'ready' }); return; }
    if (!track.title) { setLyrics({ lines: [], state: 'idle' }); return; }
    const controller = new AbortController();
    setLyrics({ lines: [], state: 'loading' });
    // Metadata can arrive before SMTC supplies duration; debounce to avoid two lookups.
    const timer = setTimeout(() => {
      fetchLyrics(track, controller.signal).then(result => {
        if (!controller.signal.aborted) setLyrics({ ...result, state: result.lines.length ? 'ready' : result.instrumental ? 'instrumental' : result.plain ? 'unsynced' : 'missing' });
      }).catch(error => { if (!controller.signal.aborted) setLyrics({ lines: [], state: 'error', error: error.message }); });
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [track.title, track.artist, track.album, Math.round(track.duration), demo, retry]);

  async function change(patch) {
    if (native) setSettings(await window.voxel.setSettings(patch));
    else setSettings(previous => {
      const next = { ...previous, ...patch };
      localStorage.setItem('voxel-settings', JSON.stringify(next));
      return next;
    });
  }
  const unlocked = !settings.locked;
  const ready = connection === 'connected' || demo;
  const messages = {
    idle: ready ? 'Play something you love.' : 'Waiting for the music.',
    loading: 'Finding your words…',
    instrumental: 'No words needed.',
    unsynced: 'Only untimed lyrics are available for this track.',
    missing: 'No synced lyrics found for this track.',
    error: 'Lyrics are taking a little longer.',
  };

  return <MotionConfig reducedMotion="user"><main className={`app ${native ? 'native' : 'browser'} ${unlocked ? 'unlocked' : 'locked'} mode-${settings.mode}`}>
    {!native && <div className="ambient" aria-hidden="true"><div /><div /><div /></div>}
    <header className={`masthead ${unlocked ? 'shown' : ''}`}>
      <div className="brand"><span className="brand-mark">v<span>v</span></span><span>VOXEL VERSE</span><span className="edition">DESKTOP LYRICS</span></div>
      <div className="connection"><span className={`status-dot ${ready ? 'online' : ''}`} />{demo ? 'DESIGN PREVIEW · ORIGINAL DEMO' : ready ? 'CONNECTED TO SPOTIFY' : 'WAITING FOR BRIDGE'}</div>
    </header>
    <section className="canvas" aria-label="Lyrics overlay">
      <AnimatePresence>
        {visible && lyrics.state === 'ready' && <motion.div key={`${track.title}-${preset.id}`} className="lyrics-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }}>
          <Lyrics lines={lyrics.lines} position={position + settings.offset} preset={preset.id} />
        </motion.div>}
      </AnimatePresence>
      {unlocked && (!visible || lyrics.state !== 'ready') && <div className="empty-state">
        <span className="empty-icon"><Headphones size={28} strokeWidth={1.3} /></span>
        <h1>{track.title && !visible ? 'The words will be here.' : messages[lyrics.state]}</h1>
        <p>{track.title && !visible ? 'Your overlay fades back in when playback resumes.' : demo ? 'A space for your music.' : connection !== 'connected' ? bridgeStatus?.message || 'Open Spotify on Windows and start a track.' : track.title || 'Spotify → your desktop → a little more feeling.'}</p>
        {lyrics.state === 'error' && <button className="text-button" onClick={() => setRetry(value => value + 1)}><RotateCcw size={14} /> Retry lyrics</button>}
        {!native && !demo && <button className="demo-button" onClick={() => setDemo(true)}>Explore the demo <ArrowUpRight size={15} /></button>}
        {native && bridgeStatus?.state === 'error' && <button className="text-button" onClick={() => window.voxel.retryBridge()}><RotateCcw size={14} /> Retry bridge</button>}
      </div>}
    </section>
    <footer className={`track-info ${unlocked && track.title ? 'shown' : ''}`}>
      <div className="track-art"><Radio size={21} strokeWidth={1.4} /><div className="art-orbit" /></div>
      <div><div className="eyebrow">{demo ? 'ORIGINAL DEMO' : 'NOW PLAYING'}</div><h2>{track.title}</h2><p>{track.artist}</p></div>
      <span className="track-time">{clock(position)} <span>/ {clock(track.duration)}</span></span>
    </footer>
    <div ref={controls} className={`control-region ${unlocked ? 'is-unlocked' : ''}`}>
      {panel && unlocked && <section className="settings-panel" aria-label="Overlay settings">
        <div className="panel-heading"><div><span className="eyebrow">MAKE IT YOURS</span><h2>A mood for every track.</h2></div><button className="icon-button" title="Close settings" onClick={() => setPanel(false)}><X size={16} /></button></div>
        <div className="preset-grid">{presets.map(item => <button key={item.id} aria-label={item.name} aria-pressed={settings.preset === item.id} className={`preset-card ${settings.preset === item.id ? 'selected' : ''} card-${item.id}`} onClick={() => change({ preset: item.id })}>
          <span className="preset-glyph">{item.glyph}</span><span className="preset-name">{item.name}</span>{settings.preset === item.id && <Check size={12} className="preset-check" />}
        </button>)}</div>
        <p className="preset-description">{preset.detail}</p>
        <div className="setting-row"><label htmlFor="offset">Lyric timing <span>Positive advances lyrics</span></label><output htmlFor="offset">{settings.offset > 0 ? '+' : ''}{settings.offset.toFixed(1)}s</output></div>
        <input id="offset" aria-label="Lyric timing offset" type="range" min="-2" max="2" step="0.1" value={settings.offset} onChange={event => change({ offset: Number(event.target.value) })} />
        <div className="range-labels"><span>−2.0s</span><button onClick={() => change({ offset: 0 })}>Reset</button><span>+2.0s</span></div>
        <div className="mode-switch" aria-label="Window mode">{['overlay', 'desktop'].map(mode => <button key={mode} aria-pressed={settings.mode === mode} onClick={() => change({ mode })}>{mode === 'overlay' ? <Layers size={14} /> : <Monitor size={14} />}{mode === 'overlay' ? 'Overlay' : 'Desktop'}</button>)}</div>
        <p className="panel-note">{settings.mode === 'desktop' ? 'Centered near the bottom, behind your other windows.' : 'Floats above your apps. Unlock to drag anywhere.'}</p>
        <div className="panel-bottom"><span><span className="status-dot online" /> Powered by LRCLIB</span><span>v1.0</span></div>
      </section>}
      <div className="control-pill">
        <button className={`lock-button ${settings.locked ? '' : 'active'}`} title={settings.locked ? 'Unlock overlay (Ctrl+Shift+L)' : 'Lock overlay (Ctrl+Shift+L)'} aria-label={settings.locked ? 'Unlock overlay' : 'Lock overlay'} onClick={() => change({ locked: !settings.locked })}>{settings.locked ? <LockKeyhole size={15} /> : <Unlock size={15} />}</button>
        <span className="pill-divider" />
        <button className="preset-button" disabled={settings.locked} onClick={() => setPanel(value => !value)} aria-expanded={panel}><Sparkles size={14} /><span>{preset.name}</span><ChevronDown size={13} className={panel ? 'rotate-180' : ''} /></button>
        {unlocked && <><span className="pill-divider" /><span className="drag-handle" title="Drag overlay"><Move size={15} /></span></>}
        {!native && <><span className="pill-divider" /><button className="icon-button" title={demo ? 'Stop demo' : 'Start demo'} onClick={() => setDemo(value => !value)}><Radio size={15} /></button>{demo && <button className="icon-button" title={demoPlaying ? 'Pause demo' : 'Play demo'} onClick={() => setDemoPlaying(value => !value)}>{demoPlaying ? <Pause size={14} /> : <Play size={14} />}</button>}</>}
        {native && <><span className="pill-divider" /><button className="quit-button" aria-label="Quit Voxel Verse" onClick={() => window.voxel.quit()} title="Quit Voxel Verse"><Power size={14} /><span>Quit</span></button></>}
      </div>
      <span className="shortcut-hint">{settings.locked ? 'CTRL + SHIFT + L TO UNLOCK' : native ? 'DRAG TO MOVE · LOCK TO CLICK THROUGH' : 'BROWSER PREVIEW · WINDOWS APP FOR OVERLAY'}</span>
    </div>
  </main></MotionConfig>;
}
