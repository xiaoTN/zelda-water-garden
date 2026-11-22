const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
let playwright;
try { playwright = require('playwright'); } catch {
  playwright = require(path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
}
const out = path.join(__dirname, '../docs/evidence-v' + require('../package.json').version);
const server = require('./serve.cjs')();
async function run() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await playwright.chromium.launch({channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true, args: ['--enable-unsafe-swiftshader']});
  const cadence = [], measurements = [], errors = [];
  function watch(page) {
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  }
  try {
    const url = 'http://127.0.0.1:' + server.address().port;
    // A controlled display clock catches frame skipping without hardware speed noise.
    for (const low of [false, true]) {
      const page = await browser.newPage({viewport: {width: 320, height: 568}}); watch(page);
      await page.addInitScript(() => {
        let time = 1000, next = 0, queue = new Map();
        window.requestAnimationFrame = callback => { queue.set(++next, callback); return next; };
        window.cancelAnimationFrame = id => queue.delete(id);
        window.advanceFrames = (count, hz) => {
          for (let i = 0; i < count; i++) {
            time += 1000 / hz; const batch = queue; queue = new Map();
            batch.forEach(callback => callback(time));
          }
        };
      });
      await page.goto(url); await page.evaluate(() => advanceFrames(8, 60));
      if (low) await page.evaluate(() => advanceFrames(200, 1000 / 60));
      assert.equal(await page.evaluate(() => WaterGarden.inspect().quality), low ? 'low' : 'normal');
      for (const hz of [60, 90, 120]) {
        const result = await page.evaluate(hz => {
          let draws = 0; const original = WaterRenderer.prototype.draw;
          WaterRenderer.prototype.draw = function() { draws++; return original.apply(this, arguments); };
          const before = WaterGarden.inspect().steps;
          advanceFrames(hz, hz);
          WaterRenderer.prototype.draw = original;
          return {hz, draws, steps: WaterGarden.inspect().steps - before, quality: WaterGarden.inspect().quality};
        }, hz);
        cadence.push(result);
        assert.equal(result.draws, hz, 'water must draw on every available callback, including low quality and high refresh displays');
        assert(Math.abs(result.steps - 60) <= 1, 'wave physics must retain its 60 Hz time step at every display refresh rate');
        const charge = await page.evaluate(hz => {
          const canvas = document.getElementById('water');
          canvas.dispatchEvent(new PointerEvent('pointerdown', {button: 0, buttons: 1, pointerId: 997, clientX: 160, clientY: 270}));
          advanceFrames(hz, hz);
          const disturb = WaterCore.WaveField.prototype.disturb; let strength = 0;
          WaterCore.WaveField.prototype.disturb = function(u, v, amount, radius) {
            if (amount < 0 && radius === .035) strength += amount;
            return disturb.apply(this, arguments);
          };
          advanceFrames(hz, hz); WaterCore.WaveField.prototype.disturb = disturb;
          canvas.dispatchEvent(new PointerEvent('pointercancel', {pointerId: 997}));
          return strength;
        }, hz);
        assert(Math.abs(charge + .54) < .000001, 'long-press charge per second must stay constant across refresh rates');
      }
      if (!low) {
        await page.evaluate(() => advanceFrames(200, 30));
        assert.equal(await page.evaluate(() => WaterGarden.inspect().quality), 'low', 'sustained 30 FPS delivery must lower detail to recover the 60 FPS target');
      }
      await page.close();
    }
    // Real wall-clock samples include the water renderer, audio, physics, overlay,
    // active pointer strokes and GPU/compositor delivery; timestamps stay unmodified.
    for (const viewport of [{width: 390, height: 844}, {width: 1440, height: 960}]) {
      for (const low of [false, true]) {
        const page = await browser.newPage({viewport, deviceScaleFactor: 2}); watch(page);
        if (low) await page.addInitScript(() => {
          const raf = requestAnimationFrame; let warmup = 0;
          window.performanceNativeRaf = raf;
          window.requestAnimationFrame = callback => raf(time => callback(time + ++warmup * 45));
        });
        await page.goto(url);
        await page.waitForFunction(() => window.WaterGarden && WaterGarden.inspect().steps > 10 && WaterGarden.inspect().waterMaps === 2);
        if (low) {
          await page.waitForFunction(() => WaterGarden.inspect().quality === 'low');
          // Restore the native clock before warmup/measurement, resetting app deltas.
          await page.evaluate(() => {
            window.requestAnimationFrame = window.performanceNativeRaf;
            delete window.performanceNativeRaf;
          });
        }
        await page.mouse.click(viewport.width * .2, viewport.height * .48);
        await page.waitForFunction(() => {
          const state = WaterGarden.inspect();
          return state.audioState === 'running' && state.strokeReady && state.rippleReady;
        });
        const report = await page.evaluate(async ({viewport, low}) => {
          const canvas = document.getElementById('water');
          const send = (type, x, y) => canvas.dispatchEvent(new PointerEvent(type, {button: 0, buttons: type === 'pointerup' ? 0 : 1, pointerId: 997, clientX: x, clientY: y}));
          document.getElementById('rain').click(); document.querySelector('[data-rain="4"]').click();
          // Rain settles before measuring; audio decode and image upload are warm.
          await new Promise(resolve => setTimeout(resolve, 900));
          const times = [], callbacks = [], cpu = [], input = [];
          const original = WaterRenderer.prototype.draw; let renderer;
          WaterRenderer.prototype.draw = function() {
            renderer = this; const start = performance.now();
            const value = original.apply(this, arguments);
            cpu.push(performance.now() - start); times.push(start); return value;
          };
          send('pointerdown', viewport.width * .2, viewport.height * .48);
          await new Promise(resolve => requestAnimationFrame(function frame(time) {
            callbacks.push(time); const start = performance.now(), n = callbacks.length;
            send('pointermove', viewport.width * (.5 + .28 * Math.sin(n * .08)), viewport.height * (.48 + .08 * Math.cos(n * .08)));
            input.push(performance.now() - start);
            if (n < 180) requestAnimationFrame(frame); else resolve();
          }));
          send('pointerup', viewport.width * .5, viewport.height * .48);
          WaterRenderer.prototype.draw = original;
          const percentile = (values, fraction) => values.slice().sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * fraction))];
          const intervals = times.slice(1).map((time, i) => time - times[i]);
          const gl = renderer.gl, debug = gl.getExtension('WEBGL_debug_renderer_info'), state = WaterGarden.inspect();
          return {viewport, requestedQuality: low ? 'low' : 'normal', quality: state.quality, gpu: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
            fps: (callbacks.length - 1) * 1000 / (callbacks[callbacks.length - 1] - callbacks[0]) * times.length / callbacks.length,
            callbackFps: (callbacks.length - 1) * 1000 / (callbacks[callbacks.length - 1] - callbacks[0]),
            frames: times.length, callbacks: callbacks.length, frameIntervalP95Ms: percentile(intervals, .95), renderSubmissionP95Ms: percentile(cpu, .95), pointerP95Ms: percentile(input, .95),
            buffer: [canvas.width, canvas.height], triangles: state.surfaceTriangles, rainImpacts: state.rainImpacts, energy: state.energy, audioState: state.audioState, glError: gl.getError()};
        }, {viewport, low});
        measurements.push(report); console.log(JSON.stringify(report));
        assert(report.frames >= report.callbacks - 1, 'real interaction must not discard available animation callbacks');
        assert(report.rainImpacts > 0 && report.energy > 0, 'performance sample must exercise active rain and pointer waves');
        assert.equal(report.quality, report.requestedQuality);
        assert.equal(report.audioState, 'running');
        assert.equal(report.glError, 0);
        if (process.env.PERF_MIN_FPS) assert(report.fps >= Number(process.env.PERF_MIN_FPS), 'interaction FPS below the requested hardware gate');
        await page.screenshot({path: path.join(out, `performance-${viewport.width}-${low ? 'low' : 'normal'}.png`)});
        await page.close();
      }
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(out, 'water-performance-report.json'), JSON.stringify({browser: await browser.version(), date: new Date().toISOString(), cadence, measurements, errors}, null, 2) + '\n');
    console.log('Water performance passed: every 60/90/120 Hz callback in both tiers; 60 Hz physics; real storm + swipe measurements.');
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
}
fs.mkdirSync(out, {recursive: true});
run().catch(error => { console.error(error); process.exitCode = 1; });
