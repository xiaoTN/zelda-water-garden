const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const createServer = require('./serve.cjs');

const bundled = process.env.CODEX_NODE_MODULES || path.join(process.env.USERPROFILE || '',
  '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require(path.join(bundled, 'playwright'))); }

const out = path.resolve(__dirname, '../docs/evidence-sand-v' + require('../package.json').version);
const server = createServer();
const inspect = (page, u = .5, v = .34) => page.evaluate(([x, y]) => SandGarden.inspect(x, y), [u, v]);
const advance = (page, count, interval = 34) => page.evaluate(([n, ms]) => window.advanceFrames(n, ms), [count, interval]);
const screenshot = (page, name) => page.screenshot({ path: path.join(out, name + '.png'), scale: 'css' });
const waitForNoticeToClear = page => page.waitForFunction(() => {
  const notice = document.querySelector('#notice');
  return !notice.classList.contains('show') && getComputedStyle(notice).opacity === '0';
}, null, { polling: 50 });

const trackSandField = page => page.evaluate(() => {
  const brush = SandField.Field.prototype.brush;
  SandField.Field.prototype.brush = function () {
    window.browserSandField = this;
    return brush.apply(this, arguments);
  };
});

async function tapProfile(page) {
  return page.evaluate(() => {
    const { columns, rows, spacing } = SandField;
    const { erodedDepth, mobile } = window.browserSandField;
    const widths = [];
    let first = -1, last = -1;
    for (let row = 0; row < rows; row++) {
      let count = 0;
      for (let col = 0; col < columns; col++) {
        if (erodedDepth[row * columns + col] > .006) count++;
      }
      if (count) {
        if (first < 0) first = row;
        last = row;
      }
      widths.push(count * spacing);
    }
    return { first, last, upperWidth: Math.max(0, ...widths.slice(first, first + 5)),
      lowerWidth: Math.max(0, ...widths.slice(first + 7, last + 1)),
      movingDepth: mobile.reduce((sum, depth) => sum + depth, 0) };
  });
}

async function openScene(browser, url, viewport, options = {}) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2, ...options.context });
  page.on('pageerror', error => options.errors.push(error.message));
  await page.addInitScript(({ noWebGL, legacyTouch }) => {
    let queued = new Map(), clock = 0, sequence = 0;
    window.requestAnimationFrame = callback => { queued.set(++sequence, callback); return sequence; };
    window.cancelAnimationFrame = id => { queued.delete(id); };
    window.advanceFrames = (count, ms) => {
      for (let i = 0; i < count; i++) {
        clock += ms;
        const pending = queued;
        queued = new Map();
        pending.forEach(callback => callback(clock));
      }
    };
    if (legacyTouch) window.PointerEvent = undefined;
    if (noWebGL) {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, attributes) {
        if (this.id === 'sand' && kind === 'webgl') return null;
        return getContext.call(this, kind, attributes);
      };
    }
  }, { noWebGL: !!options.noWebGL, legacyTouch: !!options.legacyTouch });
  await page.goto(url);
  await advance(page, 2);
  await page.locator('[data-scene=sand]').evaluate(button => button.click());
  await advance(page, 24);
  assert.equal(await page.title(), '片刻 · 沙丘');
  if (!options.noWebGL) {
    const state = await inspect(page);
    assert.equal(state.renderer, 'webgl', state.error);
    await page.waitForFunction(() => SandGarden.inspect().textureReady, null, { polling: 50 });
    await advance(page, 2);
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#loading')).opacity === '0', null, { polling: 50 });
  }
  return page;
}

