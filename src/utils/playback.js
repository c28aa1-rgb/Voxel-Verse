export const STOPPED = { title: '', artist: '', album: '', duration: 0, position: 0, status: 'Stopped', available: false };
export function validPlayback(value) {
  return value && ['Playing', 'Paused', 'Stopped'].includes(value.status) &&
    ['title', 'artist', 'album'].every(key => typeof value[key] === 'string') &&
    ['position', 'duration'].every(key => Number.isFinite(value[key]) && value[key] >= 0);
}
export function estimatedPosition(sample, now) {
  const elapsed = sample.status === 'Playing' ? Math.max(0, Math.min(1.5, (now - sample.receivedAt) / 1000)) : 0;
  const position = sample.position + elapsed;
  return sample.duration > 0 ? Math.min(sample.duration, position) : position;
}
