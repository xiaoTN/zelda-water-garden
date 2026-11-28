(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SandField = factory();
}(typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  var columns = 209, rows = 161, spacing = .14;
  var minX = -(columns - 1) * spacing / 2, minZ = -(rows - 1) * spacing / 2;
  var interval = 1 / 60, restDepth = .00028, repose = .71;

  function duneHeight(x, z) {
    var crest = -1.39 + .09 * x + .21 * Math.sin(x * .48);
    var distance = z - crest;
    var height = 2.48 + .24 * Math.cos(x * .25);
    if (distance < 0) {
      height -= .43 * (Math.hypot(distance, .36) - .36);
      height += 1.42 * Math.exp(-Math.pow((distance + 4.45 + .25 * x) / 1.88, 2));
      var rearDune = 1.48 + .47 * Math.cos(x * .34 + z * .6);
      var farSlope = Math.max(0, Math.min(1, (-z - 4.75) / 2.4));
      height += Math.max(0, rearDune - height) * farSlope * farSlope * (3 - 2 * farSlope);
    } else {
      // A steep slip face rounds off into the shallow apron at its foot.
      var apron = .73 * Math.log(1 + Math.exp((distance - 4.75) / .73));
      height -= .025 * distance + .61 * (distance + .38 * Math.expm1(-distance / .38) - apron + .0011);
    }
    var ripples = .0014 + .034 / (1 + Math.exp((distance + .35) * 2.8));
    var phase = distance * 13.3 + .65 * Math.sin(x * 2.7 + z) + .8 * Math.sin(x * 1.27 - z * .8);
    var undulation = .073 * Math.sin(x * .88 + z * .56) * Math.cos(z * .9 - x * .32);
    return height + undulation + ripples * (Math.sin(phase) + .24 * Math.sin(phase * 2 + .6));
  }

  function Field() {
    var size = columns * rows;
    this.base = new Float32Array(size);
    this.bed = new Float32Array(size);
    this.mobile = new Float32Array(size);
    this.surface = new Float32Array(size);
    this.incoming = new Float32Array(size);
    this.transport = new Float32Array(size);
    this.settled = new Float32Array(size);
    this.looseDepth = new Float32Array(size);
    this.erodedDepth = new Float32Array(size);
    this.revision = 0;
    for (var row = 0; row < rows; row++) {
      for (var col = 0; col < columns; col++) {
        this.base[row * columns + col] = duneHeight(minX + col * spacing, minZ + row * spacing);
      }
    }
    for (var z = 1; z < rows - 1; z++) {
      for (var x = 1; x < columns - 1; x++) {
        var i = z * columns + x, h = this.base;
        var gx = ((h[i - columns - 1] + 2 * h[i - 1] + h[i + columns - 1]) -
          (h[i - columns + 1] + 2 * h[i + 1] + h[i + columns + 1])) / (8 * spacing);
        var gz = ((h[i - columns - 1] + 2 * h[i - columns] + h[i - columns + 1]) -
          (h[i + columns - 1] + 2 * h[i + columns] + h[i + columns + 1])) / (8 * spacing);
        var slope = Math.hypot(gx, gz);
        this.looseDepth[i] = .04 * Math.max(0, Math.min(1, (slope - .29) / .27));
      }
    }
    this.clear();
  }

  Field.prototype.clear = function () {
    this.bed.fill(0);
    this.mobile.fill(0);
    this.transport.fill(0);
    this.erodedDepth.fill(0);
    this.surface.set(this.base);
    this.active = false;
    this.flow = 0;
    this.accumulator = 0;
    this.steps = 0;
    this.revision++;
  };

  Field.prototype.height = function (x, z, stride) {
    var gx = (x - minX) / spacing, gz = (z - minZ) / spacing;
    if (gx < 0 || gx > columns - 1 || gz < 0 || gz > rows - 1) return -Infinity;
    var ix = Math.min(columns - 1 - stride, Math.floor(gx / stride) * stride);
    var iz = Math.min(rows - 1 - stride, Math.floor(gz / stride) * stride);
    var u = (gx - ix) / stride, v = (gz - iz) / stride;
    var i = iz * columns + ix, row = stride * columns, h = this.surface;
    // Sample the same two triangles and diagonal as the indexed mesh.
    if (u + v <= 1) return h[i] * (1 - u - v) + h[i + stride] * u + h[i + row] * v;
    return h[i + row + stride] * (u + v - 1) + h[i + stride] * (1 - v) + h[i + row] * (1 - u);
  };

  Field.prototype.brush = function (x, z, strength, dx, dz) {
    var gx = (x - minX) / spacing, gz = (z - minZ) / spacing;
    var radius = .29 / spacing, transfers = [];
    var reach = .23 / spacing;
    if (dx === undefined) {
      var centerX = Math.max(1, Math.min(columns - 2, Math.round(gx)));
      var centerZ = Math.max(1, Math.min(rows - 2, Math.round(gz)));
      var center = centerZ * columns + centerX, h = this.surface;
      dx = h[center - 1] - h[center + 1];
      dz = h[center - columns] - h[center + columns];
      var slope = Math.max(.08, Math.hypot(dx, dz));
      dx /= slope;
      dz /= slope;
      reach = .14 / spacing;
    }
    var right = Math.min(columns - 2, Math.floor(gx + radius));
    var bottom = Math.min(rows - 2, Math.floor(gz + radius));
    for (var row = Math.max(1, Math.ceil(gz - radius)); row <= bottom; row++) {
      for (var col = Math.max(1, Math.ceil(gx - radius)); col <= right; col++) {
        var falloff = Math.max(0, 1 - (Math.pow(col - gx, 2) + Math.pow(row - gz, 2)) / (radius * radius));
        var i = row * columns + col;
        var depth = Math.min(Math.max(0, this.bed[i] + .18), .071 * strength * falloff * falloff);
        var loose = this.mobile[i] * Math.min(.7, strength * falloff);
        if (depth + loose < restDepth) continue;
        this.bed[i] -= depth;
        this.mobile[i] -= loose;
        transfers.push([col + dx * reach, row + dz * reach, depth + loose]);
      }
    }
    // Deposit the displaced grains just ahead of the touch. Buffer the transfers
    // so a grain cannot be picked up twice by the same stamp.
    for (var j = 0; j < transfers.length; j++) {
      var transfer = transfers[j];
      var tx = Math.max(0, Math.min(columns - 1.001, transfer[0]));
      var tz = Math.max(0, Math.min(rows - 1.001, transfer[1]));
      var ix = Math.floor(tx), iz = Math.floor(tz);
      var u = tx - ix, v = tz - iz, amount = transfer[2];
      var k = iz * columns + ix;
      this.mobile[k] += amount * (1 - u) * (1 - v);
      this.mobile[k + 1] += amount * u * (1 - v);
      this.mobile[k + columns] += amount * (1 - u) * v;
      this.mobile[k + columns + 1] += amount * u * v;
    }
    var changed = transfers.length > 0;
    if (changed && !this.active) this.erodedDepth.fill(0);
    this.active = this.active || changed;
    return changed;
  };

  Field.prototype.stroke = function (from, to) {
    var dx = to[0] - from[0], dz = to[2] - from[2];
    var distance = Math.hypot(dx, dz);
    if (distance < .0001) return false;
    var count = Math.ceil(distance / .09), strength = .78 * distance / (count * .09);
    var changed = false;
    for (var i = 0; i < count; i++) {
      var t = (i + .5) / count;
      if (this.brush(from[0] + dx * t, from[2] + dz * t, strength, dx / distance, dz / distance)) changed = true;
    }
    return changed;
  };

  Field.prototype.update = function (dt) {
    if (!this.active) return;
    this.accumulator += Math.min(.08, dt);
    while (this.active && this.accumulator >= interval) {
      this.step();
      this.accumulator -= interval;
    }
    if (!this.active) this.accumulator = 0;
  };

  Field.prototype.step = function () {
    var h = this.surface, base = this.base, bed = this.bed, mobile = this.mobile, incoming = this.incoming;
    var settled = this.settled, transport = this.transport;
    var looseDepth = this.looseDepth, erodedDepth = this.erodedDepth;
    var invS = 1 / spacing, invD = 1 / (spacing * Math.SQRT2), diagRepose = repose * spacing * Math.SQRT2, cardRepose = repose * spacing;
    var flow = 0;
    incoming.fill(0);
    settled.fill(0);
    transport.fill(0);
    for (var row = 1; row < rows - 1; row++) {
      for (var col = 1; col < columns - 1; col++) {
        var i = row * columns + col;
        var depth = mobile[i];
        var iW = i - 1, iE = i + 1, iN = i - columns, iS = i + columns;
        var iNW = iN - 1, iNE = iN + 1, iSW = iS - 1, iSE = iS + 1;
        var adjacent = mobile[iW] + mobile[iE] + mobile[iN] + mobile[iS] +
          mobile[iNW] + mobile[iNE] + mobile[iSW] + mobile[iSE];
        if (depth < restDepth && adjacent < .0016) {
          settled[i] = depth;
          continue;
        }
        var hi = h[i], bi = base[i] + bed[i];
        // Steep headwalls and side scarps adjacent to moving sand slump smoothly to repose.
        var maxExcess = 0;
        if (mobile[iS] > .0016) maxExcess = Math.max(maxExcess, bi - base[iS] - bed[iS] - cardRepose);
        if (mobile[iN] > .0016) maxExcess = Math.max(maxExcess, bi - base[iN] - bed[iN] - cardRepose);
        if (mobile[iE] > .0016) maxExcess = Math.max(maxExcess, bi - base[iE] - bed[iE] - cardRepose);
        if (mobile[iW] > .0016) maxExcess = Math.max(maxExcess, bi - base[iW] - bed[iW] - cardRepose);
        if (mobile[iSW] > .0016) maxExcess = Math.max(maxExcess, (bi - base[iSW] - bed[iSW] - diagRepose) * .7071);
        if (mobile[iSE] > .0016) maxExcess = Math.max(maxExcess, (bi - base[iSE] - bed[iSE] - diagRepose) * .7071);
        if (mobile[iNW] > .0016) maxExcess = Math.max(maxExcess, (bi - base[iNW] - bed[iNW] - diagRepose) * .7071);
        if (mobile[iNE] > .0016) maxExcess = Math.max(maxExcess, (bi - base[iNE] - bed[iNE] - diagRepose) * .7071);
        var loosened = Math.min(.012, maxExcess * .20);
        if (loosened > restDepth) {
          depth += loosened;
          settled[i] = -loosened;
        }
        var sW = (hi - h[iW]) * invS, sE = (hi - h[iE]) * invS;
        var sN = (hi - h[iN]) * invS, sS = (hi - h[iS]) * invS;
        var sNW = (hi - h[iNW]) * invD, sNE = (hi - h[iNE]) * invD;
        var sSW = (hi - h[iSW]) * invD, sSE = (hi - h[iSE]) * invD;
        var maxSlope = Math.max(sW, sE, sN, sS, sNW, sNE, sSW, sSE);
        var wW = Math.max(0, sW - .14), wE = Math.max(0, sE - .14);
        var wN = Math.max(0, sN - .14), wS = Math.max(0, sS - .14);
        var wNW = Math.max(0, sNW - .17) * .54, wNE = Math.max(0, sNE - .17) * .54;
        var wSW = Math.max(0, sSW - .17) * .54, wSE = Math.max(0, sSE - .17) * .54;
        var weights = wW + wE + wN + wS + wNW + wNE + wSW + wSE;
        var deposit = depth * (weights < .04 ? .23 : .016 + .055 * Math.max(0, .5 - maxSlope));
        if (depth < restDepth) deposit = depth;
        settled[i] += deposit;
        var outflow = (depth - deposit) * Math.min(.22, weights * .32);
        if (outflow > 0) {
          var scale = outflow / weights;
          if (wW > 0) incoming[iW] += scale * wW;
          if (wE > 0) incoming[iE] += scale * wE;
          if (wN > 0) incoming[iN] += scale * wN;
          if (wS > 0) incoming[iS] += scale * wS;
          if (wNW > 0) incoming[iNW] += scale * wNW;
          if (wNE > 0) incoming[iNE] += scale * wNE;
          if (wSW > 0) incoming[iSW] += scale * wSW;
          if (wSE > 0) incoming[iSE] += scale * wSE;
          transport[i] = outflow;
          flow += outflow;
        }
      }
    }
    var active = false;
    for (var index = 0; index < h.length; index++) {
      var arrival = incoming[index];
      var depthNext = arrival + mobile[index] - settled[index] - transport[index];
      // Grains arriving from uphill entrain a finite surface layer with a smooth onset
      // so the avalanche widens cleanly without hard grid-stepped cliffs.
      if (arrival > .00045 && erodedDepth[index] < looseDepth[index]) {
        var remaining = Math.max(0, .105 + bed[index] + settled[index]);
        var drive = arrival - .00045;
        var smoothDrive = drive * drive / (drive + .00065);
        var eroded = Math.min(looseDepth[index] - erodedDepth[index], remaining, smoothDrive * .88);
        erodedDepth[index] += eroded;
        settled[index] -= eroded;
        depthNext += eroded;
      }
      // Keep mass within the mesh even if a long slide reaches the overscan.
      var boundary = index < columns || index >= h.length - columns ||
        index % columns === 0 || index % columns === columns - 1;
      if (depthNext < restDepth || boundary) {
        settled[index] += depthNext;
        depthNext = 0;
      }
      bed[index] += settled[index];
      mobile[index] = depthNext;
      h[index] = base[index] + bed[index] + depthNext;
      active = active || depthNext > 0;
    }
    this.active = active;
    this.flow = active ? flow : 0;
    this.steps++;
    this.revision++;
  };

  return { Field: Field, columns: columns, rows: rows, spacing: spacing, minX: minX, minZ: minZ };
}));
