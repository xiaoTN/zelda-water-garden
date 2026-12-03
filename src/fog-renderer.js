(function () {
  'use strict';
  var grid = window.FogField;

  var terrainVertex = [
    'attribute vec3 aPosition;',
    'attribute vec3 aNormal;',
    'attribute float aForest;',
    'uniform mat4 uCamera;',
    'varying vec3 vWorld;',
    'varying vec3 vNormal;',
    'varying float vForest;',
    'void main(){',
    '  vWorld = aPosition;',
    '  vNormal = aNormal;',
    '  vForest = aForest;',
    '  gl_Position = uCamera * vec4(aPosition, 1.);',
    '}'
  ].join('\n');

  var terrainFragment = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'uniform sampler2D uNoise;',
    'uniform vec3 uSun;',
    'uniform vec3 uValleyDark;',
    'uniform vec3 uValleyLit;',
    'uniform vec3 uRidgeAccent;',
    'uniform vec3 uMistLow;',
    'uniform vec3 uMistBright;',
    'uniform float uTime;',
    'varying vec3 vWorld;',
    'varying vec3 vNormal;',
    'varying float vForest;',
    'void main(){',
    '  vec3 n = normalize(vNormal);',
    '  vec3 sunDir = normalize(uSun);',
    '  vec3 viewDir = normalize(vec3(0., 8.9, 7.1) - vWorld);',
    '  vec2 uv1 = vWorld.xz * .09;',
    '  vec2 uv2 = vec2(vWorld.x * .21 - vWorld.z * .13, vWorld.x * .13 + vWorld.z * .21);',
    '  vec4 n1 = texture2D(uNoise, uv1);',
    '  vec4 n2 = texture2D(uNoise, uv2);',
    '  float canopy = n1.g * .55 + n2.b * .45;',
    '  n = normalize(n + vec3(n2.r - .5, 0., n2.g - .5) * .36);',
    '  float ndl = max(0., dot(n, sunDir));',
    '  float wrap = clamp((dot(n, sunDir) + .35) / 1.35, 0., 1.);',
    '  float elevation = clamp((vWorld.y + .45) / 1.75, 0., 1.);',
    '  vec3 base = mix(uValleyDark, uValleyLit, clamp(elevation * .78 + canopy * .32, 0., 1.));',
    '  base = mix(base, uRidgeAccent, smoothstep(.42, .92, elevation) * (.48 + .52 * wrap));',
    '  // Sculpted pine-canopy terraces and tranquil winding valley stream sheen.',
    '  float pineBands = smoothstep(.35, .75, sin(vWorld.y * 12. + n1.r * 5.) * .5 + .5);',
    '  base *= .82 + .26 * pineBands;',
    '  float stream = smoothstep(.22, -.24, vWorld.y) * smoothstep(2.1, .15, abs(vWorld.x - sin(vWorld.z * .35) * 1.6));',
    '  vec3 H = normalize(sunDir + viewDir);',
    '  float streamGlint = stream * pow(max(0., dot(vec3(0., 1., 0.), H)), 20.) * (.45 + .28 * sin(vWorld.z * 3.4 - uTime * .9));',
    '  vec3 col = base * (.38 + .50 * wrap + .48 * ndl) * (.82 + .32 * canopy);',
    '  col = mix(col, mix(uValleyLit, uMistBright, .38), stream * .55) + uMistBright * streamGlint * .65;',
    '  // Light atmospheric depth haze keeps valley ridges crisp when fog parts.',
    '  float valleyHaze = smoothstep(.65, -.35, vWorld.y) * .28;',
    '  float farHaze = smoothstep(-2.4, -11.0, vWorld.z) * .48;',
    '  col = mix(col, uMistLow, clamp(valleyHaze + farHaze * .72, 0., .62));',
    '  gl_FragColor = vec4(col, 1.);',
    '}'
  ].join('\n');

  var fogVertex = [
    'attribute vec3 aPosition;',
    'attribute vec2 aFieldUv;',
    'uniform mat4 uCamera;',
    'uniform float uAltitude;',
    'uniform float uBaseY;',
    'varying vec3 vWorld;',
    'varying vec2 vFieldUv;',
    'void main(){',
    '  vec3 p = vec3(aPosition.x, uBaseY + aPosition.y * (.55 + uAltitude * .65), aPosition.z);',
    '  vWorld = p;',
    '  vFieldUv = aFieldUv;',
    '  gl_Position = uCamera * vec4(p, 1.);',
    '}'
  ].join('\n');

  var fogFragment = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'uniform sampler2D uField;',
    'uniform sampler2D uNoise;',
    'uniform vec3 uSun;',
    'uniform vec3 uMistDark;',
    'uniform vec3 uMistMid;',
    'uniform vec3 uMistBright;',
    'uniform vec3 uRimGlow;',
    'uniform float uTime;',
    'uniform float uAltitude;',
    'uniform float uLayerOpacity;',
    'uniform float uDetail;',
    'uniform float uFogScale;',
    'uniform float uFogDensity;',
    'uniform float uFogContrast;',
    'uniform float uFogWarp;',
    'uniform float uFogClearDepth;',
    'uniform float uFogRimGlow;',
    'varying vec3 vWorld;',
    'varying vec2 vFieldUv;',
    'vec2 decodeVel(vec2 raw){ return (raw - vec2(128. / 255.)) * (14. / (254. / 255.)); }',
    'void main(){',
    '  vec4 f0 = texture2D(uField, vFieldUv);',
    '  vec2 vel0 = decodeVel(f0.ba);',
    '  // Keep clear opening locked to the true finger position (never projecting ahead of the cursor);',
    '  // higher wispy layers subtly lag only the billowing rim & mist texture along the wake.',
    '  vec2 lagUv = clamp(vFieldUv - vel0 * (.0014 + uAltitude * .0020) * uFogWarp, vec2(.005), vec2(.995));',
    '  vec4 fLag = texture2D(uField, lagUv);',
    '  float clearVal = f0.r;',
    '  float rimVal = mix(f0.g, fLag.g, .42 + uAltitude * .30);',
    '  vec2 vel = mix(vel0, decodeVel(fLag.ba), .42 + uAltitude * .30);',
    '  float speed = length(vel);',
    '  // Small, silky individual mist wisps with clean local curling variation.',
    '  float invScale = 1. / max(.35, uFogScale);',
    '  vec2 wind = vec2(uTime * (.018 + uAltitude * .012), uTime * (.006 - uAltitude * .004));',
    '  vec2 layerOffset = vec2(uAltitude * .37, uAltitude * -.29);',
    '  vec2 warp = vel * (.014 + uAltitude * .010) * uFogWarp;',
    '  vec2 uvA = vWorld.xz * (.095 + uAltitude * .022) * invScale + wind + layerOffset - warp;',
    '  vec4 sA = texture2D(uNoise, uvA);',
    '  vec2 curlShift = (sA.ga - .5) * (.14 + min(.18, speed * .028) * uFogWarp);',
    '  vec2 uvB = vWorld.xz * (.195 + uAltitude * .042) * invScale - wind * .68 - layerOffset * .7 - warp * 1.45 + curlShift;',
    '  vec4 sB = texture2D(uNoise, uvB);',
    '  float billow = sA.r * .56 + sB.g * .32 + sB.b * .12;',
    '  if (uDetail > .5) {',
    '    vec2 uvC = vWorld.xz * .34 * invScale + wind * 1.25 - warp * 1.80 + (sB.ra - .5) * .08;',
    '    float fine = texture2D(uNoise, uvC).g;',
    '    billow = billow * .84 + fine * .16;',
    '  }',
    '  // Distinct soft-edged small mist patches with tunable contrast and density.',
    '  float loEdge = clamp(.50 - .26 / max(.3, uFogContrast), .05, .44);',
    '  float hiEdge = clamp(.50 + .28 / max(.3, uFogContrast), .56, .95);',
    '  float tuft = smoothstep(loEdge, hiEdge, billow);',
    '  float layerBias = mix(.95, 1.18, uAltitude);',
    '  float wispMod = (billow - .5) * (.26 + .14 * uAltitude);',
    '  float openMask = smoothstep(.03, .58, clearVal * 1.65 * uFogClearDepth * layerBias - wispMod);',
    '  float baseFloor = mix(.30, .18, uAltitude) / max(.45, .55 + .45 * uFogContrast);',
    '  float baseDensity = (baseFloor + tuft * mix(.68, .78, uAltitude) + rimVal * (.28 + .12 * uAltitude)) * uFogDensity;',
    '  float density = clamp(baseDensity * (1. - openMask), 0., 1.);',
    '  if (density < .014) discard;',
    '  // Directional optical-depth sampling toward sun for volumetric self-shadowing & sculpted wisps.',
    '  vec2 sunDir2 = normalize(uSun.xz);',
    '  vec4 fSun = texture2D(uField, clamp(vFieldUv + sunDir2 * .015, vec2(.005), vec2(.995)));',
    '  float nSunA = texture2D(uNoise, uvA + sunDir2 * .042).r;',
    '  float nSunB = texture2D(uNoise, uvB + sunDir2 * .065).g;',
    '  float sunBillow = smoothstep(loEdge, hiEdge, nSunA * .62 + nSunB * .38);',
    '  float sunDensity = clamp((baseFloor + sunBillow * .68 + fSun.g * .22) * uFogDensity * (1. - smoothstep(.03, .58, fSun.r * 1.60 * uFogClearDepth)), 0., 1.);',
    '  float shadowTerm = clamp(.58 + (density - sunDensity) * 1.38, 0., 1.);',
    '  float heightLight = .32 + uAltitude * .44 + tuft * .32;',
    '  float lit = clamp(heightLight * .58 + shadowTerm * .48, 0., 1.);',
    '  vec3 col = mix(uMistDark, uMistMid, smoothstep(.10, .58, lit));',
    '  col = mix(col, uMistBright, smoothstep(.50, .94, lit));',
    '  // Soft directional silver-gold rim highlight confined strictly to the curling wake boundary.',
    '  float edgeWall = smoothstep(.06, .36, openMask) * (1. - smoothstep(.36, .86, openMask));',
    '  float rimLight = clamp((edgeWall * .76 + rimVal * .42) * uFogRimGlow, 0., .92) * (.48 + .52 * shadowTerm);',
    '  col = mix(col, uRimGlow, rimLight * (.30 + .18 * uAltitude));',
    '  // Gentle distant aerial softening.',
    '  float farBlend = smoothstep(-2.4, -10.5, vWorld.z);',
    '  col = mix(col, uMistMid, farBlend * .20);',
    '  float alpha = clamp(density * uLayerOpacity * (1. + rimVal * .16), 0., .84);',
    '  gl_FragColor = vec4(col, alpha);',
    '}'
  ].join('\n');

  var lighting = [
    {
      sun: [-.64, .62, -.45],
      clear: [.46, .58, .58],
      valleyDark: [.05, .14, .16],
      valleyLit: [.13, .29, .26],
      ridgeAccent: [.31, .47, .38],
      mistLow: [.34, .47, .48],
      mistDark: [.34, .46, .50],
      mistMid: [.67, .76, .76],
      mistBright: [.90, .93, .90],
      rimGlow: [.97, .95, .86]
    },
    {
      sun: [-.78, .44, -.42],
      clear: [.40, .34, .42],
      valleyDark: [.09, .08, .15],
      valleyLit: [.24, .15, .23],
      ridgeAccent: [.52, .29, .24],
      mistLow: [.38, .28, .36],
      mistDark: [.32, .26, .39],
      mistMid: [.69, .54, .54],
      mistBright: [.94, .80, .69],
      rimGlow: [.99, .82, .64]
    },
    {
      sun: [.48, .66, -.58],
      clear: [.10, .16, .25],
      valleyDark: [.03, .06, .12],
      valleyLit: [.08, .15, .25],
      ridgeAccent: [.18, .29, .44],
      mistLow: [.12, .20, .31],
      mistDark: [.12, .20, .31],
      mistMid: [.34, .45, .59],
      mistBright: [.68, .79, .92],
      rimGlow: [.82, .91, .99]
    }
  ];

  function valleyHeight(x, z) {
    var streamX = Math.sin(z * .35) * 1.6;
    var bank = Math.abs(x - streamX);
    var valley = Math.min(1.45, Math.pow(bank * .24, 1.35));
    var ridgeA = .52 * Math.sin(x * .28 + z * .22) * Math.cos(z * .31 - x * .17);
    var ridgeB = .28 * Math.sin(x * .63 - z * .48 + 1.2);
    var farMountain = Math.max(0, (-z - 3.6) * .22) * (1 + .35 * Math.sin(x * .42));
    return -.34 + valley + ridgeA + ridgeB + farMountain;
  }

  function createNoisePixels() {
    var n = 256, pixels = new Uint8Array(n * n * 4);
    function hash(x, y, p, seed) {
      x = ((x % p) + p) % p;
      y = ((y % p) + p) % p;
      var s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
      return s - Math.floor(s);
    }
    function valueNoise(x, y, period, seed) {
      var ix = Math.floor(x), iy = Math.floor(y);
      var fx = x - ix, fy = y - iy;
      var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      var a = hash(ix, iy, period, seed);
      var b = hash(ix + 1, iy, period, seed);
      var c = hash(ix, iy + 1, period, seed);
      var d = hash(ix + 1, iy + 1, period, seed);
      return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
    }
    function fbm(u, v, basePeriod, seed) {
      var sum = 0, amp = .52, norm = 0, p = basePeriod;
      for (var o = 0; o < 4; o++) {
        sum += valueNoise(u * p, v * p, p, seed + o * 13.1) * amp;
        norm += amp;
        p *= 2;
        amp *= .5;
      }
      return sum / norm;
    }
    for (var y = 0; y < n; y++) {
      var v = y / n;
      for (var x = 0; x < n; x++) {
        var u = x / n, i = (y * n + x) * 4;
        var r = fbm(u, v, 4, 1.3);
        var g = fbm(u, v, 8, 7.9);
        var b = fbm(u, v, 16, 19.4);
        var a = fbm(u, v, 6, 31.7);
        pixels[i] = Math.max(0, Math.min(255, Math.round(r * 255)));
        pixels[i + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
        pixels[i + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
        pixels[i + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
      }
    }
    return pixels;
  }

  function linkProgram(gl, vs, fs) {
    var shaders = [], program = gl.createProgram();
    try {
      [vs, fs].forEach(function (source, index) {
        var shader = gl.createShader(index ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
        shaders.push(shader);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
      });
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      return program;
    } catch (error) {
      gl.deleteProgram(program);
      throw error;
    } finally {
      shaders.forEach(function (shader) { gl.deleteShader(shader); });
    }
  }

  function Renderer(canvas, tuning, onContextChange) {
    this.canvas = canvas;
    this.tuning = tuning || {};
    this.field = new grid.Field(this.tuning);
    this.gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: true });
    this.lost = false;
    this.ready = false;
    this.low = false;
    this.width = 1;
    this.height = 1;
    this.drawCalls = 0;
    this.triangles = 0;
    this.time = 0;
    this.lastDraw = 0;
    this.noisePixels = createNoisePixels();
    this.fieldPixels = new Uint8Array(grid.columns * grid.rows * 4);
    var self = this;
    canvas.addEventListener('webglcontextlost', function (event) {
      event.preventDefault();
      self.lost = true;
      if (onContextChange) onContextChange();
    });
    canvas.addEventListener('webglcontextrestored', function () {
      self.lost = false;
      self.init();
      self.resize(self.width, self.height, true);
      if (onContextChange) onContextChange();
    });
    this.init();
  }

  Renderer.prototype.init = function () {
    var gl = this.gl;
    if (!gl) return;
    this.ready = false;
    var tProg, fProg, tVbo, tIbo, fVbo, fIbo, noiseTex, fieldTex;
    try {
      tProg = linkProgram(gl, terrainVertex, terrainFragment);
      fProg = linkProgram(gl, fogVertex, fogFragment);
      tVbo = gl.createBuffer();
      tIbo = gl.createBuffer();
      fVbo = gl.createBuffer();
      fIbo = gl.createBuffer();
      noiseTex = gl.createTexture();
      fieldTex = gl.createTexture();
      if (!tVbo || !tIbo || !fVbo || !fIbo || !noiseTex || !fieldTex) throw new Error('3D fog resources unavailable');

      this.terrainProgram = tProg;
      this.fogProgram = fProg;
      this.terrainVbo = tVbo;
      this.terrainIbo = tIbo;
      this.fogVbo = fVbo;
      this.fogIbo = fIbo;
      this.noiseTex = noiseTex;
      this.fieldTex = fieldTex;

      this.terrainAttribs = {
        aPosition: gl.getAttribLocation(tProg, 'aPosition'),
        aNormal: gl.getAttribLocation(tProg, 'aNormal'),
        aForest: gl.getAttribLocation(tProg, 'aForest')
      };
      this.terrainUniforms = {};
      ['uCamera', 'uNoise', 'uSun', 'uValleyDark', 'uValleyLit', 'uRidgeAccent', 'uMistLow', 'uMistBright', 'uTime'].forEach(function (name) {
        this.terrainUniforms[name] = gl.getUniformLocation(tProg, name);
      }, this);

      this.fogAttribs = {
        aPosition: gl.getAttribLocation(fProg, 'aPosition'),
        aFieldUv: gl.getAttribLocation(fProg, 'aFieldUv')
      };
      this.fogUniforms = {};
      ['uCamera', 'uAltitude', 'uBaseY', 'uField', 'uNoise', 'uSun', 'uMistDark', 'uMistMid', 'uMistBright', 'uRimGlow', 'uTime', 'uLayerOpacity', 'uDetail', 'uFogScale', 'uFogDensity', 'uFogContrast', 'uFogWarp', 'uFogClearDepth', 'uFogRimGlow'].forEach(function (name) {
        this.fogUniforms[name] = gl.getUniformLocation(fProg, name);
      }, this);

      gl.bindTexture(gl.TEXTURE_2D, noiseTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.noisePixels);
      gl.generateMipmap(gl.TEXTURE_2D);

      gl.bindTexture(gl.TEXTURE_2D, fieldTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.field.packTexture(this.fieldPixels);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, grid.columns, grid.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.fieldPixels);

      this.meshTier = null;
      this.uploadedRevision = -1;
      this.meshRevision = -1;
      this.ready = true;
    } catch (error) {
      gl.deleteProgram(tProg);
      gl.deleteProgram(fProg);
      gl.deleteBuffer(tVbo);
      gl.deleteBuffer(tIbo);
      gl.deleteBuffer(fVbo);
      gl.deleteBuffer(fIbo);
      gl.deleteTexture(noiseTex);
      gl.deleteTexture(fieldTex);
      this.ready = false;
      this.error = error.message;
    }
  };

  Renderer.prototype.available = function () { return this.ready && !this.lost; };

  Renderer.prototype.buildTerrainMesh = function (cols, rows) {
    var gl = this.gl;
    var verts = new Float32Array(cols * rows * 7);
    var spanX = grid.maxX - grid.minX, spanZ = grid.maxZ - grid.minZ;
    var eps = .18, o = 0;
    for (var r = 0; r < rows; r++) {
      var z = grid.minZ + (r / (rows - 1)) * spanZ;
      for (var c = 0; c < cols; c++) {
        var x = grid.minX + (c / (cols - 1)) * spanX;
        var y = valleyHeight(x, z);
        var gx = (valleyHeight(x + eps, z) - valleyHeight(x - eps, z)) / (2 * eps);
        var gz = (valleyHeight(x, z + eps) - valleyHeight(x, z - eps)) / (2 * eps);
        var inv = 1 / Math.hypot(gx, 1, gz);
        verts[o++] = x;
        verts[o++] = y;
        verts[o++] = z;
        verts[o++] = -gx * inv;
        verts[o++] = inv;
        verts[o++] = -gz * inv;
        verts[o++] = Math.max(0, Math.min(1, (y + .2) / 1.4));
      }
    }
    var indices = new Uint16Array((cols - 1) * (rows - 1) * 6), k = 0;
    for (r = 0; r < rows - 1; r++) {
      for (c = 0; c < cols - 1; c++) {
        var i = r * cols + c;
        indices[k++] = i;
        indices[k++] = i + cols;
        indices[k++] = i + 1;
        indices[k++] = i + 1;
        indices[k++] = i + cols;
        indices[k++] = i + cols + 1;
      }
    }
    this.terrainCount = indices.length;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.terrainVbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.terrainIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  };

  Renderer.prototype.buildFogMesh = function (cols, rows) {
    var gl = this.gl;
    this.fogCols = cols;
    this.fogRows = rows;
    this.fogVertices = new Float32Array(cols * rows * 5);
    var spanX = grid.maxX - grid.minX, spanZ = grid.maxZ - grid.minZ;
    var o = 0;
    for (var r = 0; r < rows; r++) {
      var fv = r / (rows - 1), z = grid.minZ + fv * spanZ;
      for (var c = 0; c < cols; c++) {
        var fu = c / (cols - 1), x = grid.minX + fu * spanX;
        this.fogVertices[o++] = x;
        this.fogVertices[o++] = 0;
        this.fogVertices[o++] = z;
        this.fogVertices[o++] = fu;
        this.fogVertices[o++] = fv;
      }
    }
    var indices = new Uint16Array((cols - 1) * (rows - 1) * 6), k = 0;
    for (r = 0; r < rows - 1; r++) {
      for (c = 0; c < cols - 1; c++) {
        var i = r * cols + c;
        indices[k++] = i;
        indices[k++] = i + cols;
        indices[k++] = i + 1;
        indices[k++] = i + 1;
        indices[k++] = i + cols;
        indices[k++] = i + cols + 1;
      }
    }
    this.fogCount = indices.length;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fogVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.fogVertices, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.fogIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    this.meshRevision = -1;
  };

  Renderer.prototype.updateFogGeometry = function () {
    if (this.meshRevision === this.field.revision) return;
    var cols = this.fogCols, rows = this.fogRows, verts = this.fogVertices;
    var field = this.field;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var base = (r * cols + c) * 5;
        var x = verts[base], z = verts[base + 2];
        verts[base + 1] = field.surfaceHeight(x, z) - 2.05;
      }
    }
    var gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fogVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts);
    this.meshRevision = field.revision;
  };

  Renderer.prototype.resize = function (width, height, low) {
    this.width = width;
    this.height = height;
    if (!this.available()) return;
    this.low = this.low || !!low;
    var size = window.WaterCore.bufferSize(width, height, window.devicePixelRatio, this.low);
    this.canvas.width = size.width;
    this.canvas.height = size.height;
    var aspect = width / height, fov = 43;
    if (aspect > 2.1) fov = 360 / Math.PI * Math.atan(Math.tan(43 * Math.PI / 360) * 2.1 / aspect);
    this.camera = new window.Nature3D.Camera(aspect, [0, 8.9, 7.1], [0, 1.05, 0], fov);
    var tier = this.low ? 'low' : 'normal';
    if (tier === this.meshTier) return;
    this.meshTier = tier;
    this.buildTerrainMesh(this.low ? 48 : 88, this.low ? 36 : 66);
    this.buildFogMesh(this.low ? 40 : 64, this.low ? 30 : 48);
    this.layers = this.low
      ? [{ alt: .2, y: 1.86, opacity: .66 }, { alt: .8, y: 2.18, opacity: .58 }]
      : [
        { alt: 0, y: 1.76, opacity: .48 },
        { alt: .33, y: 1.94, opacity: .50 },
        { alt: .67, y: 2.12, opacity: .46 },
        { alt: 1, y: 2.30, opacity: .42 }
      ];
    this.triangles = (this.terrainCount + this.fogCount * this.layers.length) / 3;
  };

  Renderer.prototype.pick = function (u, v) {
    if (!this.available() || !this.camera || u < 0 || u > 1 || v < 0 || v > 1) return null;
    var field = this.field;
    var hit = window.Nature3D.intersect(this.camera, u, v, function (x, z) {
      if (x < grid.minX || x > grid.maxX || z < grid.minZ || z > grid.maxZ) return -Infinity;
      return field.surfaceHeight(x, z);
    });
    return hit;
  };

  function param(tuning, key, fallback) {
    return tuning && typeof tuning[key] === 'number' && isFinite(tuning[key]) ? tuning[key] : fallback;
  }

  Renderer.prototype.draw = function (light, reduced) {
    if (!this.available() || !this.camera) return;
    var gl = this.gl, now = window.performance ? performance.now() / 1000 : Date.now() / 1000;
    var windSpeed = param(this.tuning, 'fogWind', 1);
    if (!reduced && this.lastDraw) this.time += Math.min(.08, Math.max(0, now - this.lastDraw)) * windSpeed;
    this.lastDraw = now;

    if (this.uploadedRevision !== this.field.revision) {
      this.field.packTexture(this.fieldPixels);
      gl.bindTexture(gl.TEXTURE_2D, this.fieldTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, grid.columns, grid.rows, gl.RGBA, gl.UNSIGNED_BYTE, this.fieldPixels);
      this.uploadedRevision = this.field.revision;
    }
    this.updateFogGeometry();

    var preset = lighting[light] || lighting[0];
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(preset.clear[0], preset.clear[1], preset.clear[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    // Pass 1: Opaque 3D misty mountain valley floor.
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.useProgram(this.terrainProgram);
    gl.uniformMatrix4fv(this.terrainUniforms.uCamera, false, this.camera.matrix);
    gl.uniform3fv(this.terrainUniforms.uSun, preset.sun);
    gl.uniform3fv(this.terrainUniforms.uValleyDark, preset.valleyDark);
    gl.uniform3fv(this.terrainUniforms.uValleyLit, preset.valleyLit);
    gl.uniform3fv(this.terrainUniforms.uRidgeAccent, preset.ridgeAccent);
    gl.uniform3fv(this.terrainUniforms.uMistLow, preset.mistLow);
    gl.uniform3fv(this.terrainUniforms.uMistBright, preset.mistBright);
    gl.uniform1f(this.terrainUniforms.uTime, this.time);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.noiseTex);
    gl.uniform1i(this.terrainUniforms.uNoise, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.terrainVbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.terrainIbo);
    gl.enableVertexAttribArray(this.terrainAttribs.aPosition);
    gl.vertexAttribPointer(this.terrainAttribs.aPosition, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(this.terrainAttribs.aNormal);
    gl.vertexAttribPointer(this.terrainAttribs.aNormal, 3, gl.FLOAT, false, 28, 12);
    gl.enableVertexAttribArray(this.terrainAttribs.aForest);
    gl.vertexAttribPointer(this.terrainAttribs.aForest, 1, gl.FLOAT, false, 28, 24);
    gl.drawElements(gl.TRIANGLES, this.terrainCount, gl.UNSIGNED_SHORT, 0);
    gl.disableVertexAttribArray(this.terrainAttribs.aPosition);
    gl.disableVertexAttribArray(this.terrainAttribs.aNormal);
    gl.disableVertexAttribArray(this.terrainAttribs.aForest);

    // Pass 2: Stacked 3D volumetric fog layers (back-to-front, depth-tested against valley).
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(this.fogProgram);
    gl.uniformMatrix4fv(this.fogUniforms.uCamera, false, this.camera.matrix);
    gl.uniform3fv(this.fogUniforms.uSun, preset.sun);
    gl.uniform3fv(this.fogUniforms.uMistDark, preset.mistDark);
    gl.uniform3fv(this.fogUniforms.uMistMid, preset.mistMid);
    gl.uniform3fv(this.fogUniforms.uMistBright, preset.mistBright);
    gl.uniform3fv(this.fogUniforms.uRimGlow, preset.rimGlow);
    gl.uniform1f(this.fogUniforms.uTime, this.time);
    gl.uniform1f(this.fogUniforms.uDetail, this.low ? 0 : 1);
    gl.uniform1f(this.fogUniforms.uFogScale, param(this.tuning, 'fogScale', 1));
    gl.uniform1f(this.fogUniforms.uFogDensity, param(this.tuning, 'fogDensity', 1));
    gl.uniform1f(this.fogUniforms.uFogContrast, param(this.tuning, 'fogContrast', 1));
    gl.uniform1f(this.fogUniforms.uFogWarp, param(this.tuning, 'fogWarp', 3));
    gl.uniform1f(this.fogUniforms.uFogClearDepth, param(this.tuning, 'fogClearDepth', .85));
    gl.uniform1f(this.fogUniforms.uFogRimGlow, param(this.tuning, 'fogRimGlow', 1));

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fieldTex);
    gl.uniform1i(this.fogUniforms.uField, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.noiseTex);
    gl.uniform1i(this.fogUniforms.uNoise, 1);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.fogVbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.fogIbo);
    gl.enableVertexAttribArray(this.fogAttribs.aPosition);
    gl.vertexAttribPointer(this.fogAttribs.aPosition, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(this.fogAttribs.aFieldUv);
    gl.vertexAttribPointer(this.fogAttribs.aFieldUv, 2, gl.FLOAT, false, 20, 12);

    var layers = this.layers, spread = param(this.tuning, 'fogLayerSpread', 1);
    for (var i = 0; i < layers.length; i++) {
      gl.uniform1f(this.fogUniforms.uAltitude, layers[i].alt);
      gl.uniform1f(this.fogUniforms.uBaseY, 2.03 + (layers[i].y - 2.03) * spread);
      gl.uniform1f(this.fogUniforms.uLayerOpacity, layers[i].opacity);
      gl.drawElements(gl.TRIANGLES, this.fogCount, gl.UNSIGNED_SHORT, 0);
    }

    gl.disableVertexAttribArray(this.fogAttribs.aPosition);
    gl.disableVertexAttribArray(this.fogAttribs.aFieldUv);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    this.drawCalls = 1 + layers.length;
  };

  window.FogRenderer = Renderer;
}());
