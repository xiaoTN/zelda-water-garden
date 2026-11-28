(function () {
  'use strict';
  var grid = window.SandField;
  var vertexSource = [
    'attribute vec3 aPosition;',
    'attribute vec3 aNormal;',
    'attribute vec4 aSand;',
    'uniform mat4 uCamera;',
    'varying vec3 vPosition;',
    'varying vec3 vNormal;',
    'varying vec4 vSand;',
    'void main(){',
    '  vPosition = aPosition;',
    '  vNormal = aNormal;',
    '  vSand = aSand;',
    '  gl_Position = uCamera * vec4(aPosition, 1.);',
    '}'
  ].join('\n');
  var fragmentSource = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'uniform sampler2D uSand;',
    'uniform vec3 uSun;',
    'uniform vec3 uLightColor;',
    'uniform vec3 uShadowColor;',
    'uniform float uTime;',
    'uniform float uDetail;',
    'varying vec3 vPosition;',
    'varying vec3 vNormal;',
    'varying vec4 vSand;',
    'void main(){',
    '  vec2 world = vPosition.xz;',
    '  float flow = smoothstep(.0010, .014, vSand.x);',
    '  float front = smoothstep(.0010, .011, vSand.z);',
    '  vec2 uv = world * .42;',
    '  vec2 downhill = vNormal.xz / max(.26, length(vNormal.xz));',
    '  vec3 staticA = texture2D(uSand, uv).rgb;',
    '  vec3 staticGrain = staticA;',
    '  vec3 fineGrain = staticA;',
    '  if(uDetail > .5){',
    '    vec2 uvFine = vec2(world.x * .94 - world.y * .41, world.x * .41 + world.y * .94);',
    '    fineGrain = texture2D(uSand, uvFine).rgb;',
    '    staticGrain = mix(staticA, fineGrain, .28);',
    '  }',
    '  // Dual-phase cyclic advection moves grains smoothly downhill without UV shear.',
    '  float p0 = fract(uTime * .50);',
    '  float p1 = fract(uTime * .50 + .5);',
    '  float phaseBlend = abs(2. * p0 - 1.);',
    '  vec2 flowStep = downhill * .36;',
    '  vec3 slideA = texture2D(uSand, uv - flowStep * p0).rgb;',
    '  vec3 slideB = texture2D(uSand, uv - flowStep * p1).rgb;',
    '  vec3 slidingGrain = mix(slideA, slideB, phaseBlend);',
    '  vec3 grain = mix(staticGrain, slidingGrain, flow * .85);',
    '  vec3 normal = normalize(vNormal);',
    '  if(uDetail > .5){',
    '    vec2 bump = vec2(texture2D(uSand, uv + vec2(.003, 0.)).r - staticA.r,',
    '                     texture2D(uSand, uv + vec2(0., .003)).r - staticA.r);',
    '    normal = normalize(normal + vec3(bump.x, 0., bump.y) * (.44 - .26 * flow));',
    '  }',
    '  vec3 sunDir = normalize(uSun);',
    '  vec3 viewDir = normalize(vec3(0., 8.9, 7.1) - vPosition);',
    '  float sun = max(0., dot(normal, sunDir));',
    '  float wrapSun = clamp((dot(normal, sunDir) + .28) / 1.28, 0., 1.);',
    '  float graze = pow(1. - max(0., dot(normal, viewDir)), 2.2);',
    '  vec3 sand = mix(vec3(.86, .68, .47), grain * vec3(1.07, 1.07, 1.10), .52);',
    '  float patch = sin(world.x * .82 + sin(world.y * .48)) * sin(world.y * 1.18);',
    '  float hollow = smoothstep(.012, .095, -vSand.y);',
    '  float mound = smoothstep(.005, .035, vSand.y);',
    '  float lip = smoothstep(.004, .044, vSand.w) * smoothstep(.003, .022, abs(vSand.y) + vSand.x);',
    '  float contact = 1. - .09 * hollow - .22 * lip;',
    '  vec3 shadowFill = uShadowColor * (.56 + .28 * wrapSun + .14 * graze);',
    '  vec3 directSun = uLightColor * (.82 * sun + .08 * pow(sun, 2.5));',
    '  vec3 color = sand * (shadowFill + directSun + uLightColor * (.028 * patch)) * contact;',
    '  // Freshly exposed hollows sit slightly deeper; sliding sheets catch a soft silky sheen.',
    '  color *= mix(vec3(1.), vec3(.95, .91, .87), hollow * .48);',
    '  color *= mix(vec3(1.), vec3(1.03, 1.01, .98), mound * .45);',
    '  vec3 halfVec = normalize(sunDir + viewDir);',
    '  float silk = pow(max(0., dot(normal, halfVec)), 16.) * (.05 + .11 * flow + .04 * front);',
    '  float movingGrains = slidingGrain.r - staticGrain.r;',
    '  vec2 crossAxis = vec2(-downhill.y, downhill.x);',
    '  float streaks = sin(dot(world, crossAxis) * 18. + slidingGrain.g * 4.2) * .5 + .5;',
    '  color *= mix(vec3(1.), vec3(.96, .93, .89), flow * .55);',
    '  color += uLightColor * (sand * (flow * movingGrains * .30 + front * (.038 + .026 * streaks)) + silk * vec3(1., .96, .89));',
    '  if(uDetail > .5){',
    '    float grainPeak = smoothstep(.64, .88, fineGrain.r * .6 + grain.g * .4);',
    '    float glint = grainPeak * pow(max(0., dot(normal, halfVec)), 22.) * (.12 + .18 * sun) * (1. - .35 * flow);',
    '    color += uLightColor * glint * .48;',
    '  }',
    '  float farFade = smoothstep(-2.4, -8.5, world.y);',
    '  color = mix(color, color * .93 + uShadowColor * .07, farFade * .38);',
    '  gl_FragColor = vec4(color, 1.);',
    '}'
  ].join('\n');
  var lighting = [
    { sun: [-.64, .64, -.42], color: [1.26, 1.18, 1.04], shadow: [.84, .69, .54] },
    { sun: [-.80, .46, -.38], color: [1.34, .95, .69], shadow: [.72, .48, .46] },
    { sun: [.46, .66, -.59], color: [.78, .90, 1.16], shadow: [.40, .48, .66] }
  ];

  function linkProgram(gl) {
    var shaders = [], program = gl.createProgram();
    try {
      [vertexSource, fragmentSource].forEach(function (source, index) {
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

  function Renderer(canvas, onContextChange) {
    this.canvas = canvas;
    this.field = new grid.Field();
    this.gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: true });
    this.lost = false;
    this.ready = false;
    this.low = false;
    this.width = 1;
    this.height = 1;
    this.drawCalls = 0;
    var self = this;
    canvas.addEventListener('webglcontextlost', function (event) {
      event.preventDefault();
      self.lost = true;
      self.textureReady = false;
      onContextChange();
    });
    canvas.addEventListener('webglcontextrestored', function () {
      self.lost = false;
      self.init();
      self.resize(self.width, self.height, true);
      onContextChange();
    });
    this.image = new Image();
    this.image.onload = function () { self.uploadTexture(); };
    this.init();
    if (this.gl) this.image.src = window.SandTexture;
  }

  Renderer.prototype.init = function () {
    var gl = this.gl;
    if (!gl) return;
    this.ready = false;
    this.textureReady = false;
    var program, vertexBuffer, indexBuffer, texture;
    try {
      program = linkProgram(gl);
      vertexBuffer = gl.createBuffer();
      indexBuffer = gl.createBuffer();
      texture = gl.createTexture();
      if (!vertexBuffer || !indexBuffer || !texture) throw new Error('3D sand resources unavailable');
      this.program = program;
      this.vertexBuffer = vertexBuffer;
      this.indexBuffer = indexBuffer;
      this.texture = texture;
      this.attributes = {};
      this.uniforms = {};
      ['aPosition', 'aNormal', 'aSand'].forEach(function (name) {
        this.attributes[name] = gl.getAttribLocation(program, name);
      }, this);
      ['uCamera', 'uSand', 'uSun', 'uLightColor', 'uShadowColor', 'uTime', 'uDetail'].forEach(function (name) {
        this.uniforms[name] = gl.getUniformLocation(program, name);
      }, this);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([174, 128, 77]));
      gl.generateMipmap(gl.TEXTURE_2D);
      this.stride = 0;
      this.ready = true;
      this.uploadTexture();
    } catch (error) {
      gl.deleteProgram(program);
      gl.deleteBuffer(vertexBuffer);
      gl.deleteBuffer(indexBuffer);
      gl.deleteTexture(texture);
      this.ready = false;
      this.error = error.message;
    }
  };

  Renderer.prototype.uploadTexture = function () {
    if (!this.available() || !this.image.naturalWidth) return;
    var gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, this.image);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.textureReady = true;
    this.lastLight = -1;
  };

  Renderer.prototype.available = function () { return this.ready && !this.lost; };

  Renderer.prototype.resize = function (width, height, low) {
    this.width = width;
    this.height = height;
    if (!this.available()) return;
    this.low = this.low || low;
    var size = window.WaterCore.bufferSize(width, height, window.devicePixelRatio, this.low);
    this.canvas.width = size.width;
    this.canvas.height = size.height;
    var aspect = width / height, fov = 43;
    if (aspect > 2.1) fov = 360 / Math.PI * Math.atan(Math.tan(43 * Math.PI / 360) * 2.1 / aspect);
    this.camera = new window.Nature3D.Camera(aspect, [0, 8.9, 7.1], [0, 1.05, .0], fov);
    this.lastLight = -1;
    var stride = this.low ? 2 : 1;
    if (stride === this.stride) return;
    this.stride = stride;
    var cols = (grid.columns - 1) / stride + 1, rows = (grid.rows - 1) / stride + 1;
    this.vertices = new Float32Array(cols * rows * 10);
    var indices = new Uint16Array((cols - 1) * (rows - 1) * 6), offset = 0;
    for (var row = 0; row < rows - 1; row++) {
      for (var col = 0; col < cols - 1; col++) {
        var i = row * cols + col;
        indices[offset++] = i;
        indices[offset++] = i + cols;
        indices[offset++] = i + 1;
        indices[offset++] = i + 1;
        indices[offset++] = i + cols;
        indices[offset++] = i + cols + 1;
      }
    }
    this.count = indices.length;
    this.gl.bindBuffer(this.gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
    this.gl.bufferData(this.gl.ELEMENT_ARRAY_BUFFER, indices, this.gl.STATIC_DRAW);
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.vertexBuffer);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, this.vertices.byteLength, this.gl.DYNAMIC_DRAW);
    this.meshRevision = -1;
  };

  Renderer.prototype.pick = function (u, v) {
    if (!this.available() || !this.camera || u < 0 || u > 1 || v < 0 || v > 1) return null;
    var self = this;
    return window.Nature3D.intersect(this.camera, u, v, function (x, z) {
      return self.field.height(x, z, self.stride);
    });
  };

  Renderer.prototype.uploadMesh = function () {
    var field = this.field, stride = this.stride, columns = grid.columns, rows = grid.rows;
    var surface = field.surface, mobile = field.mobile, vertices = this.vertices, offset = 0;
    for (var row = 0; row < rows; row += stride) {
      var rowOff = row * columns;
      var north = Math.max(0, row - stride) * columns, south = Math.min(rows - 1, row + stride) * columns;
      var spanZ = (Math.min(rows - 1, row + stride) - Math.max(0, row - stride)) * grid.spacing;
      for (var col = 0; col < columns; col += stride) {
        var i = rowOff + col;
        var west = Math.max(0, col - stride), east = Math.min(columns - 1, col + stride);
        var spanX = (east - west) * grid.spacing;
        var nw = surface[north + west], n = surface[north + col], ne = surface[north + east];
        var w = surface[rowOff + west], c = surface[i], e = surface[rowOff + east];
        var sw = surface[south + west], s = surface[south + col], se = surface[south + east];
        vertices[offset++] = grid.minX + col * grid.spacing;
        vertices[offset++] = c;
        vertices[offset++] = grid.minZ + row * grid.spacing;
        var slopeX = ((nw + 2 * w + sw) - (ne + 2 * e + se)) / (4 * spanX);
        var slopeZ = ((nw + 2 * n + ne) - (sw + 2 * s + se)) / (4 * spanZ);
        vertices[offset++] = slopeX;
        vertices[offset++] = 1;
        vertices[offset++] = slopeZ;
        vertices[offset++] = mobile[i] * .62 + field.transport[i] * 2.4;
        vertices[offset++] = field.bed[i];
        var grad = Math.hypot(slopeX, slopeZ) || 1;
        var mNW = mobile[north + west], mN = mobile[north + col], mNE = mobile[north + east];
        var mW = mobile[rowOff + west], mE = mobile[rowOff + east];
        var mSW = mobile[south + west], mS = mobile[south + col], mSE = mobile[south + east];
        var dmX = ((mNW + 2 * mW + mSW) - (mNE + 2 * mE + mSE)) * .125;
        var dmZ = ((mNW + 2 * mN + mNE) - (mSW + 2 * mS + mSE)) * .125;
        vertices[offset++] = Math.max(0, (slopeX * dmX + slopeZ * dmZ) / grad) / stride;
        var shoulders = (2 * (w + e + n + s) + nw + ne + sw + se) / 12;
        vertices[offset++] = Math.max(0, shoulders - c) / stride;
      }
    }
    var gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vertexBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices);
    this.meshRevision = field.revision;
  };

  Renderer.prototype.draw = function (light, reduced) {
    if (!this.available() || !this.camera) return;
    var changed = this.meshRevision !== this.field.revision;
    if (!changed && light === this.lastLight) return;
    if (changed) this.uploadMesh();
    var gl = this.gl, uniforms = this.uniforms;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(.62, .42, .25, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(uniforms.uCamera, false, this.camera.matrix);
    gl.uniform3fv(uniforms.uSun, lighting[light].sun);
    gl.uniform3fv(uniforms.uLightColor, lighting[light].color);
    gl.uniform3fv(uniforms.uShadowColor, lighting[light].shadow);
    gl.uniform1f(uniforms.uTime, reduced ? 0 : (this.field.steps / 60) % 100);
    gl.uniform1f(uniforms.uDetail, this.low ? 0 : 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.uniform1i(uniforms.uSand, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vertexBuffer);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
    var attributes = this.attributes;
    gl.enableVertexAttribArray(attributes.aPosition);
    gl.vertexAttribPointer(attributes.aPosition, 3, gl.FLOAT, false, 40, 0);
    gl.enableVertexAttribArray(attributes.aNormal);
    gl.vertexAttribPointer(attributes.aNormal, 3, gl.FLOAT, false, 40, 12);
    gl.enableVertexAttribArray(attributes.aSand);
    gl.vertexAttribPointer(attributes.aSand, 4, gl.FLOAT, false, 40, 24);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    this.drawCalls++;
    this.lastLight = light;
  };

  window.SandRenderer = Renderer;
}());
