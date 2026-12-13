import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLrc, activeLineIndex } from '../src/utils/lrclib.js';
import { vocalWeight, wordAnimationDuration } from '../src/utils/wordTiming.js';
import { PlaybackClock, STOPPED } from '../src/utils/playback.js';

const sample = position => ({ ...STOPPED, title: 'Test', artist: 'Artist', album: 'Album', duration: 200, position, status: 'Playing', available: true });

test('one-syllable words are not slowed down by their spelling length', () => {
  assert.equal(vocalWeight('stressed'), vocalWeight('out'));
  assert.ok(vocalWeight('remember') > vocalWeight('out'));
  assert.ok(vocalWeight('the') < vocalWeight('out'));
});

test('a musical gap does not stretch all words across the entire interval', () => {
  const lines = parseLrc('[00:00]Keep every little promise\n[00:02]Keep every little promise\n[00:04]Keep every little promise\n[00:06]Keep every little promise\n[00:16]Keep every little promise\n[00:18]Keep every little promise\n[00:20]Keep every little promise', 22);
  const line = lines[3];
  assert.equal(line.time, 6);
  assert.equal(line.endTime, 16, 'next line anchor remains fixed');
  assert.ok(line.words.at(-1).time < 9, 'all words arrive at a normal local pace');
  assert.ok(line.words.at(-1).endTime < 10, 'instrumental tail is not treated as singing');
  assert.equal(activeLineIndex(lines, 15.99), 3, 'last phrase is held until the next real anchor');
  assert.equal(activeLineIndex(lines, 16), 4);
});

test('normal lines, explicit rest boundaries and short held phrases keep their intervals', () => {
  const lines = parseLrc('[00:00]Keep every little promise\n[00:02]Keep every little promise\n[00:04]Keep every little promise\n[00:06]Keep every little promise\n[00:16]\n[00:20]Hold on\n[00:26]Keep every little promise', 28);
  assert.equal(lines[1].words.at(-1).endTime, 4);
  assert.equal(lines[3].words.at(-1).endTime, 16, 'explicit rest timestamp is authoritative');
  assert.equal(lines[5].words.at(-1).endTime, 26, 'short sung holds are not classified as instrumental gaps');
});

test('enhanced LRC word boundaries and closing timestamps are preserved exactly', () => {
  const [line] = parseLrc('[00:10]<00:10.20>Keep<00:10.40>moving<00:10.90>now<00:11.50>\n[00:15]Next', 20);
  assert.equal(line.text, 'Keep moving now');
  assert.equal(line.timing, 'word');
  assert.deepEqual(line.words.map(word => word.time), [10.2, 10.4, 10.9]);
  assert.deepEqual(line.words.map(word => word.endTime), [10.4, 10.9, 11.5]);
  assert.equal(line.endTime, 15);
});

test('enhanced timestamps follow offsets and repeated line anchors', () => {
  const lines = parseLrc('[offset:100]\n[00:10][00:20]<00:10.20>Keep <00:10.50>moving<00:11.00>\n[00:25]End', 30);
  assert.deepEqual(lines.slice(0, 2).map(line => line.words.map(word => Math.round(word.time * 100))), [[1030, 1060], [2030, 2060]]);
});

test('malformed enhanced timing falls back to bounded estimated words', () => {
  const lines = parseLrc('[00:10]<00:12>First <00:11>second\n[00:15]End', 20);
  assert.equal(lines[0].timing, 'estimated');
  assert.ok(lines[0].words.every(word => word.time >= 10 && word.endTime <= 15));
});

test('fast word entrances finish inside the word timing budget', () => {
  for (const duration of [0, 0.03, 0.08, 0.15, 0.3, 1, 10]) {
    const animation = wordAnimationDuration({ time: 10, endTime: 10 + duration });
    assert.ok(animation <= Math.max(0, duration * 0.45) + 1e-9);
    assert.ok(animation <= 0.18);
  }
});

test('normal playback with jitter never rewinds across word boundaries', () => {
  const clock = new PlaybackClock();
  clock.update(sample(0), 0);
  let previous = 0;
  let worstError = 0;
  for (let frame = 1; frame <= 1200; frame++) {
    const now = frame * 1000 / 60;
    if (frame % 6 === 0) clock.update(sample(now / 1000 + (frame % 12 ? -0.04 : 0.04)), now);
    const position = clock.positionAt(now);
    assert.ok(position >= previous, 'a small correction cannot replay an earlier word');
    worstError = Math.max(worstError, Math.abs(position - now / 1000));
    previous = position;
  }
  assert.ok(worstError < 0.08, 'small jitter corrections stay close to actual playback');
});

test('seeks, pause, resume, track changes and reconnect take effect immediately', () => {
  const clock = new PlaybackClock();
  clock.update(sample(20), 0);
  clock.update(sample(5), 500);
  assert.equal(clock.positionAt(500), 5);
  clock.update(sample(90), 600);
  assert.equal(clock.positionAt(600), 90);
  clock.update({ ...sample(90.1), status: 'Paused' }, 700);
  assert.equal(clock.positionAt(1500), 90.1);
  clock.update(sample(90.1), 1600);
  assert.ok(Math.abs(clock.positionAt(1700) - 90.2) < 1e-9);
  clock.update({ ...sample(0), title: 'New track' }, 1800);
  assert.equal(clock.positionAt(1800), 0);
  clock.reset();
  assert.equal(clock.positionAt(1900), 0);
});

test('large musical gaps cannot move subsequent line starts over repeated sections', () => {
  const rows = [];
  const anchors = [];
  let time = 0;
  for (let index = 0; index < 30; index++) {
    anchors.push(time);
    rows.push(`[${String(Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}]Keep every little promise`);
    time += index % 7 === 5 ? 9 : 2;
  }
  const lines = parseLrc(rows.join('\n'), time);
  assert.deepEqual(lines.map(line => line.time), anchors);
  lines.forEach(line => {
    assert.ok(line.words.every((word, index) => word.time >= line.time && word.endTime <= line.endTime && (!index || word.time >= line.words[index - 1].endTime - 1e-9)));
  });
});


test('recovery after a packet gap snaps to fresh time instead of retaining the stale-clock cap', () => {
  const clock = new PlaybackClock();
  clock.update(sample(10), 0);
  assert.equal(clock.positionAt(1900), 11.5);
  clock.update(sample(11.9), 1900);
  assert.equal(clock.positionAt(1900), 11.9);
});
