import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { activeLineIndex } from '../utils/lrclib';
import { kineticFrame } from '../utils/kinetic';
import { wordAnimationDuration } from '../utils/wordTiming';

function progressAt(word, position) {
  return Math.max(0, Math.min(1, (position - word.time) / Math.max(0.001, word.endTime - word.time)));
}

function ProgressiveWords({ line, position, reduced }) {
  return line.words.map((word, index) => {
    const progress = progressAt(word, position);
    const upcoming = position < word.time;
    const current = !upcoming && position < word.endTime;
    return <motion.span className={`inline-word ${current ? 'current' : ''}`} key={index}
      animate={{ opacity: upcoming ? 0.22 : current ? 1 : 0.72, y: upcoming ? 5 : current ? -2 : 0, filter: upcoming ? 'blur(2px)' : 'blur(0px)' }}
      transition={{ duration: reduced ? 0 : 0.18 }}>
      <span className="word" style={{ '--fill': `${progress * 100}%` }}>{word.text}</span>{' '}
    </motion.span>;
  });
}

function WordSpotlight({ lines, active, position, preset, reduced }) {
  const line = lines[active];
  const wordIndex = line?.words.length ? activeLineIndex(line.words, position) : -1;
  const word = line?.words[wordIndex];
  const previous = line?.words[wordIndex - 1] || (wordIndex === 0 ? lines[active - 1]?.words.at(-1) : null);
  const next = line?.words[wordIndex + 1] || lines[active + 1]?.words[0];
  const progress = word ? progressAt(word, position) : 0;
  const neon = preset === 'neon';
  const transition = reduced ? { duration: 0 } : { type: 'spring', stiffness: neon ? 260 : 340, damping: neon ? 19 : 27, mass: 0.65 };
  return <div className={`word-stage preset-${preset}`} aria-label="Synced lyrics" aria-live="off">
    <div className="word-context previous-word" aria-hidden="true"><AnimatePresence mode="wait">
      {previous && <motion.span key={`${active}-${wordIndex}-previous`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : 0.12 }}>{previous.text}</motion.span>}
    </AnimatePresence></div>
    <div className="word-spotlight">
      <AnimatePresence mode="popLayout" initial={false}>
        {word ? <motion.div key={`${active}-${wordIndex}`} className="spotlight-word"
          data-word-index={wordIndex}
          initial={{ opacity: 0, y: reduced ? 0 : 34, scale: reduced ? 1 : 0.86, rotate: reduced ? 0 : neon ? -3 : -1, filter: reduced ? 'blur(0px)' : 'blur(8px)' }}
          animate={{ opacity: 1, y: 0, scale: 1, rotate: 0, filter: 'blur(0px)' }}
          exit={{ opacity: 0, y: reduced ? 0 : -28, scale: reduced ? 1 : 1.08, filter: reduced ? 'blur(0px)' : 'blur(6px)' }}
          transition={transition}
          style={{ fontSize: `clamp(40px, ${Math.min(12, 115 / Math.max(1, [...word.text].length))}vw, 118px)` }}>
          <span className="word" style={{ '--fill': `${progress * 100}%` }}>{word.text}</span>
        </motion.div> : <motion.span key="rest" className="spotlight-rest" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>•••</motion.span>}
      </AnimatePresence>
    </div>
    <div className="word-context next-word" aria-hidden="true"><AnimatePresence mode="wait">
      {next && <motion.span key={`${active}-${wordIndex}-next`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : 0.12 }}>{next.text}</motion.span>}
    </AnimatePresence></div>
    {line?.words.length > 0 && <div className="word-beats" aria-hidden="true">{line.words.map((entry, index) => <span key={index} className={index === wordIndex ? 'current' : index < wordIndex ? 'complete' : ''} />)}</div>}
  </div>;
}

