import { parseLrc } from './lrclib';
// Original demo text, independent of any lyric provider or recording.
export const demoTrack = { title: 'Somewhere in the light', artist: 'Voxel Verse · original demo', album: 'After Hours', duration: 48, available: true };
export const demoLines = parseLrc(`[00:00.00]
[00:03.00]The city settles into blue
[00:08.00]A little light comes breaking through
[00:13.00]We let the world drift out of view
[00:18.00]And every word comes back to you
[00:23.00]Somewhere in the light
[00:28.00]We come alive tonight
[00:33.00]Let the quiet turn to sound
[00:38.00]Feel your feet leave the ground
[00:43.00]Somewhere in the light`, 48);
