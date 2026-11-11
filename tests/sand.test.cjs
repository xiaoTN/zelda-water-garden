const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Field, columns, rows, spacing, minX, minZ } = require('../src/sand-field.js');
const { Camera, intersect } = require('../src/nature-3d.js');

function summarize(field) {
  let total = 0, mobile = 0, momentZ = 0, front = -Infinity, head = Infinity;
  let west = Infinity, east = -Infinity;
  for (let i = 0; i < field.mobile.length; i++) {
    const depth = field.mobile[i], z = minZ + Math.floor(i / columns) * spacing;
    total += depth + field.bed[i];
    mobile += depth;
    momentZ += z * depth;
    if (depth > .002) {
      const x = minX + (i % columns) * spacing;
      front = Math.max(front, z);
      west = Math.min(west, x);
      east = Math.max(east, x);
    }
    if (field.bed[i] < -.004) head = Math.min(head, z);
  }
  return { total, mobile, z: momentZ / mobile, front, head, width: east - west };
}

test('a sideways swipe removes a narrow groove and pushes grains ahead in either direction', () => {
  for (const direction of [-1, 1]) {
    const field = new Field();
    field.stroke([-direction * .42, 0, -.2], [direction * .42, 0, -.2]);
    let displaced = 0, loose = 0, bedMoment = 0, looseMoment = 0;
    for (let i = 0; i < field.mobile.length; i++) {
      const x = minX + (i % columns) * spacing;
      displaced -= field.bed[i];
      loose += field.mobile[i];
      bedMoment -= field.bed[i] * x;
      looseMoment += field.mobile[i] * x;
    }
    assert(displaced > .5);
    assert(Math.abs(displaced - loose) < .00001);
    assert(direction * (looseMoment / loose - bedMoment / displaced) > .19);
  }
});

test('one touch recruits the sand below it into a growing triangular slide', () => {
  const field = new Field();
  const widthAt = (z) => {
    const start = Math.round((z - minZ) / spacing) * columns;
    return field.erodedDepth.subarray(start, start + columns).filter(depth => depth > .006).length * spacing;
  };
  field.brush(0, -.65, 1);
  const initial = summarize(field);
  for (let i = 0; i < 12; i++) field.update(1 / 60);
  assert(widthAt(-.55) > 0);
  assert.equal(widthAt(1), 0, 'the front must travel before lower sand is loosened');
  for (let i = 12; i < 64; i++) field.update(1 / 60);
  assert(widthAt(2.5) > widthAt(1) * 1.4);
  assert(widthAt(1) > widthAt(-.55) * 3);
  assert(summarize(field).mobile > initial.mobile * 5);
  for (let i = 64; i < 130; i++) field.update(1 / 60);
  assert(field.active, 'lower sand still moves after two seconds without input');
  for (let i = 130; i < 360; i++) field.update(1 / 60);
  assert.equal(field.active, false);
  assert(Math.abs(summarize(field).total) < .00001);
  field.brush(0, -.65, 1);
  for (let i = 0; i < 90; i++) field.update(1 / 60);
  assert(field.active && widthAt(1) > .28, 'a settled track can be disturbed again');
});

test('disturbing the slip face starts a mass-conserving slide that widens and settles after release', () => {
  const field = new Field();
  const z = -.2;
  field.brush(-.4, z, 1);
  field.stroke([-.4, 0, z], [.55, 0, z]);
  const touched = summarize(field);
  assert(touched.mobile > .5);
  for (let i = 0; i < 40; i++) field.update(1 / 60);
  const flowing = summarize(field);
  assert(field.active);
  assert(flowing.z > touched.z + .85);
  assert(flowing.front > touched.front + 1);
  assert(flowing.width > touched.width + .13);
  assert(flowing.head < touched.head - .13, 'the unsupported upper lip should release more sand');
  assert(Math.abs(flowing.total) < .00001);
  for (let i = 0; i < 400; i++) field.update(1 / 60);
  const settled = summarize(field);
  assert.equal(field.active, false);
  assert.equal(settled.mobile, 0);
  assert(Math.abs(settled.total) < .00001);
  assert(field.bed.some((depth, i) => i > columns * 90 && depth > .003));
  const revision = field.revision;
  field.update(1 / 60);
  assert.equal(field.revision, revision, 'settled fields should not rebuild the mesh');
  field.clear();
  assert.deepEqual(field.surface, field.base);
});

test('tapping either side of the upper slope carries sand down the visible dune', () => {
  const camera = new Camera(848 / 925, [0, 8.9, 7.1], [0, 1.05, 0], 43);
  for (const [u, v] of [[.25, .20], [.85, .15]]) {
    const field = new Field();
    const height = (x, z) => field.height(x, z, 1);
    const hit = intersect(camera, u, v, height);
    assert(hit, 'the upper sand must be pickable');
    field.brush(hit[0], hit[2], 1);
    for (let i = 0; i < 70; i++) field.update(1 / 60);
    const flowsDownScreen = field.erodedDepth.some((depth, index) => {
      if (depth < .006) return false;
      const x = minX + (index % columns) * spacing;
      const z = minZ + Math.floor(index / columns) * spacing;
      const screen = camera.project([x, height(x, z), z]);
      return screen.u >= 0 && screen.u <= 1 && screen.v > v + .15 && screen.v < 1;
    });
    assert(flowsDownScreen, `sand touched at ${u}, ${v} should loosen visible sand further downhill`);
  }
});

test('both mesh tiers pick the same triangles they render, including after deformation', () => {
  const field = new Field();
  const camera = new Camera(390 / 844, [0, 8.9, 7.1], [0, 1.05, 0], 43);
  const y = .4, hit = intersect(camera, .5, y, (x, z) => field.height(x, z, 1));
  field.brush(hit[0], hit[2], 1);
  for (let i = 0; i < 16; i++) field.update(1 / 60);
  for (const stride of [1, 2]) {
    const sample = (x, z) => field.height(x, z, stride);
    const deformed = intersect(camera, .5, y, sample);
    assert(deformed[1] < hit[1] - .01);
    assert(Math.abs(sample(deformed[0], deformed[2]) - deformed[1]) < .0001);
    const projected = camera.project(deformed);
    assert(Math.abs(projected.u - .5) < .00001 && Math.abs(projected.v - y) < .00001);
    const col = Math.floor((columns - 1) / 2 / stride) * stride;
    const row = Math.floor((rows - 1) / 2 / stride) * stride;
    const index = row * columns + col;
    const x = minX + (col + .25 * stride) * spacing;
    const z = minZ + (row + .25 * stride) * spacing;
    const height = field.surface[index] * .5 + field.surface[index + stride] * .25 +
      field.surface[index + stride * columns] * .25;
    assert(Math.abs(height - sample(x, z)) < .00001);
  }
});
