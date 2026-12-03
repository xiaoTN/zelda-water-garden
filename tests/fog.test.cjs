const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Field, columns, rows, spacing, minX, minZ, maxX, maxZ } = require('../src/fog-field.js');
const { Camera, intersect } = require('../src/nature-3d.js');
const { Settings } = require('../src/garden-tuning.js');
const SceneTransition = require('../src/scene-transition.js');

function clearCentroidX(field) {
  let sum = 0, weighted = 0, leadX = -Infinity;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const val = field.clearField[r * columns + c];
      if (val > .05) {
        const x = minX + c * spacing;
        sum += val;
        weighted += val * x;
        if (x > leadX) leadX = x;
      }
    }
  }
  return { sum, cx: sum > 0 ? weighted / sum : 0, leadX };
}

test('swiping parts the fog locally, never opens ahead of the fingertip, keeps distant fog calm, and follows forward after release', () => {
  const field = new Field();
  field.stroke([-1.8, 2.0, 0], [0, 2.0, 0], 1 / 30);
  const atRelease = clearCentroidX(field);
  assert(field.clearAt(-.8, 0) > .55, 'direct swipe opens a crisp local path through the mist');
  assert(field.clearAt(.32, 0) < .05, 'fog ahead of the active fingertip does not clear prematurely');
  assert(field.clearAt(.75, 0) < .01, 'ahead of the swipe stays covered before follow-through');

  // Even after a couple simulation frames during dragging, cleared fog must not shoot far ahead of the fingertip.
  field.update(1 / 60, false);
  assert(field.clearAt(.45, 0) < .08, 'active swipe momentum does not outrun the fingertip');

  field.release(0, 0, 9.5, 0);
  assert.equal(field.inspect().wakes, 1, 'fast release spawns a follow-through wake');
  for (let i = 0; i < 18; i++) field.update(1 / 60, false);
  const afterFollow = clearCentroidX(field);
  assert(afterFollow.cx > atRelease.cx + .45, 'cleared mist centroid drifts forward after release');
  assert(afterFollow.leadX > atRelease.leadX + .55, 'leading fog wake glides ahead of where the finger lifted');
  assert(field.clearAt(.75, 0) > .14, 'follow-through parts fog ahead of the swipe endpoint');

  // Distant fog across the viewport must remain calm rather than moving as one whole sheet.
  const farVel = field.velocityAt(-5.5, 4.2);
  assert(Math.hypot(farVel[0], farVel[1]) < .02, 'distant fog remains undisturbed by a local swipe');
  assert.equal(field.clearAt(-5.5, 4.2), 0);
});

test('parted fog closes back from its edges inward and settles cleanly', () => {
  const field = new Field();
  field.stroke([-1.2, 2.0, 0], [.4, 2.0, 0], 1 / 30);
  field.release(.4, 0, 7.0, 0);
  const peak = field.clearAt(-.4, 0);
  assert(peak > .5);

  for (let i = 0; i < 120; i++) field.update(1 / 60, false); // 2.0s
  assert(field.clearAt(-.4, 0) < peak * .55, 'trailing wake closes visibly');

  for (let i = 0; i < 360; i++) field.update(1 / 60, false); // total 8.0s
  assert(field.maxClear < .02, 'fog closes almost completely');

  for (let i = 0; i < 240; i++) field.update(1 / 60, false);
  assert.equal(field.active, false, 'settled fog sleeps to save CPU');
  assert.equal(field.maxClear, 0);
  assert.equal(field.energy, 0);
  assert(field.clearField.every(v => Number.isFinite(v) && v >= 0 && v <= 1));
  assert(field.vx.every(v => Number.isFinite(v)));
  assert(field.vy.every(v => Number.isFinite(v)));
});

test('tuning values adjust follow-through inertia and closing speed live', () => {
  const lowFollow = new Field({ fogFollow: .25 }), highFollow = new Field({ fogFollow: 2.2 });
  lowFollow.stroke([-1.2, 2.0, 0], [0, 2.0, 0], 1 / 30);
  highFollow.stroke([-1.2, 2.0, 0], [0, 2.0, 0], 1 / 30);
  lowFollow.release(0, 0, 9, 0);
  highFollow.release(0, 0, 9, 0);
  for (let i = 0; i < 20; i++) {
    lowFollow.update(1 / 60, false);
    highFollow.update(1 / 60, false);
  }
  assert(clearCentroidX(highFollow).leadX > clearCentroidX(lowFollow).leadX + .45);

  const slowClose = new Field({ fogRecovery: .15 }), fastClose = new Field({ fogRecovery: 1.8 });
  slowClose.tap(0, 0, 1);
  fastClose.tap(0, 0, 1);
  for (let i = 0; i < 30; i++) {
    slowClose.update(1 / 60, false);
    fastClose.update(1 / 60, false);
  }
  assert(fastClose.clearAt(0, 0) < slowClose.clearAt(0, 0) * .5);

  const settings = new Settings();
  assert.equal(settings.values.fogBrush, .18);
  assert.equal(settings.values.fogClearDepth, .85);
  assert.equal(settings.values.fogFollow, 2.2);
  assert.equal(settings.values.fogFollowRadius, 1);
  assert.equal(settings.values.fogSwirl, 0);
  assert.equal(settings.values.fogWarp, 3);
  assert.equal(settings.values.fogRecovery, .15);
  assert.equal(settings.values.fogPinch, .45);
  assert.equal(settings.values.fogSpread, 1.2);
  assert.equal(settings.values.fogScale, 1);
  assert.equal(settings.values.fogDensity, 1);
});

test('reduced motion preserves parting and fast closing while suppressing swirl, and reset clears immediately', () => {
  const field = new Field();
  field.tap(0, 0, 1);
  assert(field.clearAt(0, 0) > .5);
  for (let i = 0; i < 120; i++) field.update(1 / 60, true);
  assert(field.clearAt(0, 0) < .35);
  field.clear();
  assert.equal(field.active, false);
  assert.equal(field.clearAt(0, 0), 0);
  const packed = field.packTexture(new Uint8Array(columns * rows * 4));
  assert.equal(packed[0], 0);
  assert.equal(packed[2], 128);
  assert.equal(packed[3], 128);
});

test('3D perspective rays pick the deformed fog surface cleanly across all viewports and SceneTransition supports fog', () => {
  const field = new Field();
  field.tap(0, 0, 1);
  for (const aspect of [390 / 844, 1440 / 900, 844 / 390]) {
    let fov = 43;
    if (aspect > 2.1) fov = 360 / Math.PI * Math.atan(Math.tan(43 * Math.PI / 360) * 2.1 / aspect);
    const camera = new Camera(aspect, [0, 8.9, 7.1], [0, 1.05, 0], fov);
    for (const [u, v] of [[.01, .01], [.99, .01], [.5, .5], [.01, .99], [.99, .99]]) {
      const hit = intersect(camera, u, v, (x, z) => (x < minX || x > maxX || z < minZ || z > maxZ) ? -Infinity : field.surfaceHeight(x, z));
      assert(hit, `expected ray hit at (${u}, ${v}) for aspect ${aspect}`);
      const projected = camera.project(hit);
      assert(Math.abs(projected.u - u) < .0002 && Math.abs(projected.v - v) < .0002);
    }
  }
  const t = new SceneTransition('water', false);
  assert(t.request('fog'));
  t.update(.28);
  assert.equal(t.current, 'fog');
});
