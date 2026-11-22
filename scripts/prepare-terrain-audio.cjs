const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '../assets-source/audio');
const output = path.join(root, 'runtime');
fs.mkdirSync(output, { recursive: true });

const clips = [
  { name: 'snow-brush', source: 'snow-brush.flac', start: .47, duration: 4.68, high: 320, low: 5900, boost: 15 },
  { name: 'snowball-roll', source: 'snow-roll.flac', start: .19, duration: 8.68, high: 75, low: 3100, boost: 13 },
  { name: 'snow-step', source: 'snow-steps.flac', start: 3.34, duration: .58, high: 75, low: 7300, boost: 11 },
  { name: 'sand-brush', source: 'sand-brush.flac', start: 3.13, duration: 1.74, high: 300, low: 6800, boost: 19 },
  { name: 'sand-tap', source: 'sand-tap.flac', start: .70, duration: .19, high: 135, low: 6800, boost: 13 },
  { name: 'sand-flow', source: 'sand-flow.wav', start: .57, duration: 2.98, high: 180, low: 5300, boost: 14 }
];

for (const clip of clips) {
  const filters = [
    'aformat=channel_layouts=mono', `highpass=f=${clip.high}`, `lowpass=f=${clip.low}`,
    `volume=${clip.boost}dB`, 'alimiter=limit=0.68:level=false:latency=true'
  ];
  const result = spawnSync('ffmpeg', [
    '-nostdin', '-v', 'error', '-y', '-ss', String(clip.start),
    '-i', path.join(root, 'terrain-original', clip.source), '-t', String(clip.duration),
    '-af', filters.join(','), '-map_metadata', '-1',
    '-ac', '1', '-ar', '22050', '-c:a', 'libmp3lame', '-b:a', '48k',
    path.join(output, clip.name + '.mp3')
  ], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}