async function run() {
  fs.mkdirSync(out, { recursive: true });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  const local = pathToFileURL(path.resolve(__dirname, '../src/index.html')).href;
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true, args: ['--enable-unsafe-swiftshader']
  });
  const errors = [], report = {};
  try {
    const viewport = { width: 390, height: 844 };
    const page = await openScene(browser, url, viewport, { errors });
    const initial = await inspect(page);
    assert.equal(initial.quality, 'normal');
    assert.equal(initial.triangles, 66560);
    assert(initial.hit);
    assert(initial.bufferWidth <= viewport.width * 1.5);
    for (const [u, v] of [[.01, .01], [.99, .01], [.01, .99], [.99, .99]]) assert((await inspect(page, u, v)).hit);
    await screenshot(page, 'sand-before');

    const y = Math.round(viewport.height * .34);
    await trackSandField(page);
    await page.mouse.click(Math.round(viewport.width * .5), y);
    await advance(page, 6);
    const tapStart = await tapProfile(page);
    assert(tapStart.first >= 0 && tapStart.movingDepth > 0);
    await screenshot(page, 'sand-tap-start');
    await advance(page, 10);
    await screenshot(page, 'sand-tap-spreading');
    await advance(page, 14);
    const tapFan = await tapProfile(page);
    assert(tapFan.last > tapStart.last + 8);
    assert(tapFan.lowerWidth > tapFan.upperWidth * 1.6);
    assert(tapFan.movingDepth > tapStart.movingDepth * 2);
    await screenshot(page, 'sand-tap-fan');
    await page.getByRole('button', { name: '复原沙丘' }).click();
    await advance(page, 2);
    await waitForNoticeToClear(page);

    await page.mouse.move(157, y);
    await page.mouse.down();
    await page.mouse.move(233, y, { steps: 8 });
    await advance(page, 2);
    const held = await inspect(page);
    assert(held.active && held.steps > 0);
    await screenshot(page, 'sand-pushed-lip');
    await page.mouse.up();
    assert((await inspect(page)).active);
    await advance(page, 13);
    const sliding = await inspect(page);
    assert(sliding.steps >= 24 && sliding.active);
    assert(Math.abs(sliding.hit[1] - initial.hit[1]) > .025);
    await screenshot(page, 'sand-flow');
    await advance(page, 13);
    assert((await inspect(page)).steps > sliding.steps);
    await screenshot(page, 'sand-flow-later');

    // Switch away mid-slide and resume from the same field on return.
    await page.locator('[data-scene=cloud]').evaluate(button => button.click());
    await advance(page, 25);
    const paused = await inspect(page);
    await advance(page, 22);
    assert.equal((await inspect(page)).revision, paused.revision);
    await page.locator('[data-scene=sand]').evaluate(button => button.click());
    await advance(page, 25);
    assert((await inspect(page)).steps > paused.steps);

    await advance(page, 220, 58);
    const low = await inspect(page);
    assert.equal(low.quality, 'low');
    assert.equal(low.triangles, 16640);
    assert.equal(low.bufferWidth, viewport.width);
    assert.equal(low.active, false);
    assert(low.hit);
    await screenshot(page, 'sand-settled-low');

    await page.evaluate(() => {
      window.sandLoss = document.querySelector('#sand').getContext('webgl').getExtension('WEBGL_lose_context');
      window.sandLoss.loseContext();
    });
    await page.waitForFunction(() => !document.querySelector('#render-status').hidden, null, { polling: 50 });
    assert.match(await page.locator('#render-status').textContent(), /3D 沙丘暂时中断/);
    assert.equal((await inspect(page)).renderer, 'unavailable');
    await page.evaluate(() => window.sandLoss.restoreContext());
    await page.waitForFunction(() => SandGarden.inspect().textureReady, null, { polling: 50 });
    await advance(page, 2);
    const restored = await inspect(page);
    assert.equal(restored.quality, 'low');
    assert.deepEqual(restored.hit, low.hit);
    assert.equal(restored.revision, low.revision);
    assert(await page.locator('#render-status').isHidden());

    await page.getByRole('button', { name: '复原沙丘' }).click();
    await advance(page, 2);
    assert.equal((await inspect(page)).steps, 0);
    await waitForNoticeToClear(page);
    await page.locator('#sand').focus();
    await page.keyboard.press('Space');
    await advance(page, 3);
    assert((await inspect(page)).active);
    await advance(page, 21, 50);
    const lowTap = await tapProfile(page);
    assert(lowTap.last > lowTap.first + 7 && lowTap.lowerWidth > lowTap.upperWidth * 1.45);
    await screenshot(page, 'sand-tap-fan-low');
    await page.locator('#light').click();
    await advance(page, 2);
    assert.equal(await page.locator('#light-label').textContent(), '暮色');
    report.portrait = { initial, tapStart, tapFan, held, sliding, low, restored, lowTap };
    await page.close();

    const phone = await openScene(browser, local, { width: 320, height: 568 }, {
      errors, legacyTouch: true, context: { isMobile: true, hasTouch: true, reducedMotion: 'reduce' }
    });
    const nav = await phone.locator('.scene-switch').boundingBox();
    assert(nav.x >= 0 && nav.x + nav.width <= 320);
    await phone.touchscreen.tap(160, 224);
    await advance(phone, 12);
    const offline = await inspect(phone, .5, 224 / 568);
    assert(offline.textureReady && offline.active && offline.steps > 0 && offline.hit);
    report.offlineTouch = offline;
    await screenshot(phone, 'sand-offline-touch');
    await phone.close();

    const desktop = await openScene(browser, url, { width: 1440, height: 900 }, { errors });
    await desktop.mouse.click(711, 340);
    await advance(desktop, 14);
    await screenshot(desktop, 'sand-desktop');
    const desktopState = await inspect(desktop);
    assert(desktopState.active);
    for (const [u, v] of [[.01, .01], [.99, .01], [.01, .99], [.99, .99]]) assert((await inspect(desktop, u, v)).hit);
    await desktop.setViewportSize({ width: 844, height: 390 });
    await advance(desktop, 5);
    const landscape = await inspect(desktop);
    assert(landscape.steps > desktopState.steps && landscape.hit);
    for (const [u, v] of [[.01, .01], [.99, .01], [.01, .99], [.99, .99]]) assert((await inspect(desktop, u, v)).hit);
    report.desktop = { desktopState, landscape };
    await desktop.close();

    const markedViewport = { width: 848, height: 925 };
    const upper = await openScene(browser, url, markedViewport, { errors });
    await trackSandField(upper);
    report.upperSlope = {};
    for (const [name, u, v] of [['header-gap', .5, .05], ['left', .25, .20], ['right', .85, .15]]) {
      const x = Math.round(u * markedViewport.width);
      const y = Math.round(v * markedViewport.height);
      assert.equal(await upper.evaluate(([x, y]) => document.elementFromPoint(x, y).id, [x, y]), 'sand', 'bare sand must receive taps');
      const { hit } = await inspect(upper, x / markedViewport.width, y / markedViewport.height);
      assert(hit, 'the touch must pick the upper dune');
      await upper.mouse.click(x, y);
      await advance(upper, 23);
      const flow = await tapProfile(upper);
      const touchedRow = await upper.evaluate(z => (z - SandField.minZ) / SandField.spacing, hit[2]);
      assert(flow.last > touchedRow + 10 && flow.movingDepth > 0, `upper ${name} sand must loosen further downhill`);
      report.upperSlope[name] = { hit, touchedRow, flow };
      await screenshot(upper, 'sand-upper-' + name);
      await upper.getByRole('button', { name: '复原沙丘' }).click();
      await advance(upper, 2);
      await waitForNoticeToClear(upper);
    }
    await upper.close();

    const unavailable = await openScene(browser, url, viewport, { errors, noWebGL: true });
    assert.equal((await inspect(unavailable)).renderer, 'unavailable');
    assert.match(await unavailable.locator('#render-status').textContent(), /3D 沙丘无法加载/);
    assert(await unavailable.locator('#sand').isHidden());
    await screenshot(unavailable, 'sand-unavailable');
    await unavailable.close();
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(out, 'browser-report.json'), JSON.stringify(report, null, 2) + '\n');
    console.log('Sand browser checks passed: normal/low WebGL, screen rays, ongoing flow, switching, resize, offline touch, keyboard and context recovery.');
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; server.close(); });
