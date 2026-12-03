(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FogField = factory();
}(typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  var columns = 192, rows = 144, spacing = .16;
  var minX = -(columns - 1) * spacing / 2, minZ = -(rows - 1) * spacing / 2;
  var maxX = -minX, maxZ = -minZ;
  var interval = 1 / 60, wakeLimit = 8;

  function clamp(value, lo, hi) { return value < lo ? lo : value > hi ? hi : value; }
  function setting(values, key, fallback) {
    return values && typeof values[key] === 'number' && isFinite(values[key]) ? values[key] : fallback;
  }

  function Field(tuning) {
    var size = columns * rows;
    this.tuning = tuning || {};
    this.vx = new Float32Array(size);
    this.vy = new Float32Array(size);
    this.vxTmp = new Float32Array(size);
    this.vyTmp = new Float32Array(size);
    this.curl = new Float32Array(size);
    this.div = new Float32Array(size);
    this.pressure = new Float32Array(size);
    this.pressureTmp = new Float32Array(size);
    this.clearField = new Float32Array(size);
    this.clearTmp = new Float32Array(size);
    this.rim = new Float32Array(size);
    this.rimTmp = new Float32Array(size);
    this.wakes = [];
    for (var i = 0; i < wakeLimit; i++) {
      this.wakes.push({ active: false, x: 0, z: 0, vx: 0, vz: 0, radius: 1, strength: 0, age: 0, life: .4 });
    }
    this.revision = 0;
    this.clear();
  }

  Field.prototype.clear = function () {
    this.vx.fill(0);
    this.vy.fill(0);
    this.vxTmp.fill(0);
    this.vyTmp.fill(0);
    this.curl.fill(0);
    this.div.fill(0);
    this.pressure.fill(0);
    this.pressureTmp.fill(0);
    this.clearField.fill(0);
    this.clearTmp.fill(0);
    this.rim.fill(0);
    this.rimTmp.fill(0);
    for (var i = 0; i < this.wakes.length; i++) this.wakes[i].active = false;
    this.active = false;
    this.energy = 0;
    this.maxClear = 0;
    this.accumulator = 0;
    this.steps = 0;
    this.revision++;
  };

  Field.prototype.worldToGridX = function (x) { return (x - minX) / spacing; };
  Field.prototype.worldToGridZ = function (z) { return (z - minZ) / spacing; };

  Field.prototype.sample = function (array, x, z) {
    var gx = clamp((x - minX) / spacing, 0, columns - 1.0001);
    var gz = clamp((z - minZ) / spacing, 0, rows - 1.0001);
    var ix = gx | 0, iz = gz | 0;
    var fx = gx - ix, fz = gz - iz;
    var i = iz * columns + ix;
    var a = array[i] + (array[i + 1] - array[i]) * fx;
    var b = array[i + columns] + (array[i + columns + 1] - array[i + columns]) * fx;
    return a + (b - a) * fz;
  };

  Field.prototype.clearAt = function (x, z) { return this.sample(this.clearField, x, z); };
  Field.prototype.rimAt = function (x, z) { return this.sample(this.rim, x, z); };
  Field.prototype.velocityAt = function (x, z) {
    return [this.sample(this.vx, x, z), this.sample(this.vy, x, z)];
  };

  Field.prototype.surfaceHeight = function (x, z) {
    var wave = .10 * Math.sin(x * .26 + z * .18) * Math.cos(z * .22 - x * .14);
    var clear = this.sample(this.clearField, x, z);
    var rim = this.sample(this.rim, x, z);
    return 2.05 + wave + rim * .26 - clear * .28;
  };

  Field.prototype.splat = function (x, z, dirX, dirZ, speed, radiusScale, strengthScale, wakeMode, velocityScale) {
    if (!isFinite(x + z + dirX + dirZ + speed)) return false;
    var brush = setting(this.tuning, 'fogBrush', .18) * (radiusScale === undefined ? 1 : radiusScale);
    var swirlGain = setting(this.tuning, 'fogSwirl', 0);
    var spread = setting(this.tuning, 'fogSpread', 1.2);
    var clearDepth = setting(this.tuning, 'fogClearDepth', .85);
    var strength = clamp(strengthScale === undefined ? 1 : strengthScale, 0, 1.5);
    var velGain = velocityScale === undefined ? 1 : velocityScale;
    var gx = (x - minX) / spacing, gz = (z - minZ) / spacing;
    var reach = Math.max(brush * (1.45 + .30 * spread), spacing * 1.8) / spacing;
    var x0 = Math.max(1, Math.floor(gx - reach)), x1 = Math.min(columns - 2, Math.ceil(gx + reach));
    var y0 = Math.max(1, Math.floor(gz - reach)), y1 = Math.min(rows - 2, Math.ceil(gz + reach));
    if (x0 > x1 || y0 > y1) return false;

    // Convolve with sub-cell kernel so fine brushes (e.g. 0.18) never alias between grid centers.
    var effBrush = Math.hypot(brush, spacing * .55);
    var invR2 = 1 / Math.max(.008, effBrush * effBrush);
    var invRimR2 = 1 / Math.max(.012, effBrush * effBrush * (1.25 + .30 * spread));
    var moveSpeed = Math.min(14, Math.max(0, speed));
    var hasDir = Math.hypot(dirX, dirZ) > 1e-5;
    var tx = hasDir ? dirX / Math.hypot(dirX, dirZ) : 0;
    var tz = hasDir ? dirZ / Math.hypot(dirX, dirZ) : 0;
    // Perpendicular axis for tight local flanking curl and compact mist rims.
    var nx = -tz, nz = tx;
    // During an active drag, never inject velocity faster than the pointer itself so fog never opens ahead of the finger.
    var maxDragSpeed = wakeMode ? Math.min(4.6, .75 + moveSpeed * .42) : Math.min(3.8, moveSpeed * .46);
    var momScale = (wakeMode ? .58 : .62) * maxDragSpeed * strength * velGain;
    var radialPush = (wakeMode ? .16 : .26) * Math.min(1.1, .35 + moveSpeed * .08) * strength * velGain * (.65 + .35 * spread);
    var clearTarget = clamp((wakeMode ? .76 : .96) * strength * (.55 + .45 * clearDepth), 0, 1);
    var clearRate = clamp((wakeMode ? .46 : .88) * (.65 + .35 * clearDepth), .15, 1);
    var changed = false;

    for (var row = y0; row <= y1; row++) {
      var wz = minZ + row * spacing, dz = wz - z, rowOffset = row * columns;
      for (var col = x0; col <= x1; col++) {
        var wx = minX + col * spacing, dx = wx - x;
        var d2 = dx * dx + dz * dz;
        var core = Math.exp(-d2 * invR2);
        var wide = Math.exp(-d2 * invRimR2);
        if (wide < .02) continue;
        var idx = rowOffset + col;

        var along = hasDir ? dx * tx + dz * tz : 0;
        var across = hasDir ? dx * nx + dz * nz : 0;
        // Smooth front cutoff while dragging so fog parts right at/behind the fingertip, never ahead of it.
        var frontMask = 1;
        if (hasDir && !wakeMode && along > 0) {
          var tFront = clamp(along / Math.max(spacing * .85, brush * .75), 0, 1);
          frontMask = 1 - tFront * tFront * (3 - 2 * tFront);
        }

        if (core * frontMask > .02) {
          var cWeight = core * frontMask;
          var nextClear = this.clearField[idx] + (clearTarget * cWeight - this.clearField[idx]) * clearRate * Math.sqrt(cWeight);
          if (nextClear > this.clearField[idx]) {
            this.clearField[idx] = clamp(nextClear, 0, 1);
            changed = true;
          }
        }

        // Compact flanking mist rims stay close to the finger stroke.
        var dist = Math.sqrt(d2 + .0009);
        var rx = dx / dist, rz = dz / dist;
        var ring = Math.max(0, wide - core * 1.08) * frontMask;
        if (ring > .015) {
          this.rim[idx] = clamp(this.rim[idx] + ring * .26 * strength * (1 - this.clearField[idx] * .88), 0, .75);
        }

        var vxAdd = rx * radialPush * ring;
        var vzAdd = rz * radialPush * ring;
        if (hasDir) {
          var trailMask = wakeMode ? 1 : (along <= 0 ? 1 : frontMask * .35);
          var wakeDrag = (core * 1.05 + wide * .22) * trailMask;
          var flankCurl = (across / (brush + .18)) * wide * .46 * swirlGain * trailMask;
          var tailBias = along < 0 ? 1.12 : .75;
          vxAdd += (tx * wakeDrag * tailBias - nx * flankCurl * Math.sign(along || 1) * .36) * momScale;
          vzAdd += (tz * wakeDrag * tailBias - nz * flankCurl * Math.sign(along || 1) * .36) * momScale;
        }
        this.vx[idx] = clamp(this.vx[idx] + vxAdd, -12, 12);
        this.vy[idx] = clamp(this.vy[idx] + vzAdd, -12, 12);
        changed = true;
      }
    }
    if (changed) {
      this.active = true;
      this.revision++;
    }
    return changed;
  };

  Field.prototype.tap = function (x, z, strength) {
    var power = strength === undefined ? .88 : strength;
    var ok = this.splat(x, z, 0, 0, 1.5, 1.15, power, false);
    if (ok) {
      var brush = setting(this.tuning, 'fogBrush', .18) * 1.15;
      var gx = (x - minX) / spacing, gz = (z - minZ) / spacing, r = brush * 1.5 / spacing;
      var x0 = Math.max(1, Math.floor(gx - r)), x1 = Math.min(columns - 2, Math.ceil(gx + r));
      var y0 = Math.max(1, Math.floor(gz - r)), y1 = Math.min(rows - 2, Math.ceil(gz + r));
      var swirl = setting(this.tuning, 'fogSwirl', 0) * .95 * power;
      for (var row = y0; row <= y1; row++) {
        var dz = minZ + row * spacing - z, rowOffset = row * columns;
        for (var col = x0; col <= x1; col++) {
          var dx = minX + col * spacing - x, d2 = dx * dx + dz * dz;
          var w = Math.exp(-d2 / (brush * brush)) * Math.sqrt(d2) / brush;
          if (w < .01) continue;
          var idx = rowOffset + col;
          this.vx[idx] = clamp(this.vx[idx] - dz * w * swirl, -14, 14);
          this.vy[idx] = clamp(this.vy[idx] + dx * w * swirl, -14, 14);
        }
      }
      this.revision++;
    }
    return ok;
  };

  Field.prototype.spawnWake = function (x, z, vx, vz, strength) {
    if (!isFinite(x + z + vx + vz)) return false;
    var follow = setting(this.tuning, 'fogFollow', 2.2);
    if (follow <= .02) return false;
    var speed = Math.hypot(vx, vz);
    if (speed < .75) return false;
    var slot = this.wakes[0];
    for (var i = 0; i < this.wakes.length; i++) {
      if (!this.wakes[i].active) { slot = this.wakes[i]; break; }
      if (this.wakes[i].age > slot.age) slot = this.wakes[i];
    }
    var capped = Math.min(9.5, speed * (.48 + .22 * follow));
    var scale = capped / speed;
    slot.active = true;
    slot.x = clamp(x, minX + spacing * 2, maxX - spacing * 2);
    slot.z = clamp(z, minZ + spacing * 2, maxZ - spacing * 2);
    slot.vx = vx * scale;
    slot.vz = vz * scale;
    var followRadius = setting(this.tuning, 'fogFollowRadius', 1);
    slot.radius = clamp((.92 + Math.min(.26, speed * .02)) * followRadius, .45, 2.0);
    slot.strength = clamp((strength === undefined ? 1 : strength) * (.62 + Math.min(.48, speed * .05)), .42, 1.1);
    slot.age = 0;
    slot.life = clamp(.24 + .14 * follow, .16, .64);
    this.active = true;
    return true;
  };

  Field.prototype.stroke = function (from, to, dt) {
    if (!from || !to) return false;
    var dx = to[0] - from[0], dz = to[2] - from[2];
    var distance = Math.hypot(dx, dz);
    if (!isFinite(distance) || distance < .0005) return false;
    var safeDt = clamp(dt === undefined ? 1 / 60 : dt, .006, .08);
    var speed = Math.min(16, distance / safeDt);
    var stepSize = Math.max(.055, setting(this.tuning, 'fogBrush', .18) * .28);
    var count = Math.min(24, Math.max(1, Math.ceil(distance / stepSize)));
    var changed = false;
    var strength = clamp(.72 + Math.min(.32, speed * .045), .72, 1.05);
    var velGain = 1 / Math.pow(count, .34);
    for (var i = 1; i <= count; i++) {
      var t = i / count;
      if (this.splat(from[0] + dx * t, from[2] + dz * t, dx, dz, speed, 1, strength, false, velGain)) {
        changed = true;
      }
    }
    return changed;
  };

  Field.prototype.release = function (x, z, vx, vz) {
    return this.spawnWake(x, z, vx, vz, 1);
  };

  Field.prototype.stepWakes = function (dt) {
    var follow = setting(this.tuning, 'fogFollow', 2.2);
    var drag = Math.exp(-(3.4 + 1.8 / Math.max(.35, follow)) * dt);
    var any = false;
    for (var i = 0; i < this.wakes.length; i++) {
      var wake = this.wakes[i];
      if (!wake.active) continue;
      wake.age += dt;
      if (wake.age >= wake.life) { wake.active = false; continue; }
      var remain = 1 - wake.age / wake.life;
      var fade = remain * remain * (3 - 2 * remain);
      wake.x += wake.vx * dt;
      wake.z += wake.vz * dt;
      wake.vx *= drag;
      wake.vz *= drag;
      if (wake.x < minX || wake.x > maxX || wake.z < minZ || wake.z > maxZ) {
        wake.active = false;
        continue;
      }
      var speed = Math.hypot(wake.vx, wake.vz);
      if (speed < .18) { wake.active = false; continue; }
      this.splat(wake.x, wake.z, wake.vx, wake.vz, speed, wake.radius * (.76 + .28 * remain), wake.strength * fade * .88, true);
      any = true;
    }
    return any;
  };

  function advectScalar(src, dst, vx, vy, dt, invSpacing, damping, floorPull, inwardSuction) {
    var maxCol = columns - 1.001, maxRow = rows - 1.001;
    var maxVal = 0;
    for (var row = 1; row < rows - 1; row++) {
      var rowOffset = row * columns;
      for (var col = 1; col < columns - 1; col++) {
        var idx = rowOffset + col;
        // Backtrace along fluid velocity plus inward edge-pinching suction so gaps close from both sides.
        var bx = col - vx[idx] * dt * invSpacing;
        var bz = row - vy[idx] * dt * invSpacing;
        if (inwardSuction > 0 && src[idx] > .002) {
          var gx = src[idx + 1] - src[idx - 1];
          var gz = src[idx + columns] - src[idx - columns];
          var glen = Math.sqrt(gx * gx + gz * gz + 1e-6);
          if (glen > .004) {
            var pinch = inwardSuction * dt * invSpacing * Math.min(1, glen * 3.8);
            bx -= (gx / glen) * pinch;
            bz -= (gz / glen) * pinch;
          }
        }
        bx = clamp(bx, .5, maxCol - .5);
        bz = clamp(bz, .5, maxRow - .5);
        var ix = bx | 0, iz = bz | 0;
        var fx = bx - ix, fz = bz - iz;
        var base = iz * columns + ix;
        var top = src[base] + (src[base + 1] - src[base]) * fx;
        var bot = src[base + columns] + (src[base + columns + 1] - src[base + columns]) * fx;
        var advected = top + (bot - top) * fz;
        // Mild feathery diffusion keeps closing walls soft and wispy.
        var blur = (src[idx - 1] + src[idx + 1] + src[idx - columns] + src[idx + columns]) * .25;
        var value = (advected * .92 + blur * .08) * damping - floorPull;
        if (value <= .0002) value = 0;
        else if (value > 1) value = 1;
        dst[idx] = value;
        if (value > maxVal) maxVal = value;
      }
    }
    return maxVal;
  }

  Field.prototype.step = function (reduced) {
    var dt = interval;
    var invSpacing = 1 / spacing;
    var vx = this.vx, vy = this.vy, vxTmp = this.vxTmp, vyTmp = this.vyTmp;
    var curl = this.curl, div = this.div, p = this.pressure, pTmp = this.pressureTmp;
    var hasWakes = this.stepWakes(dt);

    var swirl = reduced ? 0 : setting(this.tuning, 'fogSwirl', 0) * 3.4 * Math.min(1, (this.energy + this.maxClear) * 2.4);
    var follow = setting(this.tuning, 'fogFollow', 2.2);
    var recovery = setting(this.tuning, 'fogRecovery', .15);
    var pinchGain = setting(this.tuning, 'fogPinch', .45);
    var spread = setting(this.tuning, 'fogSpread', 1.2);

    // 1. Vorticity confinement: keeps curling smoke eddies alive along parted flanks.
    var row, col, idx, rowOffset;
    if (swirl > .01) {
      for (row = 1; row < rows - 1; row++) {
        rowOffset = row * columns;
        for (col = 1; col < columns - 1; col++) {
          idx = rowOffset + col;
          curl[idx] = (vy[idx + 1] - vy[idx - 1] - (vx[idx + columns] - vx[idx - columns])) * (.5 * invSpacing);
        }
      }
      for (row = 2; row < rows - 2; row++) {
        rowOffset = row * columns;
        for (col = 2; col < columns - 2; col++) {
          idx = rowOffset + col;
          var cL = Math.abs(curl[idx - 1]), cR = Math.abs(curl[idx + 1]);
          var cT = Math.abs(curl[idx - columns]), cB = Math.abs(curl[idx + columns]);
          var dx = (cR - cL) * .5, dz = (cB - cT) * .5;
          var len = Math.sqrt(dx * dx + dz * dz + 1e-6);
          if (len > 1e-3) {
            var c = curl[idx];
            // Force perpendicular to |curl| gradient restores rotational tendrils.
            vx[idx] = clamp(vx[idx] + (dz / len) * c * swirl * dt, -14, 14);
            vy[idx] = clamp(vy[idx] - (dx / len) * c * swirl * dt, -14, 14);
          }
        }
      }
    }

    // 2. Screened local pressure projection: keeps swirling wake eddies crisp near the finger
    // without broadcasting long-range 2D dipole drift across the entire screen.
    var halfInv = .5 * invSpacing;
    for (row = 1; row < rows - 1; row++) {
      rowOffset = row * columns;
      for (col = 1; col < columns - 1; col++) {
        idx = rowOffset + col;
        div[idx] = -halfInv * (vx[idx + 1] - vx[idx - 1] + vy[idx + columns] - vy[idx - columns]);
        p[idx] *= .45;
      }
    }
    var h2 = spacing * spacing, invScreen = 1 / (4.0 + .38 / Math.max(.2, spread));
    var iters = spread > 1.3 ? 6 : 4;
    for (var iter = 0; iter < iters; iter++) {
      for (row = 1; row < rows - 1; row++) {
        rowOffset = row * columns;
        for (col = 1; col < columns - 1; col++) {
          idx = rowOffset + col;
          pTmp[idx] = (p[idx - 1] + p[idx + 1] + p[idx - columns] + p[idx + columns] + div[idx] * h2) * invScreen;
        }
      }
      var swapP = p; p = pTmp; pTmp = swapP;
    }
    this.pressure = p;
    this.pressureTmp = pTmp;
    for (row = 1; row < rows - 1; row++) {
      rowOffset = row * columns;
      for (col = 1; col < columns - 1; col++) {
        idx = rowOffset + col;
        vx[idx] -= (p[idx + 1] - p[idx - 1]) * halfInv;
        vy[idx] -= (p[idx + columns] - p[idx - columns]) * halfInv;
      }
    }

    // 3. Semi-Lagrangian velocity advection with local viscous cutoff so far-field fog stays calm.
    var velDamp = Math.exp(-(3.25 / Math.max(.38, .48 + .52 * follow)) * dt);
    var maxCol = columns - 1.001, maxRow = rows - 1.001;
    var energy = 0;
    for (row = 1; row < rows - 1; row++) {
      rowOffset = row * columns;
      for (col = 1; col < columns - 1; col++) {
        idx = rowOffset + col;
        var bx = clamp(col - vx[idx] * dt * invSpacing, .5, maxCol - .5);
        var bz = clamp(row - vy[idx] * dt * invSpacing, .5, maxRow - .5);
        var ix = bx | 0, iz = bz | 0, fx = bx - ix, fz = bz - iz;
        var base = iz * columns + ix;
        var nvx = ((vx[base] + (vx[base + 1] - vx[base]) * fx) * (1 - fz) +
          (vx[base + columns] + (vx[base + columns + 1] - vx[base + columns]) * fx) * fz) * velDamp;
        var nvy = ((vy[base] + (vy[base + 1] - vy[base]) * fx) * (1 - fz) +
          (vy[base + columns] + (vy[base + columns + 1] - vy[base + columns]) * fx) * fz) * velDamp;
        if (Math.abs(nvx) < .012) nvx = 0;
        if (Math.abs(nvy) < .012) nvy = 0;
        vxTmp[idx] = clamp(nvx, -12, 12);
        vyTmp[idx] = clamp(nvy, -12, 12);
        energy += nvx * nvx + nvy * nvy;
      }
    }
    this.vx = vxTmp; this.vxTmp = vx;
    this.vy = vyTmp; this.vyTmp = vy;

    // 4. Advect parted fog window + inward edge-pinching closure + rapid elastic healing.
    var clearDamp = Math.exp(-(1.95 * recovery) * dt);
    var clearPull = (.15 * recovery) * dt;
    var inwardSuction = .78 * recovery * pinchGain;
    var maxClear = advectScalar(this.clearField, this.clearTmp, this.vx, this.vy, dt, invSpacing, clearDamp, clearPull, inwardSuction);
    var swapC = this.clearField; this.clearField = this.clearTmp; this.clearTmp = swapC;

    var rimDamp = Math.exp(-(2.35 * recovery) * dt);
    var maxRim = advectScalar(this.rim, this.rimTmp, this.vx, this.vy, dt, invSpacing, rimDamp, .04 * recovery * dt, 0);
    var swapR = this.rim; this.rim = this.rimTmp; this.rimTmp = swapR;

    this.energy = Math.sqrt(energy / (columns * rows));
    this.maxClear = maxClear;
    this.steps++;
    this.revision++;
    this.active = hasWakes || maxClear > .001 || maxRim > .001 || this.energy > .006;
    if (!this.active) {
      this.vx.fill(0);
      this.vy.fill(0);
      this.clearField.fill(0);
      this.rim.fill(0);
      this.energy = 0;
      this.maxClear = 0;
    }
  };

  Field.prototype.update = function (dt, reduced) {
    if (!this.active) return;
    this.accumulator += Math.min(.08, Math.max(0, dt));
    var count = 0;
    while (this.active && this.accumulator >= interval && count < 4) {
      this.step(reduced);
      this.accumulator -= interval;
      count++;
    }
    if (!this.active || count === 4) this.accumulator = 0;
  };

  Field.prototype.packTexture = function (out) {
    var clear = this.clearField, rim = this.rim, vx = this.vx, vy = this.vy;
    var len = columns * rows;
    for (var i = 0; i < len; i++) {
      var o = i * 4;
      out[o] = clamp(Math.round(clear[i] * 255), 0, 255);
      out[o + 1] = clamp(Math.round(rim[i] * 255), 0, 255);
      out[o + 2] = clamp(Math.round(128 + vx[i] * (127 / 7)), 0, 255);
      out[o + 3] = clamp(Math.round(128 + vy[i] * (127 / 7)), 0, 255);
    }
    return out;
  };

  Field.prototype.inspect = function () {
    var wakeCount = 0;
    for (var i = 0; i < this.wakes.length; i++) if (this.wakes[i].active) wakeCount++;
    return {
      active: this.active,
      steps: this.steps,
      revision: this.revision,
      energy: this.energy,
      maxClear: this.maxClear,
      wakes: wakeCount
    };
  };

  return {
    Field: Field,
    columns: columns,
    rows: rows,
    spacing: spacing,
    minX: minX,
    minZ: minZ,
    maxX: maxX,
    maxZ: maxZ
  };
}));
