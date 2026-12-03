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

const out = path.resolve(__dirname, '../docs/evidence-fog-v' + require('../package.json').version);
const server = createServer();
const inspect = (page, u = .5, v = .5) => page.evaluate(([x, y]) => FogGarden.inspect(x, y), [u, v]);
const advance = (page, count, interval = 20) => page.evaluate(([n, ms]) => window.advanceFrames(n, ms), [count, interval]);
const screenshot = (page, name) => page.screenshot({ path: path.join(out, name + '.png'), scale: 'css' });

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
        if (this.id === 'fog' && kind === 'webgl') return null;
        return getContext.call(this, kind, attributes);
      };
    }
  }, { noWebGL: !!options.noWebGL, legacyTouch: !!options.legacyTouch });
  await page.goto(url);
  await advance(page, 2, 34);
  await page.locator('[data-scene=fog]').evaluate(button => button.click());
  await advance(page, 38, 22);
  assert.equal(await page.title(), '片刻 · 雾霭');
  if (!options.noWebGL) {
    const state = await inspect(page);
    assert.equal(state.renderer, 'webgl', state.error);
    await advance(page, 2, 20);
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
    assert(initial.triangles > 20000 && initial.triangles < 100000);
    assert.equal(initial.drawCalls, 5);
    assert(initial.hit);
    assert(initial.bufferWidth <= viewport.width * 1.5);
    for (const [u, v] of [[.01, .01], [.99, .01], [.01, .99], [.99, .99]]) assert((await inspect(page, u, v)).hit);
    await screenshot(page, 'fog-before');

    // Swipe across the fog and verify immediate parting, follow-through wake, and rapid closing.
    const y = Math.round(viewport.height * .48);
    await page.mouse.move(72, y);
    await page.mouse.down();
    await page.mouse.move(228, y - 24, { steps: 10 });
    await advance(page, 2, 16);
    const midSwipe = await inspect(page);
    assert(midSwipe.active && midSwipe.maxClear > .45);
    await screenshot(page, 'fog-swipe-active');

    await page.mouse.up();
    await advance(page, 10, 18);
    const follow = await inspect(page);
    assert(follow.active && follow.energy > .05, 'fog continues moving with follow-through after release');
    await screenshot(page, 'fog-follow-through');

    await advance(page, 95, 22);
    const closing = await inspect(page);
    assert(closing.maxClear < midSwipe.maxClear * .65, 'parted fog closes back visibly');
    await screenshot(page, 'fog-closing');

    await advance(page, 360, 25);
    const closed = await inspect(page);
    assert.equal(closed.active, false, 'fog settles completely back to calm');
    assert.equal(closed.maxClear, 0);
    await screenshot(page, 'fog-closed');

    // Verify dusk & moonlight presets visually.
    await page.locator('#light').click();
    await page.mouse.move(85, y + 30);
    await page.mouse.down();
    await page.mouse.move(285, y - 40, { steps: 10 });
    await page.mouse.up();
    await advance(page, 8, 18);
    assert.equal(await page.locator('#light-label').textContent(), '暮色');
    await screenshot(page, 'fog-dusk-swipe');

    await page.locator('#light').click();
    await page.mouse.move(95, y - 20);
    await page.mouse.down();
    await page.mouse.move(295, y + 35, { steps: 10 });
    await page.mouse.up();
    await advance(page, 8, 18);
    assert.equal(await page.locator('#light-label').textContent(), '月夜');
    await screenshot(page, 'fog-moon-swipe');

    // Reset button settles immediately.
    await page.getByRole('button', { name: '让迷雾重新合拢' }).click();
    await advance(page, 2, 16);
    assert.equal((await inspect(page)).active, false);

    // Quality downgrade to low tier.
    await advance(page, 270, 58);
    const low = await inspect(page);
    assert.equal(low.quality, 'low');
    assert.equal(low.drawCalls, 3);
    assert(low.triangles < 50000);
    assert.equal(low.bufferWidth, viewport.width);

    // Keyboard interaction.
    await page.locator('#fog').focus();
    await page.keyboard.press('Space');
    await advance(page, 3, 20);
    assert((await inspect(page)).active);
    await screenshot(page, 'fog-low-tap');

    // Real WebGL context loss and recovery.
    await page.evaluate(() => {
      window.fogLoss = document.querySelector('#fog').getContext('webgl').getExtension('WEBGL_lose_context');
      window.fogLoss.loseContext();
    });
    await page.waitForFunction(() => !document.querySelector('#render-status').hidden, null, { polling: 50 });
    assert.match(await page.locator('#render-status').textContent(), /3D 迷雾暂时中断/);
    assert.equal((await inspect(page)).renderer, 'unavailable');
    await page.evaluate(() => window.fogLoss.restoreContext());
    await page.waitForFunction(() => FogGarden.inspect().renderer === 'webgl', null, { polling: 50 });
    await advance(page, 2, 20);
    assert(await page.locator('#render-status').isHidden());
    report.portrait = { initial, midSwipe, follow, closing, closed, low };
    await page.close();

    // Compact 320x568 offline touch & reduced motion.
    const phone = await openScene(browser, local, { width: 320, height: 568 }, {
      errors, legacyTouch: true, context: { isMobile: true, hasTouch: true, reducedMotion: 'reduce' }
    });
    const nav = await phone.locator('.scene-switch').boundingBox();
    assert(nav.x >= 0 && nav.x + nav.width <= 320);
    await phone.touchscreen.tap(160, 260);
    await advance(phone, 4, 20);
    const offline = await inspect(phone, .5, 260 / 568);
    assert(offline.active && offline.hit);
    report.offlineTouch = offline;
    await phone.close();

    // Desktop 1440x900 + landscape resize.
    const desktop = await openScene(browser, url, { width: 1440, height: 900 }, { errors });
    await desktop.mouse.move(420, 480);
    await desktop.mouse.down();
    await desktop.mouse.move(960, 390, { steps: 12 });
    await desktop.mouse.up();
    await advance(desktop, 8, 18);
    await screenshot(desktop, 'fog-desktop-swipe');
    const desktopState = await inspect(desktop);
    assert(desktopState.active);
    for (const [u, v] of [[.01, .01], [.99, .01], [.01, .99], [.99, .99]]) assert((await inspect(desktop, u, v)).hit);
    await desktop.setViewportSize({ width: 844, height: 390 });
    await advance(desktop, 4, 20);
    for (const [u, v] of [[.01, .01], [.99, .01], [.01, .99], [.99, .99]]) assert((await inspect(desktop, u, v)).hit);
    report.desktop = desktopState;
    await desktop.close();

    // WebGL unavailable explicit state.
    const unavailable = await openScene(browser, url, viewport, { errors, noWebGL: true });
    assert.equal((await inspect(unavailable)).renderer, 'unavailable');
    assert.match(await unavailable.locator('#render-status').textContent(), /3D 迷雾无法加载/);
    assert(await unavailable.locator('#fog').isHidden());
    await unavailable.close();

    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(out, 'browser-report.json'), JSON.stringify(report, null, 2) + '\n');
    console.log('Fog browser checks passed: normal/low WebGL, swipe follow-through, rapid closing, lighting, switching, offline touch, keyboard and context recovery.');
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; server.close(); });