function KineticPoster({ lines, active, position, reduced }) {
  const frame = kineticFrame(lines[active], position, active);
  const transitionFor = word => ({ duration: reduced ? 0 : wordAnimationDuration(word), ease: [0.16, 1, 0.3, 1] });
  return <div className="kinetic-stage preset-karaoke" aria-label="Synced lyrics" aria-live="off">
    <svg className="kinetic-poster" viewBox="-380 -230 760 460" role="img" aria-label={frame.words.map(word => word.text).join(' ') || 'Instrumental pause'}>
      <AnimatePresence mode="sync">
        <motion.g key={frame.key} className="kinetic-phrase"
          initial={{ opacity: 1 }} animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: reduced ? 1 : 1.22, y: reduced ? 0 : -70, rotate: reduced ? 0 : -5, filter: reduced ? 'blur(0px)' : 'blur(9px)' }}
          transition={{ duration: reduced ? 0 : Math.min(0.12, frame.words.at(-1) ? wordAnimationDuration(frame.words.at(-1)) : 0.12) }}>
          {frame.words.map(word => <motion.g key={word.index} className={`kinetic-token ${word.current ? 'is-current' : ''}`} data-word-index={word.index}
            initial={{ x: word.x, y: word.y + (reduced ? 0 : 40), scale: reduced ? 1 : 0.7, rotate: reduced ? 0 : word.rotate - 13, opacity: 0 }}
            animate={{ x: word.x, y: word.y, scale: 1, rotate: reduced ? 0 : word.rotate, opacity: 1 }} transition={transitionFor(word)}>
            {word.highlight && <motion.rect className="kinetic-block" x={-word.width / 2 - 15} y={-word.size * 0.44} width={word.width + 30} height={word.size * 0.91} rx="5" fill="#ffad57"
              initial={{ scaleX: reduced ? 1 : 0 }} animate={{ scaleX: 1 }} transition={transitionFor(word)} />}
            <motion.text className="kinetic-word word" textAnchor="middle" dominantBaseline="central"
              initial={{ fontSize: word.size }} animate={{ fontSize: word.size, fill: word.color }} transition={transitionFor(word)}>{word.text}</motion.text>
          </motion.g>)}
          {!frame.words.length && <text textAnchor="middle" className="kinetic-rest" dominantBaseline="central">•••</text>}
        </motion.g>
      </AnimatePresence>
    </svg>
  </div>;
}

export default function Lyrics({ lines, position, preset }) {
  const active = activeLineIndex(lines, position);
  const reduced = useReducedMotion();
  if (preset === 'karaoke') {
    return <KineticPoster lines={lines} active={active} position={position} reduced={reduced} />;
  }
  if (preset === 'neon') {
    return <WordSpotlight lines={lines} active={active} position={position} preset={preset} reduced={reduced} />;
  }
  if (preset === 'minimal') {
    const line = lines[active];
    return <div className="subtitle-stage" aria-label="Synced lyrics" aria-live="off"><AnimatePresence mode="wait">
      {line?.text && <motion.p key={active} initial={{ opacity: 0, y: reduced ? 0 : 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}><ProgressiveWords line={line} position={position} reduced={reduced} /></motion.p>}
    </AnimatePresence></div>;
  }
  return <div className="lyric-stage preset-apple" aria-label="Synced lyrics" aria-live="off">
    <AnimatePresence initial={false}>
      {lines.map((line, index) => ({ line, index })).filter(({ index }) => Math.abs(index - active) <= 2).map(({ line, index }) => {
        const distance = index - active;
        const focused = distance === 0;
        return <motion.div key={`${index}-${line.time}`} className={`lyric-line ${focused ? 'is-active' : ''}`}
          initial={{ opacity: 0, y: distance * 96 + (reduced ? 0 : 20) }}
          animate={{ y: distance * 96, opacity: focused ? 1 : Math.abs(distance) === 1 ? 0.25 : 0.08, scale: focused ? 1 : 0.91, filter: !focused ? `blur(${Math.abs(distance) * 2}px)` : 'blur(0px)' }}
          exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] }}>
          <p>{!line.text ? <span className="lyric-rest">•••</span> : focused ? <ProgressiveWords line={line} position={position} reduced={reduced} /> : line.text}</p>
        </motion.div>;
      })}
    </AnimatePresence>
  </div>;
}
