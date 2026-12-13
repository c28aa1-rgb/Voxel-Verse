const reducedWords = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'i', 'in', 'is', 'it', 'of', 'on', 'or', 'the', 'to', 'we', 'you', 'your']);
const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

export function vocalWeight(text) {
  const letters = text.toLowerCase().replace(/[^\p{L}]/gu, '');
  if (!letters) return 0.5;
  if (reducedWords.has(letters)) return 0.6;
  // A syllable approximation avoids spelling length giving one-syllable words
  // such as "stressed" several times as much time as "out".
  if (/[^a-z]/.test(letters)) return Math.max(1, [...letters].length * 0.6);
  let syllables = (letters.match(/[aeiouy]+/g) || []).length;
  if (letters.length > 3 && /[^aeiouy]e$/.test(letters) && !/[^aeiouy]le$/.test(letters)) syllables--;
  if (letters.length > 4 && /[^td]ed$/.test(letters)) syllables--;
  return Math.max(1, syllables) + (/[,:;]$/.test(text) ? 0.15 : 0);
}

export function distributeWords(tokens, start, end) {
  const weights = tokens.map(vocalWeight);
  const total = weights.reduce((sum, value) => sum + value, 0);
  let cursor = start;
  return tokens.map((text, index) => {
    const time = cursor;
    cursor = index === tokens.length - 1 ? end : cursor + Math.max(0, end - start) * weights[index] / total;
    return { text, time, endTime: cursor };
  });
}

export function estimateWordTimings(lines) {
  const candidates = lines.map(line => {
    const units = line.tokens.reduce((sum, text) => sum + vocalWeight(text), 0);
    const duration = line.endTime - line.time;
    return { units, duration, rate: units / duration };
  });
  return lines.map((line, index) => {
    if (line.anchors?.length && line.anchors.every((anchor, i, anchors) =>
      Number.isFinite(anchor.time) && anchor.time >= line.time && anchor.time <= line.endTime && (!i || anchor.time >= anchors[i - 1].time))) {
      const words = line.anchors.flatMap((anchor, i) => distributeWords(anchor.tokens, anchor.time, line.anchors[i + 1]?.time ?? line.endTime));
      return { time: line.time, text: line.text, endTime: line.endTime, words, timing: 'word' };
    }
    const { units, duration } = candidates[index];
    const rates = candidates.slice(Math.max(0, index - 4), index + 5).filter((candidate, i) => {
      const actualIndex = Math.max(0, index - 4) + i;
      return actualIndex !== index && candidate.units > 0 && candidate.duration >= 0.35 && candidate.duration <= 12 && candidate.rate >= 0.6 && candidate.rate <= 12;
    }).map(candidate => candidate.rate);
    let vocalDuration = duration;
    if (rates.length >= 3) {
      const rate = median(rates);
      const consistent = rates.filter(value => value >= rate / 1.8 && value <= rate * 1.8);
      const expected = units / rate;
      // Only trim a clear slow outlier. A blank timestamp is an explicit rest
      // boundary. Real line and enhanced-word anchors are never moved.
      if (line.tokens.length >= 4 && !line.endsAtRest && consistent.length >= Math.ceil(rates.length * 0.6) && duration > expected * 1.8) {
        vocalDuration = Math.min(duration, Math.max(0.3, expected * 1.35));
      }
    }
    if (index === lines.length - 1 && line.tokens.length && !rates.length) {
      vocalDuration = Math.min(duration, Math.max(1, units / 2.5));
    }
    return {
      time: line.time, text: line.text, endTime: line.endTime,
      words: distributeWords(line.tokens, line.time, line.time + Math.max(0, vocalDuration)), timing: 'estimated',
    };
  });
}

export function wordAnimationDuration(word) {
  return Math.max(0, Math.min(0.18, (word.endTime - word.time) * 0.45));
}
