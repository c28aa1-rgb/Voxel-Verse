import { estimateWordTimings } from './wordTiming.js';

const cache = new Map();
const normalize = (text) => String(text || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function stampSeconds(stamp) {
  return Number(stamp[1]) * 60 + Number(stamp[2]) + Number(`0.${stamp[3] || '0'}`);
}

export function parseLrc(lrc, duration = 0) {
  const offset = Number(lrc.match(/\[offset:([+-]?\d+)\]/i)?.[1] || 0) / 1000;
  const entries = [];
  for (const row of lrc.split(/\r?\n/)) {
    const stamps = [...row.matchAll(/\[(\d+):(\d{2})(?:[.:](\d{1,3}))?\]/g)].filter(stamp => Number(stamp[2]) < 60);
    const content = row.replace(/\[[^\]]*\]/g, '').trim();
    const markers = [...content.matchAll(/<(\d+):(\d{2})(?:[.:](\d{1,3}))?>/g)].filter(stamp => Number(stamp[2]) < 60);
    const text = content.replace(/<\d+:\d+(?:[.:]\d+)?>/g, ' ').replace(/\s+/g, ' ').trim();
    for (const stamp of stamps) {
      const rawTime = stampSeconds(stamp);
      const time = Math.max(0, rawTime + offset);
      const repeatOffset = rawTime - stampSeconds(stamps[0]);
      let anchors;
      if (markers.length) {
        anchors = [];
        const prefix = content.slice(0, markers[0].index).trim().match(/\S+/gu) || [];
        if (prefix.length) anchors.push({ time, tokens: prefix });
        markers.forEach((marker, index) => {
          const chunk = content.slice(marker.index + marker[0].length, markers[index + 1]?.index).trim();
          anchors.push({ time: Math.max(0, stampSeconds(marker) + offset + repeatOffset), tokens: chunk.match(/\S+/gu) || [] });
        });
      }
      entries.push({ time, text, anchors });
    }
  }
  entries.sort((a, b) => a.time - b.time);
  const grouped = [];
  for (const line of entries) {
    const previous = grouped.at(-1);
    if (previous?.time === line.time) {
      previous.text = [previous.text, line.text].filter(Boolean).join(' / ');
      previous.anchors = undefined;
    } else grouped.push({ ...line });
  }
  return estimateWordTimings(grouped.map((line, index) => ({
    ...line,
    tokens: line.text.match(/\S+/gu) || [],
    endTime: grouped[index + 1]?.time ?? Math.max(line.time + 1, duration || line.time + 6),
    endsAtRest: grouped[index + 1]?.text === '',
  })));
}

export function activeLineIndex(lines, position) {
  let low = 0, high = lines.length - 1, result = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (lines[middle].time <= position) { result = middle; low = middle + 1; }
    else high = middle - 1;
  }
  return result;
}

async function request(query, search, signal) {
  signal?.throwIfAborted();
  let result;
  if (window.voxel) result = await window.voxel.fetchLyrics(query, search);
  else {
    const url = new URL(`https://lrclib.net/api/${search ? 'search' : 'get'}`);
    Object.entries(query).forEach(([key, value]) => url.searchParams.set(key, value));
    const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000) });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`LRCLIB returned ${response.status}`);
    result = await response.json();
  }
  signal?.throwIfAborted();
  return result;
}

export async function fetchLyrics(track, signal) {
  const query = { track_name: track.title, artist_name: track.artist, album_name: track.album, duration: Math.round(track.duration) };
  const key = JSON.stringify(query);
  if (cache.has(key)) return cache.get(key);
  let record = await request(query, false, signal);
  if (!record?.syncedLyrics && !record?.instrumental) {
    const records = await request({ track_name: track.title, artist_name: track.artist }, true, signal);
    const candidates = (Array.isArray(records) ? records : []).filter(item =>
      normalize(item.trackName) === normalize(track.title) &&
      normalize(item.artistName).includes(normalize(track.artist)) &&
      (!track.duration || Math.abs(item.duration - track.duration) < 12));
    candidates.sort((a, b) => {
      const score = item => (item.syncedLyrics ? 100 : 0) + (normalize(item.albumName) === normalize(track.album) ? 20 : 0) - Math.abs((item.duration || 0) - track.duration);
      return score(b) - score(a);
    });
    record = candidates[0] || record;
  }
  const result = {
    lines: record?.syncedLyrics ? parseLrc(record.syncedLyrics, track.duration) : [],
    plain: record?.plainLyrics || '',
    instrumental: Boolean(record?.instrumental),
  };
  if (cache.size >= 50) cache.delete(cache.keys().next().value);
  cache.set(key, result);
  return result;
}
