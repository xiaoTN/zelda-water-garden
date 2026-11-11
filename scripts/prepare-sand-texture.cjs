const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'assets-source/sand/sand-grain-imagegen.png');
const jpg = execFileSync('ffmpeg', [
  '-hide_banner', '-loglevel', 'error', '-i', source,
  '-vf', 'scale=512:512:flags=lanczos', '-frames:v', '1', '-q:v', '6',
  '-f', 'image2pipe', '-vcodec', 'mjpeg', 'pipe:1'
]);
if (jpg.length > 100 * 1024) throw new Error('Sand texture exceeds the small embedded-image budget');
// A data image can be uploaded to WebGL when the container uses opaque file origins.
fs.writeFileSync(path.join(root, 'src/sand-texture.js'),
  'window.SandTexture = "data:image/jpeg;base64,' + jpg.toString('base64') + '";\n');
console.log('Sand texture: 512 × 512, ' + jpg.length + ' JPEG bytes');
