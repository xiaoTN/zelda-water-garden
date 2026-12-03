(function () {
  'use strict';
  var core = window.WaterCore, garden = document.getElementById('garden'), canvas = document.getElementById('water');
  var fallback = document.getElementById('fallback'), overlay = document.getElementById('life'), ctx = overlay.getContext('2d');
  var fctx = fallback.getContext('2d'), hint = document.getElementById('hint'), cursor = document.getElementById('cursor');
  var renderer = null, scene, field, width = 1, height = 1, mode = 'touch', light = 0, rain = false;
  var leaves = [], drops = [], rings = [], dust = [], fingers = {}, reduced = false;
  var weather = new window.WaterWeather.System(), weatherAudio = null, strokeAudio = null, tapAudio = null, stoneAudio = null, rippleAudio = null, rollAudio = null;
  var terrainLoops = {}, terrainHits = {};
  var rainOptions = document.getElementById('rain-options'), rainButtons = document.querySelectorAll('[data-rain]');
  var fishSchool = new window.WaterFish.System();
  var stoneDrops = new window.WaterStones.System(), fallbackTerrain = null, fallbackBed = null, stoneBedDirty = false;
  var now = 0, lastFrame = 0, lastRender = 0, accumulator = 0, frameId = 0, lostCount = 0, fallbackMode = false;
  var waterStatus = '';
  var slowFrames = 0, frameSamples = 0, frameTotal = 0, quality = 'normal', resized = false;
  var audio = null, master = null, sceneAudio = null, music = null, audioLast = 0, audioNodes = [], noticeTimer = 0;
  var pageInactive = false;
  var hints = { touch: '轻触起涟漪 · 滑动拨水 · 长按蓄波', leaf: '轻放一片叶 · 拨水送它远行', boat: '轻放纸船 · 拖动随行 · 轻甩送它远去', stone: '轻点落石，让涟漪慢慢散开', feed: '轻点撒一把鱼食 · 滑动沿水面播撒，看锦鲤游来觅食' };
  var sceneKind = 'water', natureCanvas = document.getElementById('nature');
  var sandCanvas = document.getElementById('sand'), sandRenderer = null;
  var fogCanvas = document.getElementById('fog'), fogRenderer = null, mistAudio = null;
  var tuning = new window.GardenTuning.Settings(), developer = window.GardenDeveloper.prepare(tuning);
  var boats = new window.WaterBoats.System(tuning.values);
  var snow = new window.GardenNature.Snow(tuning.values);
  var natureRenderer = new window.NatureRenderer(natureCanvas, snow);
  var natureModes = { snow: 0 }, natureWeather = { snow: true };
  var snowHints = ['滑动留痕 · 长按轻压新雪', '轻点留下脚印 · 拖动串起足迹', '滑动雪面，从小滚大 · 快速甩动，让雪球滚远', '拖动宽铲推开积雪 · 前方与两侧自然堆起雪墙'];
  if (window.matchMedia) reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var sceneTransition = new window.SceneTransition(sceneKind, reduced), sceneVeil = document.getElementById('scene-veil');
  var devPanel = null;
  function applyTuning() {
    sceneTransition.cover = tuning.values.sceneDuration * (reduced ? .10/.84 : 1/3);
    sceneTransition.reveal = tuning.values.sceneDuration * (reduced ? .16/.84 : 2/3);
    if (sceneKind === 'fog' && fogRenderer && fogRenderer.available()) fogRenderer.draw(light, reduced);
  }
  applyTuning();
  if (developer) {
    devPanel = window.GardenDeveloper.mount(tuning, applyTuning);
    if (devPanel) devPanel.setScene(sceneKind);
  }
  function inputTime() { return window.performance && window.performance.now ? window.performance.now()/1000 : Date.now()/1000; }
  function gestureTime(event) {
    var stamp=event && event.timeStamp;
    if(typeof stamp!=='number' || !isFinite(stamp) || stamp<=0)return inputTime();
    return stamp>1e10 ? inputTime()+(stamp-Date.now())/1000 : stamp/1000;
  }
  function notice(text) {
    var element = document.getElementById('notice'); element.textContent = text; element.classList.add('show');
    clearTimeout(noticeTimer); noticeTimer = setTimeout(function () { element.classList.remove('show'); }, 2400);
  }
  function initAudio() {
    if (audio && audio.state === 'closed') releaseAudio();
    if (audio) { prepareTerrainAudio(); resumeAudio(audio); return true; }
    var Constructor = window.AudioContext || window.webkitAudioContext;
    if (!Constructor) { notice('这里暂时无法播放声音，仍可继续体验'); return false; }
    try {
      audio = new Constructor(); master = audio.createGain(); master.gain.value = .38; master.connect(audio.destination);
      sceneAudio = new window.WaterSound.SceneMixer(audio, master); sceneAudio.select(sceneKind);
      music = new window.WaterSound.Music(audio, master, window.GardenMusicAssets); music.select('water');
      var waterOutput = sceneAudio.output('water');
      weatherAudio = new window.WaterWeather.Audio(audio, waterOutput);
      strokeAudio = new window.WaterSound.Stroke(audio, waterOutput, window.WaterSwipeAsset);
      tapAudio = new window.WaterSound.Tap(audio, waterOutput, window.WaterTapAsset);
      stoneAudio = new window.WaterSound.OneShot(audio, waterOutput, window.StoneImpactAsset);
      rippleAudio = new window.WaterSound.Ripple(audio, waterOutput, window.WaterRipplesAsset);
      prepareTerrainAudio();
      weatherAudio.setLevel(sceneKind === 'water' ? weather.level : 0);
      var context=audio;
      context.onstatechange=function(){
        if(context!==audio||context.state==='closed')return;
        if(audioActive())resumeAudio(context);
        else if(context.state==='running')suspendAudio(context);
      };
      resumeAudio(context);
      return true;
    } catch (error) { releaseAudio(); notice('这里暂时无法播放声音，仍可继续体验'); return false; }
  }
  function audioActive() { return !document.hidden && !pageInactive; }
  function restoreAudio() {
    if(!audioActive()||!audio||audio.state!=='running')return;
    if(sceneAudio)sceneAudio.select(sceneKind);
    if(weatherAudio)weatherAudio.setLevel(sceneKind==='water'?weather.level:0);
    if(music)music.select('water');
  }
  function prepareTerrainAudio() {
    var samples = window.TerrainAudioAssets, sound = window.WaterSound;
    if (sceneKind === 'snow' && !rollAudio) {
      var snowOutput = sceneAudio.output('snow');
      rollAudio = new sound.Rolling(audio, snowOutput, window.SnowballRollAsset);
      terrainLoops.snowBrush = new sound.Rolling(audio, snowOutput, samples['snow-brush']);
      terrainHits.snowStep = new sound.OneShot(audio, snowOutput, samples['snow-step']);
    } else if (sceneKind === 'sand' && !terrainLoops.sandFlow) {
      var sandOutput = sceneAudio.output('sand');
      terrainLoops.sandBrush = new sound.Rolling(audio, sandOutput, samples['sand-brush']);
      terrainLoops.sandFlow = new sound.Rolling(audio, sandOutput, samples['sand-flow']);
      terrainHits.sandTap = new sound.OneShot(audio, sandOutput, samples['sand-tap']);
    } else if (sceneKind === 'fog' && !mistAudio) {
      mistAudio = new sound.Mist(audio, sceneAudio.output('fog'));
    }
  }
  function stopTerrainAudio(immediate) {
    if (rollAudio) rollAudio.stop(immediate);
    if (mistAudio) mistAudio.stop(immediate);
    for (var name in terrainLoops) terrainLoops[name].stop(immediate);
    for (var hit in terrainHits) {
      if (immediate) terrainHits[hit].stop();
      else terrainHits[hit].fadeOut();
    }
  }
  function resumeAudio(context) {
    if(!audioActive()||context!==audio||context.state==='closed')return;
    if(context.state==='running'){restoreAudio();return;}
    // Retry interrupted as well as suspended contexts, including within a new gesture.
    try{context.resume().then(function(){
      if(context!==audio)return;
      if(audioActive())restoreAudio();else suspendAudio(context);
    }).catch(function(){});}catch(error){}
  }
  function suspendAudio(context) {
    if(!context||context.state==='closed')return;
    try{context.suspend().then(function(){
      // A late background suspend must not silence a page that has already returned.
      if(context===audio&&audioActive())resumeAudio(context);
    }).catch(function(){});}catch(error){}
  }
  function releaseAudio() {
    var old=audio;if(old)old.onstatechange=null;
    stopAudio(true);if(music)music.stop();
    if(sceneAudio)for(var kind in sceneAudio.buses)sceneAudio.buses[kind].disconnect();
    if(master)master.disconnect();
    audio=null;master=null;sceneAudio=null;music=null;
    weatherAudio=null;strokeAudio=null;tapAudio=null;stoneAudio=null;rippleAudio=null;rollAudio=null;mistAudio=null;
    terrainLoops={};terrainHits={};
    if(old&&old.state!=='closed')try{old.close().catch(function(){});}catch(error){}
  }
  function unlockAudio() { if (audioActive() && (!audio || audio.state !== 'running')) initAudio(); }
  // Initialize within the first user gesture, including toolbar and keyboard use.
  document.addEventListener(window.PointerEvent ? 'pointerdown' : 'mousedown', unlockAudio, true);
  if (!window.PointerEvent) document.addEventListener('touchstart', unlockAudio, { capture: true, passive: true });
  document.addEventListener('keydown', function(event) { if (event.key === ' ' || event.key === 'Enter') unlockAudio(); }, true);
  function sound(strength, deep) {
    if (!audio || audio.state !== 'running' || now - audioLast < .09 || audioNodes.length >= 8) return;
    audioLast = now;
    var length = Math.floor(audio.sampleRate * .22), buffer = audio.createBuffer(1, length, audio.sampleRate), values = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) values[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2);
    var noise = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain(), t = audio.currentTime;
    noise.buffer = buffer; filter.type = 'lowpass'; filter.frequency.setValueAtTime(deep ? 1200 : 2600, t); filter.frequency.exponentialRampToValueAtTime(180, t + .22);
    gain.gain.setValueAtTime(Math.min(.25, .05 + strength * .15), t); gain.gain.exponentialRampToValueAtTime(.001, t + .22);
    var output=sceneAudio.output(sceneKind);
    noise.connect(filter); filter.connect(gain); gain.connect(output); noise.start(t); noise.stop(t + .23);
    var osc = audio.createOscillator(), tone = audio.createGain(); osc.type = 'sine';
    osc.frequency.setValueAtTime(deep ? 310 : 650 + Math.random() * 180, t); osc.frequency.exponentialRampToValueAtTime(100, t + .16);
    tone.gain.setValueAtTime(.03 + Math.min(strength, 1) * .08, t); tone.gain.exponentialRampToValueAtTime(.001, t + .18);
    osc.connect(tone); tone.connect(output); osc.start(t); osc.stop(t + .2);
    var node = { noise: noise, filter: filter, gain: gain, osc: osc, tone: tone, end: t+.23, scene: sceneKind, fading: false }; audioNodes.push(node);
    noise.onended = function () { releaseSound(node); };
  }
  function releaseSound(node) {
    node.noise.onended=null;node.noise.disconnect();node.filter.disconnect();node.gain.disconnect();node.osc.disconnect();node.tone.disconnect();
    var index=audioNodes.indexOf(node);if(index!==-1)audioNodes.splice(index,1);
  }
  function stopAudio(immediate) {
    weather.cancelThunder();
    if (weatherAudio) weatherAudio.stop(immediate);
    if (strokeAudio) strokeAudio.stop(immediate);
    if (tapAudio) { if(immediate)tapAudio.stop();else tapAudio.fadeOut(); }
    if (stoneAudio) { if(immediate)stoneAudio.stop();else stoneAudio.fadeOut(); }
    if (rippleAudio) rippleAudio.stop(immediate);
    stopTerrainAudio(immediate);
    for (var i = audioNodes.length-1; i >= 0; i--) {
      var node=audioNodes[i];
      try {
        if(immediate){node.noise.stop();node.osc.stop();releaseSound(node);}
        else if(!node.fading){
          node.fading=true;window.WaterSound.fadeParameter(audio,node.gain.gain,.035);window.WaterSound.fadeParameter(audio,node.tone.gain,.035);
          var end=Math.min(node.end,audio.currentTime+.18);node.noise.stop(end);node.osc.stop(Math.min(node.end-.03,end));
        }
      } catch (error) {}
    }
  }
  function fallbackOn(message) {
    if (renderer) renderer.destroy(); renderer = null; fallbackMode = true; quality = 'unavailable';
    canvas.style.display = 'none'; fallback.style.display = 'none';
    waterStatus = message || '3D 场景初始化失败，请刷新重试。';
    if (field) {
      scene = window.WaterScene.create(field.aspect, true);
      prepareFallbackStones();
    }
    fallback.removeAttribute('aria-hidden'); fallback.setAttribute('aria-label', '交互水池，轻点起涟漪，滑动拨水'); fallback.setAttribute('tabindex', '0');
    syncSurfaces();
    if (message) notice(message);
  }
  function resizeWaterOverlay() {
    var size = core.bufferSize(width, height, window.devicePixelRatio, quality !== 'normal');
    overlay.width = size.width; overlay.height = size.height; fallback.width = size.width; fallback.height = size.height;
    ctx.setTransform(size.scale, 0, 0, size.scale, 0, 0); fctx.setTransform(size.scale, 0, 0, size.scale, 0, 0);
  }
  function resize() {
    width = Math.max(1, garden.clientWidth); height = Math.max(1, window.innerHeight);
    garden.style.setProperty('--app-height', height + 'px');
    resizeWaterOverlay();
    natureRenderer.resize(width, height, quality !== 'normal');
    if (sandRenderer) sandRenderer.resize(width, height, quality !== 'normal');
    if (fogRenderer) fogRenderer.resize(width, height, quality !== 'normal');
    if (renderer) renderer.destroy(); renderer = null;
    var aspect = width / height, nx = aspect >= 1 ? 192 : Math.max(64, Math.round(192 * aspect)), ny = aspect >= 1 ? Math.max(64, Math.round(192 / aspect)) : 192;
    field = new core.WaveField(nx, ny, aspect); scene = window.WaterScene.create(aspect, fallbackMode);
    fishSchool.attach(aspect);
    if (!fallbackMode) {
      try { renderer = new window.WaterRenderer(canvas, scene, field); renderer.dropSystem = stoneDrops; renderer.fishSystem = fishSchool; renderer.boatSystem=boats; renderer.low = quality === 'low'; renderer.resize(width, height); }
      catch (error) { fallbackOn('3D 水面初始化失败，请刷新重试。'); }
    }
    if(!field.bathymetry)prepareFallbackStones();
    boats.attach(aspect,field,function(u,v){return stoneDrops.blocks(u,v) || !!(renderer && renderer.terrain.blocks(u,v));});
    fingers = {}; leaves.length = 0; drops.length = 0; rings.length = 0;
    if (strokeAudio) strokeAudio.stop();
    if (rippleAudio) rippleAudio.stop();
    stopTerrainAudio();
    // Three small existing leaves make the pool feel alive before the first touch.
    addLeaf(.22, .48); addLeaf(.76, .56); addLeaf(.70, .29);
    dust.length = 0;
    var random = core.seededRandom(93412);
    for (var i = 0; i < 24; i++) dust.push({ u: random(), v: random(), phase: random() * 6.28, size: .5 + random() * 1.2 });
    accumulator = 0; lastFrame = 0; lastRender = 0; slowFrames = 0; frameSamples = 0; frameTotal = 0; resized = false;
    syncSurfaces();
  }
  function prepareFallbackStones() {
    fallbackTerrain=window.WaterTerrain.create(field.aspect,true);fallbackBed=window.WaterTerrain.bathymetry(fallbackTerrain,field.aspect,true);
    stoneDrops.attach(field.aspect,fallbackBed,fallbackTerrain);refreshStoneBed();
  }
  function refreshStoneBed() {
    if(renderer){renderer.refreshDrops();return;}
    var extra=stoneDrops.geometry(true),bed=fallbackBed;
    if(extra.length){var all=new Float32Array(fallbackTerrain.stones.length+extra.length);all.set(fallbackTerrain.stones);all.set(extra,fallbackTerrain.stones.length);bed=window.WaterTerrain.bathymetry({ground:fallbackTerrain.ground,stones:all},field.aspect,true);}
    field.setBathymetry(bed);
  }
  function stoneEvent(event,stone) {
    stoneBedDirty=true;
    if(event!=='impact')return;
    field.stoneImpact(stone.u,stone.v,stone.radius);
    fishSchool.scare(stone.u,stone.v,1.5);
    if (sceneTransition.phase !== 'idle') return;
    if (!stoneAudio || !stoneAudio.play(.9)) sound(.9,true);
  }
  function addLeaf(u, v, playerCreated) {
    if (core.shore(u, v) > -.06) return;
    if (leaves.length >= 18) leaves.shift();
    leaves.push({ u: u, v: v, vx: 0, vy: 0, angle: Math.random() * 6.28, turn: (Math.random() - .5) * .6, size: 10 + Math.random() * 5, hue: Math.random(), playerCreated: !!playerCreated });
  }
  function addRing(u, v, strength) {
    if (rings.length >= 48) rings.shift();
    rings.push({ u: u, v: v, born: now, strength: strength });
  }
  function splash(u, v, strength, noSpray, noRing) {
    if (core.shore(u, v) >= -.015) return false;
    if (!field.disturb(u, v, strength, .015 + strength * .013)) return false;
    if (!noRing) addRing(u, v, strength);
    var count = reduced || noSpray ? 0 : Math.floor((quality === 'normal' ? 20 : 9) * strength), limit = quality === 'normal' ? 150 : 60;
    for (var i = 0; i < count && drops.length < limit; i++) {
      var a = Math.random() * Math.PI * 2, speed = 15 + Math.random() * strength * 90;
      drops.push({ u: u, v: v, x: 0, y: 0, z: 0, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed * .55, vz: 45 + Math.random() * 90 * strength, born: now, life: .35 + Math.random() * .4, size: .7 + Math.random() * strength * 1.2 });
    }
    return true;
  }
  function point(x, y) { return { u: x / width, v: y / height }; }
  function waterPoint(p) {
    var hit=boats.surface(p.u,p.v);
    // Edge rays may meet the overscan; the simulation samples its nearest cell.
    return {u:core.clamp(hit.u,0,1),v:core.clamp(hit.v,0,1)};
  }
  function swipeRipple(f, p, distance) {
    f.rippleDistance += distance;
    if (f.rippleDistance >= 10 && now - f.last > .12) {
      splash(p.u,p.v,.15,true,true); f.rippleDistance %= 10; f.last = now;
    }
  }
  function pruneObjectPointers() {
    for(var id in fingers){var f=fingers[id];if(f.boat&&boats.items.indexOf(f.boat)<0||f.ball&&snow.balls.indexOf(f.ball)<0)delete fingers[id];}
  }
  function begin(id, x, y, time) {
    if (sceneTransition.phase !== 'idle') return;
    var p = point(x, y);
    if (core.shore(p.u, p.v) > 0) return;
    if(sceneKind==='water'&&!renderer)return;
    if (sceneKind === 'sand') {
      var hit = sandRenderer.pick(p.u, p.v);
      if (!hit) return;
      initAudio();
      if (sandRenderer.field.brush(hit[0], hit[2], 1) && terrainHits.sandTap) terrainHits.sandTap.play(.65);
      fingers[id] = { sand: hit, screenX: x, screenY: y, movedAt: time === undefined ? inputTime() : time };
      return;
    }
    if (sceneKind === 'fog') {
      var fogHit = fogRenderer && fogRenderer.pick(p.u, p.v);
      if (!fogHit) return;
      initAudio();
      garden.classList.add('touched');
      fogRenderer.field.tap(fogHit[0], fogHit[2], .9);
      fingers[id] = { fog: fogHit, screenX: x, screenY: y, movedAt: time === undefined ? inputTime() : time, vx: 0, vz: 0, travel: 0 };
      return;
    }
    if (sceneKind !== 'water') { if(!natureRenderer.available())return; p=natureRenderer.surface.point(p.u,p.v,true); if(p)beginNature(id, p, x, y, time); return; }
    var boat=boats.pick(p.u,p.v,true),surface=boats.surface(p.u,p.v),gesture=time===undefined?inputTime():time;
    if(boat && boat.held)return;
    if(boat || mode==='boat'){
      if(!boat){boat=boats.add(surface.u,surface.v);if(!boat)return;pruneObjectPointers();splash(boat.u,boat.v,.12,true,true);}
      initAudio();garden.classList.add('touched');boat.vx=0;boat.vz=0;boat.flowX=0;boat.flowZ=0;boat.held=true;
      fingers[id]={boat:boat,u:boat.u,v:boat.v,screenX:x,screenY:y,gestureU:p.u,gestureV:p.v,offsetU:boat.u-surface.u,offsetV:boat.v-surface.v,movedAt:gesture,fling:new window.GardenNature.Fling(p.u,p.v,gesture,boats.aspect,2*boats.aspect,1/.4330127)};
      return;
    }
    if(mode!=='stone'&&stoneDrops.blocks(p.u,p.v))return;
    if (mode!=='stone' && renderer && renderer.terrain.blocks(p.u, p.v)) return;
    p=waterPoint(p);
    if (core.shore(p.u, p.v) >= -.025) return;
    garden.classList.add('touched');
    initAudio();
    if(mode==='stone'){
      if(stoneDrops.add(p.u,p.v)){stoneBedDirty=true;fishSchool.scare(p.u,p.v,.9);}
      return;
    }
    fingers[id] = { u: p.u, v: p.v, startU: p.u, startV: p.v, born: now, last: now, movedAt: now, rippleDistance: 0, feedDistance: 0, travel: 0, charged: false };
    if (mode === 'feed') {
      if (fishSchool.feed(p.u, p.v, 5) && (!tapAudio || !tapAudio.play(.26))) sound(.18, false);
    } else {
      fishSchool.scare(p.u,p.v,.65);
      if (mode === 'leaf') { addLeaf(p.u, p.v, true); splash(p.u, p.v, .10, true, true); }
      else { splash(p.u, p.v, .32, true, true); }
    }
  }
  function move(id, x, y, time) {
    var f = fingers[id]; if (!f) return;
    if (f.sand) {
      var distanceOnScreen = Math.hypot(x - f.screenX, y - f.screenY);
      if (distanceOnScreen < 1) return;
      var hit = sandRenderer.pick(x / width, y / height);
      var movedAt = time === undefined ? inputTime() : time;
      if (hit && sandRenderer.field.stroke(f.sand, hit) && terrainLoops.sandBrush) {
        terrainLoops.sandBrush.stroke(distanceOnScreen / Math.min(width, height) / Math.max(.016, movedAt - f.movedAt));
      }
      f.screenX = x; f.screenY = y;
      f.movedAt = movedAt;
      if (hit) f.sand = hit;
      return;
    }
    if (f.fog) {
      var fogScreenDist = Math.hypot(x - f.screenX, y - f.screenY);
      if (fogScreenDist < 1) return;
      var fogNext = fogRenderer && fogRenderer.pick(x / width, y / height);
      var fogMovedAt = time === undefined ? inputTime() : time;
      var fogDt = Math.max(.008, Math.min(.08, fogMovedAt - f.movedAt));
      if (fogNext) {
        fogRenderer.field.stroke(f.fog, fogNext, fogDt);
        var instVx = (fogNext[0] - f.fog[0]) / fogDt;
        var instVz = (fogNext[2] - f.fog[2]) / fogDt;
        f.vx = f.vx * .42 + instVx * .58;
        f.vz = f.vz * .42 + instVz * .58;
        f.travel += Math.hypot(fogNext[0] - f.fog[0], fogNext[2] - f.fog[2]);
        f.fog = fogNext;
      }
      f.screenX = x; f.screenY = y;
      f.movedAt = fogMovedAt;
      return;
    }
    var p = point(x, y), dx = (p.u - f.u) * width, dy = (p.v - f.v) * height, distance = Math.sqrt(dx * dx + dy * dy);
    if (sceneKind !== 'water') {
      if(!natureRenderer.available())return;
      if(Math.hypot(x-f.screenX,y-f.screenY)<1)return;
      p = (!f.ball && natureModes[sceneKind] === 3)
        ? natureRenderer.surface.basePoint(p.u, p.v)
        : natureRenderer.surface.point(p.u, p.v, false);
      if(!p)return;
      f.screenX=x;f.screenY=y;distance=Math.hypot((p.u-f.u)*width,(p.v-f.v)*height);moveNature(f,p,distance,time);return;
    }
    if(f.boat){
      if(Math.hypot(x-f.screenX,y-f.screenY)<.6)return;
      // Project gesture direction onto the camera's water plane; bobbing must not steer the bow.
      var pointerX=x-f.screenX,pointerY=y-f.screenY,heading=Math.atan2(-pointerY/.4330127,pointerX*2);
      var surface=boats.surface(p.u,p.v),gesture=time===undefined?inputTime():time,oldU=f.boat.u,oldV=f.boat.v,targetU=surface.u+f.offsetU,targetV=surface.v+f.offsetV;
      var requested=Math.hypot((targetU-oldU)*2*boats.aspect,(targetV-oldV)/.4330127),moved=boats.drag(f.boat,targetU,targetV,heading),fraction=requested>.00001?Math.min(1,moved/requested):0;
      f.gestureU+=pointerX/width*fraction;f.gestureV+=pointerY/height*fraction;f.screenX=x;f.screenY=y;
      f.fling.sample(f.gestureU,f.gestureV,gesture);
      if(moved>.0001){field.stroke(oldU,oldV,f.boat.u,f.boat.v,.06);fishSchool.scare(f.boat.u,f.boat.v,.4);if(strokeAudio)strokeAudio.stroke(moved/Math.max(.016,gesture-f.movedAt));}
      f.u=f.boat.u;f.v=f.boat.v;f.movedAt=gesture;return;
    }
    if (stoneDrops.blocks(p.u,p.v) || (renderer && renderer.terrain.blocks(p.u, p.v))) { p=waterPoint(p);f.u=p.u;f.v=p.v;return; }
    p=waterPoint(p);dx=(p.u-f.u)*width;dy=(p.v-f.v)*height;distance=Math.sqrt(dx*dx+dy*dy);
    f.travel += distance;
    if (core.shore(p.u, p.v) < -.02) {
      if (mode === 'feed') {
        f.feedDistance += distance;
        if (f.feedDistance >= 36) {
          fishSchool.feed(p.u, p.v, 2);
          f.feedDistance %= 36;
        }
      } else {
        fishSchool.scare(p.u,p.v,Math.min(1,.35+distance/65),f.u,f.v);
        field.stroke(f.u, f.v, p.u, p.v, Math.min(.17, .035 + distance * .002) * tuning.values.waterStroke);
        if (strokeAudio && distance > .5) strokeAudio.stroke(distance / Math.min(width, height) / Math.max(.016, now - f.movedAt));
        pushFloaters(p.u, p.v, dx / width, dy / height);
        swipeRipple(f, p, distance);
      }
    } else { f.rippleDistance = 0; }
    f.u = p.u; f.v = p.v; f.movedAt = now;
  }
  function end(id, cancelled, time) {
    var f = fingers[id]; if (!f) return;
    if (f.sand) {
      delete fingers[id];
      if (terrainLoops.sandBrush && !Object.keys(fingers).length) terrainLoops.sandBrush.release();
      return;
    }
    if (f.fog) {
      var releaseAt = time === undefined ? inputTime() : time;
      if (!cancelled && f.travel > .12 && releaseAt - f.movedAt < .14 && fogRenderer) {
        fogRenderer.field.release(f.fog[0], f.fog[2], f.vx, f.vz);
      }
      delete fingers[id];
      return;
    }
    if (sceneKind !== 'water') {
      if (sceneKind === 'snow' && f.ball) {
        if (!cancelled && f.fling) { var velocity = f.fling.velocity(time===undefined?inputTime():time); snow.launch(f.ball,velocity[0],velocity[1]); }
        else snow.stopBall(f.ball);
      } else if (sceneKind === 'snow' && !cancelled && !f.ball && natureModes.snow === 3 && !f.shoveled) {
        snow.shovelStamp(f.u, f.v, Math.max(.034, natureRadius() * .052), 0, .82);
        if (terrainHits.snowStep) terrainHits.snowStep.play(.85);
      }
      delete fingers[id];
      if(rollAudio&&!Object.keys(fingers).some(function(key){return fingers[key].ball;}))rollAudio.release();
      if(terrainLoops.snowBrush&&!Object.keys(fingers).length)terrainLoops.snowBrush.release();
      return;
    }
    if(f.boat){
      var velocity=cancelled?[0,0]:f.fling.velocity(time===undefined?inputTime():time);boats.launch(f.boat,velocity[0],velocity[1]);
      delete fingers[id];if(strokeAudio&&!Object.keys(fingers).length)strokeAudio.release();return;
    }
    if (!cancelled && mode === 'touch' && f.charged) { splash(f.u, f.v, Math.min(1.1, .45 + (now - f.born) * .18), true); sound(1, true); }
    else if (!cancelled && mode !== 'feed' && f.travel < 15) {
      // Wait until release to distinguish a tap from a swipe; swipes have no drawn rings.
      addRing(f.u, f.v, mode === 'leaf' ? .10 : .32);
      if (!tapAudio || !tapAudio.play(mode === 'leaf' ? .2 : .6)) sound(.32, false);
    }
    delete fingers[id];
    if (strokeAudio && !Object.keys(fingers).length) strokeAudio.release();
  }
  function pushFloaters(u, v, dx, dy) {
    boats.push(u,v,dx,dy,130/height);
    for (var i = 0; i < leaves.length; i++) {
      var leaf = leaves[i], x = (leaf.u - u) * width, y = (leaf.v - v) * height, r = Math.sqrt(x * x + y * y);
      if (r < 130) { var force = (1 - r / 130) * 3.5; leaf.vx += dx * force; leaf.vy += dy * force; leaf.turn += dx * 7; }
    }
  }
  function bindInteractions(surface) {
    if (window.PointerEvent) {
      surface.addEventListener('pointerdown', function (event) {
        if (event.button !== 0) return;
        event.preventDefault(); begin(event.pointerId, event.clientX, event.clientY, gestureTime(event));
        if (surface.setPointerCapture && fingers[event.pointerId]) { try { surface.setPointerCapture(event.pointerId); } catch (error) {} }
      });
      surface.addEventListener('pointermove', function (event) {
        move(event.pointerId, event.clientX, event.clientY, gestureTime(event));
        if (event.pointerType === 'mouse' && (sceneKind !== 'water' || core.shore(event.clientX / width, event.clientY / height) < -.02)) { cursor.style.display = 'block'; cursor.style.left = event.clientX + 'px'; cursor.style.top = event.clientY + 'px'; } else cursor.style.display = 'none';
      });
      surface.addEventListener('pointerup', function (event) { end(event.pointerId, false, gestureTime(event)); });
      surface.addEventListener('pointercancel', function (event) { end(event.pointerId, true, gestureTime(event)); });
      surface.addEventListener('lostpointercapture', function (event) { end(event.pointerId, true); });
      surface.addEventListener('pointerleave', function () { cursor.style.display = 'none'; });
    } else {
      surface.addEventListener('touchstart', function (event) { event.preventDefault(); for (var i = 0; i < event.changedTouches.length; i++) { var t = event.changedTouches[i]; begin(t.identifier, t.clientX, t.clientY, gestureTime(event)); } }, { passive: false });
      surface.addEventListener('touchmove', function (event) { event.preventDefault(); for (var i = 0; i < event.changedTouches.length; i++) { var t = event.changedTouches[i]; move(t.identifier, t.clientX, t.clientY, gestureTime(event)); } }, { passive: false });
      surface.addEventListener('touchend', function (event) { for (var i = 0; i < event.changedTouches.length; i++) end(event.changedTouches[i].identifier, false, gestureTime(event)); });
      surface.addEventListener('touchcancel', function (event) { for (var i = 0; i < event.changedTouches.length; i++) end(event.changedTouches[i].identifier, true, gestureTime(event)); });
      surface.addEventListener('mousedown', function (event) { if (event.button === 0) begin('mouse', event.clientX, event.clientY, gestureTime(event)); });
    }
  }
  bindInteractions(canvas); bindInteractions(fallback); bindInteractions(natureCanvas); bindInteractions(sandCanvas); bindInteractions(fogCanvas);
  if (!window.PointerEvent) {
    window.addEventListener('mousemove', function (event) { move('mouse', event.clientX, event.clientY, gestureTime(event)); });
    window.addEventListener('mouseup', function (event) { end('mouse', false, gestureTime(event)); });
  }
  function keyRipple(event) { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); begin('key', width * .5, height * .49); end('key', false); } }
  canvas.addEventListener('keydown', keyRipple); fallback.addEventListener('keydown', keyRipple);
  natureCanvas.addEventListener('keydown', keyRipple);
  sandCanvas.addEventListener('keydown', keyRipple);
  fogCanvas.addEventListener('keydown', keyRipple);
  function syncSurfaces() {
    var water = sceneKind === 'water', sandScene = sceneKind === 'sand', fogScene = sceneKind === 'fog';
    var sandAvailable = sandScene && sandRenderer && sandRenderer.available();
    var fogAvailable = fogScene && fogRenderer && fogRenderer.available();
    var status = document.getElementById('render-status');
    status.hidden = water ? !fallbackMode : sandScene ? sandAvailable : fogScene ? fogAvailable : natureRenderer.available();
    if (sandScene && !sandAvailable) {
      status.textContent = sandRenderer && sandRenderer.lost ? '3D 沙丘暂时中断，等待恢复；也可刷新重试。' : '3D 沙丘无法加载，请刷新重试。';
    } else if (fogScene && !fogAvailable) {
      status.textContent = fogRenderer && fogRenderer.lost ? '3D 迷雾暂时中断，等待恢复；也可刷新重试。' : '3D 迷雾无法加载，请刷新重试。';
    } else if (water && fallbackMode) {
      status.textContent = waterStatus;
    }
    canvas.style.display = water && !fallbackMode ? 'block' : 'none';
    fallback.style.display = 'none'; overlay.style.display = water && !fallbackMode ? 'block' : 'none';
    natureCanvas.style.display = water || sandScene || fogScene ? 'none' : 'block';
    sandCanvas.style.display = sandAvailable ? 'block' : 'none';
    fogCanvas.style.display = fogAvailable ? 'block' : 'none';
    canvas.setAttribute('aria-hidden', String(!water || fallbackMode)); canvas.tabIndex = water && !fallbackMode ? 0 : -1;
    fallback.setAttribute('aria-hidden', 'true'); fallback.tabIndex = -1;
    natureCanvas.setAttribute('aria-hidden', String(water || sandScene || fogScene)); natureCanvas.tabIndex = sceneKind === 'snow' ? 0 : -1;
    sandCanvas.setAttribute('aria-hidden', String(!sandAvailable)); sandCanvas.tabIndex = sandAvailable ? 0 : -1;
    fogCanvas.setAttribute('aria-hidden', String(!fogAvailable)); fogCanvas.tabIndex = fogAvailable ? 0 : -1;
  }
  function syncNatureControls() {
    var water = sceneKind === 'water', snowScene = sceneKind === 'snow', sandScene = sceneKind === 'sand', fogScene = sceneKind === 'fog';
    var toolbar = document.querySelector('.toolbar');
    document.querySelector('.modes').hidden = !water;
    document.getElementById('nature-modes').hidden = !snowScene;
    var controls = document.querySelectorAll('[data-nature]');
    for (var i = 0; i < controls.length; i++) {
      controls[i].querySelector('span').textContent = ['划雪','脚印','滚雪球','铲雪'][i];
      var active = i === natureModes.snow;
      controls[i].classList.toggle('selected', active); controls[i].setAttribute('aria-pressed', String(active));
    }
    hint.textContent = water ? hints[mode] : snowScene ? snowHints[natureModes.snow] : sandScene ? '轻触或划过沙坡，看细沙慢慢滑落' : '轻划拨开流雾 · 雾气顺势跟随，又很快合拢';
    natureCanvas.setAttribute('aria-label', '交互雪地，' + snowHints[natureModes.snow] + '；空格或回车触碰中央');
    var weatherName = rain ? window.WaterWeather.profiles[weather.level].name : '下雨';
    var rainButton = document.getElementById('rain'); rainButton.hidden = !water; rainButton.querySelector('span').textContent = weatherName;
    rainButton.setAttribute('aria-pressed', String(rain)); rainButton.setAttribute('aria-label', rain ? '选择雨势，当前' + weatherName : '开启小雨并选择雨势');
    document.getElementById('reset').querySelector('span').textContent = water ? '平静' : sandScene ? '复原' : fogScene ? '聚雾' : '新雪';
    document.getElementById('reset').setAttribute('aria-label', water ? '让水池归于平静' : sandScene ? '复原沙丘' : fogScene ? '让迷雾重新合拢' : '铺一场新雪，清除足迹和雪球');
    toolbar.setAttribute('aria-label', water ? '水面互动' : sandScene ? '沙丘互动' : fogScene ? '迷雾互动' : '雪地互动');
  }
  function commitScene(kind) {
    if (kind === sceneKind) return;
    fingers = {}; cursor.style.display = 'none'; accumulator = 0; slowFrames = 0; frameSamples = 0; frameTotal = 0; stopAudio(); sceneKind = kind;
    if(sceneAudio)sceneAudio.select(kind);
    if(music)music.select('water');
    if (kind === 'sand' && !sandRenderer) {
      sandRenderer = new window.SandRenderer(sandCanvas, syncSandContext);
      sandRenderer.resize(width, height, quality !== 'normal');
    }
    if (kind === 'fog' && !fogRenderer) {
      fogRenderer = new window.FogRenderer(fogCanvas, tuning.values, syncFogContext);
      fogRenderer.resize(width, height, quality !== 'normal');
    }
    garden.setAttribute('data-scene', kind); garden.classList.remove('touched');
    var titles = { water: '水光', snow: '雪落', sand: '沙丘', fog: '雾霭' };
    document.getElementById('scene-title').textContent = titles[kind]; document.title = '片刻 · ' + titles[kind];
    garden.setAttribute('aria-label', document.title);
    document.getElementById('scene-subtitle').textContent = { water: '风过水面，留下一点温柔', snow: '雪落无声，时光也轻了', sand: '', fog: '指尖拨雾，山色浮现片刻' }[kind];
    document.querySelector('.pool-caption').textContent = { water: '✧ 一池水，一点宁静 ✧', snow: '✧ 把足迹，轻轻留在雪里 ✧', sand: '', fog: '' }[kind];
    document.querySelector('.footnote').textContent = { water: '风吹过的地方，水会记得。', snow: '每一步，都有柔软的回声。', sand: '', fog: '' }[kind];
    var selectors = document.querySelectorAll('[data-scene]');
    for (var i = 0; i < selectors.length; i++) if (selectors[i].tagName === 'BUTTON') { var selected = selectors[i].getAttribute('data-scene') === kind; selectors[i].classList.toggle('selected', selected); selectors[i].setAttribute('aria-pressed', String(selected)); }
    showRainOptions(false); if(weatherAudio){weatherAudio.stop();if(kind==='water')weatherAudio.setLevel(weather.level);}
    syncSurfaces(); syncNatureControls();
    if (devPanel) devPanel.setScene(kind);
    if (kind === 'sand') sandRenderer.draw(light, reduced);
    else if (kind === 'fog') fogRenderer.draw(light, reduced);
    else if (kind !== 'water') natureRenderer.draw(light, now, natureWeather.snow, reduced);
    if (audioActive()) initAudio();
  }
  function syncSceneTransition() {
    sceneVeil.hidden = sceneTransition.phase === 'idle';
    sceneVeil.style.opacity = String(sceneTransition.opacity);
    garden.setAttribute('aria-busy', String(!sceneVeil.hidden));
  }
  function setScene(kind) {
    if (!sceneTransition.request(kind)) return;
    snow.stopMotion();
    boats.stopMotion();
    fingers = {}; cursor.style.display = 'none'; stopAudio();
    sceneVeil.setAttribute('data-light', String(light));
    syncSceneTransition();
  }
  function finishSceneTransition() {
    var kind = sceneTransition.finish();
    if (kind) commitScene(kind);
    syncSceneTransition();
  }
  var sceneButtons = document.querySelectorAll('button[data-scene]');
  for (var si = 0; si < sceneButtons.length; si++) sceneButtons[si].addEventListener('click', function () { setScene(this.getAttribute('data-scene')); });
  var natureButtons = document.querySelectorAll('[data-nature]');
  for (var ni = 0; ni < natureButtons.length; ni++) natureButtons[ni].addEventListener('click', function () {
    if(sceneKind!=='snow')return;
    stopTerrainAudio();
    fingers = {}; var selected=Number(this.getAttribute('data-nature'));
    natureModes[sceneKind]=selected;
    syncNatureControls();
  });
  function natureRadius() { return Math.min(width, height) / height; }
  function beginNature(id, p, x, y, time) {
    if (!isFinite(p.u+p.v)) return;
    garden.classList.add('touched');initAudio();
    var f = { u: p.u, v: p.v, born: now, last: now, movedAt: now, travel: 0, spacing: 0, angle: 0 }, selected = natureModes[sceneKind];
    f.offsetU=p.ball?p.u-p.groundU:0; f.offsetV=p.ball?p.v-p.groundV:0;
    fingers[id] = f;
    f.screenX=x;f.screenY=y;
    var r = natureRadius();
    f.fling=new window.GardenNature.Fling(p.u,p.v,time===undefined?inputTime():time,snow.aspect);
    if(p.ball){f.ball=p.ball;snow.stopBall(f.ball);}
    else if (selected === 0) snow.stamp(p.u, p.v, r * tuning.values.snowBrush, .65);
    else if (selected === 1) snow.footprint(p.u, p.v, 0, Math.max(.022, r * .032));
    else if (selected === 3) {
      var base = natureRenderer.surface.basePoint(x / width, y / height);
      if (base) { f.u = base.u; f.v = base.v; }
      f.shoveled = false;
      f.shovelAngle = undefined;
    }
    if(!f.ball&&selected===1&&terrainHits.snowStep)terrainHits.snowStep.play(.9);
  }
  function moveNature(f, p, distance, time) {
    p.u += f.offsetU; p.v += f.offsetV;
    var selected = natureModes[sceneKind], r = natureRadius();
    var snowMove=0;
    if(f.ball){
      var oldU=f.ball.u,oldV=f.ball.v;
      if(snow.roll(f.ball,p.u,p.v,snowBallPosition))snowMove=Math.hypot((f.ball.u-oldU)*snow.aspect,f.ball.v-oldV);
      else {f.ball=null;f.rollFinished=true;}
    }
    else if(selected===2&&!f.rollFinished&&f.travel+distance>=3){
      f.ball=snow.startBall(f.u,f.v);
      if(f.ball){
        pruneObjectPointers();
        if(snow.roll(f.ball,p.u,p.v,snowBallPosition))snowMove=Math.hypot((f.ball.u-f.u)*snow.aspect,f.ball.v-f.v);
        else {f.ball=null;f.rollFinished=true;}
      }
      else f.rollFinished=true;
    }
    else if (selected === 0) {
      snow.stroke(f.u, f.v, p.u, p.v, r * tuning.values.snowBrush, .65);
      snowMove=Math.hypot((p.u-f.u)*snow.aspect,p.v-f.v);
    }
    else if (selected === 1 && distance > 0) {
      var dx = (p.u - f.u) * width, dy = (p.v - f.v) * height, step = Math.min(width, height) * (width > height ? .20 : .155);
      f.angle = Math.atan2(dy, dx) + Math.PI / 2;
      var actual = Math.hypot(dx, dy), next = step - f.spacing;
      for (; next <= actual; next += step) snow.footprint(f.u + (p.u - f.u) * next / actual, f.v + (p.v - f.v) * next / actual, f.angle, Math.max(.022, r * .032));
      if(actual>=step-f.spacing&&terrainHits.snowStep&&now-f.last>=.11){
        terrainHits.snowStep.play(.76);f.last=now;
      }
      f.spacing = (f.spacing + actual) % step;
    }
    else if (selected === 3) {
      var sdx = (p.u - f.u) * snow.aspect, sdy = p.v - f.v, seg = Math.hypot(sdx, sdy);
      if (seg > 1e-5) {
        var nextAngle = Math.atan2(sdy, sdx);
        if (f.shovelAngle === undefined) f.shovelAngle = nextAngle;
        else {
          var diff = Math.atan2(Math.sin(nextAngle - f.shovelAngle), Math.cos(nextAngle - f.shovelAngle));
          f.shovelAngle += diff * Math.min(1, seg / .028);
        }
        snow.shovel(f.u, f.v, p.u, p.v, Math.max(.036, r * .056), .80, f.shovelAngle);
        f.shoveled = true;
        snowMove = seg * 1.25;
      }
    }
    if(f.ball && snowMove>.00001){snow.stopBall(f.ball);f.fling.sample(f.ball.u,f.ball.v,time===undefined?inputTime():time);}
    var movementAudio=f.ball ? rollAudio : terrainLoops.snowBrush;
    if(movementAudio&&snowMove>.00001)movementAudio.stroke(snowMove*12/Math.max(.016,now-f.movedAt));
    f.movedAt=now;
    f.travel += distance; f.u = p.u; f.v = p.v;
  }
  function snowBallPosition(ball){return natureRenderer.surface.ballPosition(ball);}
  function ballHeld(ball){for(var id in fingers)if(fingers[id].ball===ball)return true;return false;}
  function updateNature(dt) {
    if (sceneKind === 'sand') {
      if (sandRenderer.available()) {
        sandRenderer.field.update(dt);
        var flow = sandRenderer.field.flow;
        if (terrainLoops.sandFlow && sceneTransition.phase === 'idle') {
          if (flow > .004) terrainLoops.sandFlow.stroke(.95*Math.sqrt(flow));
          else terrainLoops.sandFlow.release();
        }
        sandRenderer.draw(light, reduced);
      }
      return;
    }
    if (sceneKind === 'fog') {
      if (fogRenderer && fogRenderer.available()) {
        fogRenderer.field.update(dt, reduced);
        if (mistAudio) mistAudio.update(sceneTransition.phase === 'idle' ? fogRenderer.field.energy : 0);
        fogRenderer.draw(light, reduced);
      }
      return;
    }
    if(!natureRenderer.available()){fingers={};snow.stopMotion();natureRenderer.draw(light,now,false,reduced);return;}
    for (var id in fingers) {
      var f = fingers[id], selected = natureModes[sceneKind];
      if (sceneKind === 'snow' && !f.ball && selected === 0 && f.travel < 15 && now - f.born > .3) snow.stamp(f.u, f.v, natureRadius() * tuning.values.snowBrush, Math.min(1, .65 + (now - f.born) * .2));
    }
    var rollingSpeed=sceneTransition.phase==='idle'?snow.advance(dt,snowBallPosition,ballHeld):0;
    if(rollAudio && rollingSpeed>.08)rollAudio.stroke(rollingSpeed);
    snow.update(dt, natureWeather.snow);
    var ballCount=snow.balls.length;
    natureRenderer.draw(light, now, natureWeather.snow, reduced);
    if(snow.balls.length!==ballCount)pruneObjectPointers();
  }
  var buttons = document.querySelectorAll('[data-mode]');
  for (var b = 0; b < buttons.length; b++) buttons[b].addEventListener('click', function () {
    if (strokeAudio) strokeAudio.release();
    boats.stopMotion();fingers = {}; mode = this.getAttribute('data-mode'); hint.textContent = hints[mode];
    canvas.setAttribute('aria-label', mode === 'boat' ? '交互水池，轻点放纸船，拖动纸船，快速甩动后松手滑行' : mode === 'stone' ? '交互水池，轻点选择落点，石头从高空落下' : mode === 'feed' ? '交互水池，轻点或滑动撒下鱼食，吸引锦鲤游近觅食' : '交互水池，轻点起涟漪，滑动拨水');
    for (var i = 0; i < buttons.length; i++) { var selected = buttons[i] === this; buttons[i].classList.toggle('selected', selected); buttons[i].setAttribute('aria-pressed', String(selected)); }
  });
  document.getElementById('light').addEventListener('click', function () {
    light = (light + 1) % 3; var name = ['晨光','暮色','月夜'][light];
    garden.setAttribute('data-light', String(light));
    document.getElementById('light-label').textContent = name; this.setAttribute('aria-label', '切换光照，当前' + name);
    this.querySelector('.sun-icon').textContent = ['☼','◐','☾'][light];
    notice(sceneKind === 'water' ? ['晨光落在水底','把一池水染成暮色','月光与萤火，陪你片刻'][light] : sceneKind === 'snow' ? ['晨光照亮新雪','雪原染上晚霞','月光静静落在雪上'][light] : sceneKind === 'fog' ? ['晨光照透薄雾','晚霞染亮雾霭','月光轻拂流雾'][light] : name);
  });
  function showRainOptions(show) {
    rainOptions.hidden = !show; document.getElementById('rain').setAttribute('aria-expanded', String(show));
  }
  function setRainLevel(level) {
    weather.setLevel(level); rain = level > 0;
    var name = window.WaterWeather.profiles[level].name, button = document.getElementById('rain');
    button.setAttribute('aria-pressed', String(rain)); button.setAttribute('aria-label', rain ? '选择雨势，当前' + name : '开启小雨并选择雨势');
    document.getElementById('rain-label').textContent = rain ? name : '下雨';
    for (var i = 0; i < rainButtons.length; i++) rainButtons[i].setAttribute('aria-pressed', String(Number(rainButtons[i].getAttribute('data-rain')) === level));
    if (weatherAudio) {
      if (!document.hidden && sceneKind === 'water' && level) weatherAudio.setLevel(level);
      else weatherAudio.stop();
    }
    if (!rain) showRainOptions(false); else garden.classList.add('touched');
  }
  document.getElementById('rain').addEventListener('click', function () {
    if(sceneKind!=='water')return;
    if (!rain) { setRainLevel(1); showRainOptions(true); notice('小雨轻落，听一会儿雨声'); }
    else showRainOptions(rainOptions.hidden);
  });
  for (var r = 0; r < rainButtons.length; r++) rainButtons[r].addEventListener('click', function () {
    var level = Number(this.getAttribute('data-rain')); setRainLevel(level);
    notice(['雨停了，水波还在','雨丝轻落，水面泛起微光','雨声渐密，远处偶有雷鸣','雨落成帘，天边传来回声','雨声漫过四野，雷光掠过水面'][level]);
    if (!level) document.getElementById('rain').focus();
  });
  document.addEventListener('keydown', function (event) { if (event.key === 'Escape' && !rainOptions.hidden) { showRainOptions(false); document.getElementById('rain').focus(); } });
  document.getElementById('reset').addEventListener('click', function () {
    if (sceneKind === 'sand') {
      fingers = {};
      sandRenderer.field.clear();
      stopTerrainAudio();
      notice('沙丘已复原');
      return;
    }
    if (sceneKind === 'fog') {
      fingers = {};
      if (fogRenderer) fogRenderer.field.clear();
      stopTerrainAudio();
      notice('迷雾重新合拢');
      return;
    }
    if (strokeAudio) strokeAudio.stop();
    stopTerrainAudio();
    if (rippleAudio) rippleAudio.stop();
    if (tapAudio) tapAudio.stop();
    if (stoneAudio) stoneAudio.stop();
    if (sceneKind === 'snow') { fingers = {}; natureWeather.snow = true; snow.clear(); syncNatureControls(); notice('一场新雪，等你留下足迹'); return; }
    field.clear(); drops.length = 0; rings.length = 0; leaves.length = 0; fingers = {};
    setRainLevel(0); weather.clear();
    stoneDrops.clear();refreshStoneBed();stoneBedDirty=false;
    boats.clear();
    fishSchool.calm();
    addLeaf(.22, .48); addLeaf(.76, .56); addLeaf(.70, .29); notice('一切，归于平静');
  });
  function drawLife(dt) {
    ctx.clearRect(0, 0, width, height);
    // Open water covers the viewport, including leaves near the screen edges.
    ctx.save();
    var ringTint = light === 1 ? '255,232,196,' : light === 2 ? '206,236,255,' : '236,252,240,';
    for (var i = rings.length - 1; i >= 0; i--) {
      var ring = rings[i], age = now - ring.born;
      if (age > 1.8) { rings.splice(i, 1); continue; }
      var fade = Math.pow(Math.max(0, 1 - age / 1.8), 2);
      var radius = (0.018 + age * .29) * Math.min(width, height);
      // Delicate broken shimmer arcs ride with the expanding 3D ripple crest.
      ctx.strokeStyle = 'rgba(' + ringTint + (fade * Math.sqrt(ring.strength) * .28) + ')';
      ctx.lineWidth = Math.max(.55, 1.15 - age * .35);
      var segments = quality === 'normal' ? 72 : 36;
      for (var k = 0; k < 2; k++) {
        var rr = radius - k * 9; if (rr < 3) continue;
        var pen = false; ctx.beginPath();
        for (var segment = 0; segment <= segments; segment++) {
          var angle = segment / segments * Math.PI * 2;
          var ripple = rr + Math.sin(angle * 5 + age * 2.2) * 1.4 + Math.sin(angle * 9 - age * 1.3) * .6;
          var rx = ring.u * width + Math.cos(angle) * ripple, ry = ring.v * height + Math.sin(angle) * ripple * .86;
          var lit = Math.sin(angle * 6 + ring.u * 29 + age * 1.2) + Math.cos(angle * 2 - age * .6) * .55 > .12;
          if (lit && pen) ctx.lineTo(rx, ry); else ctx.moveTo(rx, ry);
          pen = lit;
        }
        ctx.stroke();
      }
    }
    for (i = 0; i < fishSchool.foods.length; i++) {
      var pellet = fishSchool.foods[i], px = pellet.u * width, py = pellet.v * height, pr = pellet.size;
      var dropY = pellet.landed ? 0 : pellet.z * Math.min(width, height) * .18;
      var pBob = pellet.landed && !reduced ? field.sample(pellet.u, pellet.v) * 6 + Math.sin(now * 2.4 + pellet.seed) * .45 : 0;
      var pFade = pellet.age > 24 ? Math.max(0, 1 - (pellet.age - 24) / 4) : 1;
      ctx.save();
      ctx.globalAlpha = pFade;
      // Soft underwater shadow beneath the floating or dropping pellet.
      ctx.fillStyle = light === 2 ? 'rgba(6,18,28,.35)' : 'rgba(10,46,38,.32)';
      ctx.beginPath();
      ctx.ellipse(px + 1.4, py + 2.2 + pBob * .4, pr * (pellet.landed ? 1.1 : .75), pr * (pellet.landed ? .8 : .5), 0, 0, 6.28);
      ctx.fill();
      if (pellet.landed) {
        ctx.strokeStyle = 'rgba(' + ringTint + '0.28)';
        ctx.lineWidth = .75;
        ctx.beginPath();
        ctx.ellipse(px, py + pBob, pr * 1.48, pr * 1.15, 0, 0, 6.28);
        ctx.stroke();
      }
      ctx.fillStyle = light === 2 ? '#8ca0a4' : light === 1 ? '#d9a06a' : (pellet.seed % 2 ? '#d7a45c' : '#c68d46');
      ctx.beginPath();
      ctx.ellipse(px, py - dropY + pBob, pr, pr * .82, (pellet.seed % 7) * .45, 0, 6.28);
      ctx.fill();
      ctx.fillStyle = light === 2 ? 'rgba(218,236,248,.48)' : 'rgba(255,246,220,.58)';
      ctx.beginPath();
      ctx.arc(px - pr * .28, py - dropY + pBob - pr * .22, pr * .34, 0, 6.28);
      ctx.fill();
      ctx.restore();
    }
    for (i = 0; i < leaves.length; i++) {
      var leaf = leaves[i], gx = field.sample(leaf.u + .005, leaf.v) - field.sample(leaf.u - .005, leaf.v), gy = field.sample(leaf.u, leaf.v + .005) - field.sample(leaf.u, leaf.v - .005);
      leaf.vx = core.clamp(leaf.vx * Math.pow(.72, dt) - gx * dt * .045, -.09, .09); leaf.vy = core.clamp(leaf.vy * Math.pow(.72, dt) - gy * dt * .045, -.09, .09);
      var u = leaf.u + (leaf.vx + (reduced ? 0 : .0012 * Math.sin(now * .3 + i))) * dt, v = leaf.v + (leaf.vy + (reduced ? 0 : .0007)) * dt;
      if (leaf.playerCreated || core.shore(u, v) < -.075) { leaf.u = u; leaf.v = v; } else { leaf.vx *= -.45; leaf.vy *= -.45; }
      leaf.angle += (leaf.turn + gx * 3) * dt * .15;
      var x = leaf.u * width, y = leaf.v * height, s = leaf.size, bob = reduced ? 0 : Math.sin(now * 1.8 + i) * .6;
      if(leaf.playerCreated&&(x+s<0||x-s>width||y+bob+s<0||y+bob-s>height)){leaves.splice(i--,1);continue;}
      ctx.save(); ctx.translate(x, y + bob); ctx.rotate(leaf.angle);
      ctx.shadowColor = 'rgba(7,54,40,.5)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 3;
      ctx.beginPath(); ctx.moveTo(-s, 0); ctx.quadraticCurveTo(-s * .6, -s * .7, s, 0); ctx.quadraticCurveTo(-s * .2, s * .65, -s, 0);
      ctx.fillStyle = leaf.hue > .3 ? '#adb871' : '#d0b876'; ctx.fill(); ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#607650'; ctx.lineWidth = .65; ctx.beginPath(); ctx.moveTo(-s * .9, 0); ctx.lineTo(s * .8, 0); ctx.moveTo(0, 0); ctx.lineTo(-s * .35, -s * .35); ctx.moveTo(s * .25, 0); ctx.lineTo(-s * .05, s * .29); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
    for (i = drops.length - 1; i >= 0; i--) {
      var drop = drops[i], elapsed = now - drop.born;
      if (elapsed > drop.life) { drops.splice(i, 1); continue; }
      drop.x += drop.vx * dt; drop.y += drop.vy * dt; drop.z += drop.vz * dt; drop.vz -= 250 * dt;
      var alpha = Math.max(0, 1 - elapsed / drop.life);
      ctx.fillStyle = 'rgba(230,252,217,' + alpha * .85 + ')'; ctx.beginPath(); ctx.ellipse(drop.u * width + drop.x, drop.v * height + drop.y - Math.max(0, drop.z), drop.size, drop.size * 1.45, -.25, 0, 6.28); ctx.fill();
    }
    if (!reduced && quality === 'normal') for (i = 0; i < dust.length; i++) {
      var mote = dust[i], mx = mote.u * width + Math.sin(now * .2 + mote.phase) * 18, my = (mote.v * height + now * 3) % height, opacity = (.5 + .5 * Math.sin(now * .8 + mote.phase)) * (light === 2 ? .8 : .25);
      ctx.fillStyle = 'rgba(222,233,160,' + opacity + ')';
      if (light === 2) { ctx.shadowColor = '#c9e684'; ctx.shadowBlur = 8; }
      ctx.beginPath(); ctx.arc(mx, my, mote.size, 0, 6.28); ctx.fill();
    }
    ctx.shadowBlur = 0;
    weather.draw(ctx, width, height, reduced);
  }
  function rainImpact(u, v, strength, scale) {
    if (u < 0 || u > 1 || v < 0 || v > 1 || core.shore(u, v) >= -.015) return false;
    var cell = Math.round(v * (field.height - 1)) * field.width + Math.round(u * (field.width - 1));
    if (!field.mask[cell]) return false;
    var terrain = renderer ? renderer.terrain : fallbackTerrain;
    if (terrain && terrain.blocks(u, v)) return false;
    return field.rainImpact(u, v, strength, quality !== 'normal', scale);
  }
  function thunder(strength) { if (weatherAudio && sceneTransition.phase === 'idle') weatherAudio.thunder(strength); }
  function tick(time) {
    frameId = 0;
    if (!audioActive()) return;
    if (!lastFrame) lastFrame = time;
    var frameDt = Math.min(.08, Math.max(0, (time - lastFrame) / 1000));
    lastFrame = time; now += frameDt; accumulator += frameDt;
    if (resized) resize();
    var transitionWasActive = sceneTransition.phase !== 'idle', nextScene = sceneTransition.update(frameDt);
    if (nextScene) commitScene(nextScene);
    if (transitionWasActive) {
      syncSceneTransition();
      if (sceneTransition.phase === 'idle') restoreAudio();
    }
    // Water follows the display clock, including 90/120 Hz panels. Physics keeps
    // its fixed 60 Hz accumulator below; quality tiers reduce rendering cost.
    if (sceneKind === 'water' || sceneKind === 'fog' || time - lastRender >= (quality === 'normal' ? 32 : 40)) {
      var dt = Math.min(.08, (time - lastRender) / 1000 || .033); lastRender = time;
      // Long audio tails finish even while their water scene is inactive.
      if (strokeAudio) strokeAudio.update();
      if (rollAudio) rollAudio.update();
      if (mistAudio && sceneKind !== 'fog') mistAudio.update(0);
      for (var loop in terrainLoops) terrainLoops[loop].update();
      if (weatherAudio) weatherAudio.update();
      if (music) music.update();
      if (sceneKind !== 'water') { accumulator = 0; updateNature(dt); }
      else if(renderer) {
      stoneDrops.update(dt,stoneEvent);
      if(stoneDrops.pruneOffscreen())stoneBedDirty=true;
      if(stoneBedDirty){refreshStoneBed();stoneBedDirty=false;}
      fishSchool.anticipate(stoneDrops.items);
      fishSchool.update(dt,field.bathymetry,reduced,field,function(event,pellet){
        if(event==='land'){
          addRing(pellet.u,pellet.v,.08);
        }else if(event==='eat'){
          addRing(pellet.u,pellet.v,.24);
          if(sceneTransition.phase==='idle'&&(!tapAudio||!tapAudio.play(.22)))sound(.16,false);
        }
      });
      for (var key in fingers) {
        var finger = fingers[key];
        if (!finger.boat && mode === 'touch' && finger.travel < 15 && now - finger.born > .55) {
          finger.charged = true;
          // Preserve the old 30 Hz charge rate on faster displays.
          field.disturb(finger.u, finger.v, -.018 * dt * 30, .035);
          if (now - finger.last > .28) { rings.push({u: finger.u, v: finger.v, born: now, strength: .16}); if (rings.length > 48) rings.shift(); finger.last = now; }
        }
      }
      weather.update(dt, quality !== 'normal', reduced, rainImpact, thunder);
      var steps = 0;
      field.updateRain(dt);
      while (accumulator >= 1 / 60 && steps < 5) { field.step(); accumulator -= 1 / 60; steps++; }
      if (steps === 5) accumulator = 0;
      boats.update(dt,reduced ? 0 : now,reduced);
      if(boats.pruneOffscreen()){
        pruneObjectPointers();
        if(strokeAudio&&!Object.keys(fingers).length)strokeAudio.release();
      }
      renderer.draw(reduced ? 0 : now, light);
      drawLife(dt);
      }
      if (rippleAudio) rippleAudio.update(sceneKind === 'water' && renderer && sceneTransition.phase === 'idle' ? Math.sqrt(field.energy() / field.current.length) : 0);
    }
    // Slow callback delivery can also come from the host scheduler. Lower quality,
    // but never treat it as proof that WebGL is unavailable or stop simulation.
    if (frameDt > 0) { frameTotal += frameDt; frameSamples++; }
    if (frameSamples >= 90) {
      if (frameTotal / frameSamples > (sceneKind === 'water' ? .020 : .045)) slowFrames++; else slowFrames = 0;
      frameSamples = 0; frameTotal = 0;
      if (slowFrames >= 2 && quality === 'normal') { quality = 'low'; resizeWaterOverlay(); if (renderer) { renderer.low = true; renderer.resize(width, height); } natureRenderer.resize(width, height, true); drops.length = 0; slowFrames = 0; }
      if (quality !== 'normal' && sandRenderer && !sandRenderer.low) sandRenderer.resize(width, height, true);
      if (quality !== 'normal' && fogRenderer && !fogRenderer.low) fogRenderer.resize(width, height, true);
      if (quality !== 'normal') slowFrames = 0;
    }
    frameId = requestAnimationFrame(tick);
  }
  canvas.addEventListener('webglcontextlost', function (event) {
    boats.stopMotion();
    event.preventDefault(); lostCount++; fallbackOn('3D 水面暂时中断，等待恢复'); fingers = {};
    if (sceneKind === 'water') finishSceneTransition();
  });
  natureCanvas.addEventListener('webglcontextlost', function () { snow.stopMotion(); if (sceneKind === 'snow') { stopTerrainAudio(); finishSceneTransition(); syncSurfaces(); } });
  function syncSandContext() {
    if (sceneKind !== 'sand') return;
    fingers = {};
    if(sandRenderer.lost)stopTerrainAudio();
    syncSurfaces();
    sandRenderer.draw(light, reduced);
  }
  function syncFogContext() {
    if (sceneKind !== 'fog') return;
    fingers = {};
    if (fogRenderer && fogRenderer.lost) stopTerrainAudio();
    syncSurfaces();
    if (fogRenderer && fogRenderer.available()) fogRenderer.draw(light, reduced);
  }
  canvas.addEventListener('webglcontextrestored', function () {
    if (lostCount > 1) return;
    fallbackMode = false; quality = 'low'; syncSurfaces(); resized = true;
  });
  window.addEventListener('resize', function () { resized = true; });
  window.addEventListener('blur', function () { fingers = {}; snow.stopMotion();boats.stopMotion(); cursor.style.display = 'none'; });
  function pauseExperience() {
    snow.stopMotion();
    boats.stopMotion();
    finishSceneTransition();
    cancelAnimationFrame(frameId);frameId=0;fingers={};clearTimeout(noticeTimer);document.getElementById('notice').classList.remove('show');
    stopAudio(true);if(music)music.stop();if(audio)suspendAudio(audio);
  }
  function returnExperience() {
    if(!audioActive())return;
    lastFrame=0;lastRender=0;accumulator=0;slowFrames=0;frameSamples=0;frameTotal=0;
    if(audio)initAudio();if(!frameId)frameId=requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange',function(){
    if(document.hidden)pauseExperience();else{pageInactive=false;returnExperience();}
  });
  window.addEventListener('pagehide',function(){pageInactive=true;pauseExperience();});
  window.addEventListener('pageshow',function(){pageInactive=false;returnExperience();});
  window.addEventListener('focus',function(){if(!document.hidden){pageInactive=false;returnExperience();}});
  // Read-only diagnostics keep browser verification independent from the rendering implementation.
  window.WaterGarden = { inspect: function () { return {
    developer: developer, tuning: Object.assign({},tuning.values),
    boats:boats.inspect(),boatTriangles:boats.items.length*window.WaterBoats.triangles,boatLimit:window.WaterBoats.limit,
    sceneTransition: sceneTransition.inspect(),
    fishTime: fishSchool.clock, fish: fishSchool.items.map(function(f){return {u:f.u,v:f.v,y:f.y,angle:f.angle,fear:f.fear,speed:f.speed,swim:f.swim,flowX:f.flowX,flowZ:f.flowZ};}), fishTriangles: fishSchool.vertices.length/33,
    foods: fishSchool.foods.length, foodsEaten: fishSchool.eaten,
    ready: !!field,
    stones: stoneDrops.items.map(function(s){return {u:s.u,v:s.v,y:s.y,radius:s.radius,top:s.top,entered:s.entered,settled:s.settled,speed:s.body.velocity.length(),rotation:[s.body.quaternion.x,s.body.quaternion.y,s.body.quaternion.z,s.body.quaternion.w]};}),
    stoneImpacts: stoneDrops.impacts, stonePhysicsTime: stoneDrops.world ? stoneDrops.world.time : 0,
    stoneDynamicBodies: stoneDrops.items.filter(function(s){return s.body.type===window.WaterPhysics.Body.DYNAMIC;}).length,
    stoneDepth: field && stoneDrops.items.length ? field.bathymetry.heightAt(stoneDrops.items[0].u,stoneDrops.items[0].v) : null,
    mode: mode, light: light, rain: rain, rainLevel: weather.level, rainStreaks: weather.count, rainImpacts: weather.hits,
    rainTransition: !!weather.transitionFrom, rainSpeed: weather.current.speed, rainRippleScale: weather.current.rippleScale,
    lightningCount: weather.strikes, lightningFlash: weather.flash, lightningNext: isFinite(weather.nextStrike) ? weather.nextStrike : null,
    thunderPending: weather.pendingThunder >= 0, thunderPlayed: weatherAudio ? weatherAudio.played : 0,
    rainAudio: !!(weatherAudio && weatherAudio.rain && weatherAudio.level), rainAudioFading: !!(weatherAudio && weatherAudio.rainEnd), weatherAudioNodes: weatherAudio ? weatherAudio.nodes.length : 0,
    strokeAudio: !!(strokeAudio && strokeAudio.node), strokeSpeed: strokeAudio ? strokeAudio.speed : 0,
    audioState: audio ? audio.state : 'uninitialized', strokeAudioFading: !!(strokeAudio && strokeAudio.fadeEnd),
    sceneSoundNodes: audioNodes.length, sceneSoundFading: audioNodes.filter(function(node){return node.fading;}).length,
    audioScene: sceneAudio ? sceneAudio.kind : 'uninitialized',
    music: music ? music.inspect() : {scene:null,voices:[],loading:0},
    strokeReady: !!(strokeAudio && strokeAudio.buffer), strokeDuration: strokeAudio && strokeAudio.buffer ? strokeAudio.buffer.duration : 0,
    tapReady: !!(tapAudio && tapAudio.buffer), tapVoices: tapAudio ? tapAudio.voices.length : 0, tapPlayed: tapAudio ? tapAudio.played : 0,
    stoneReady: !!(stoneAudio && stoneAudio.buffer), stoneVoices: stoneAudio ? stoneAudio.voices.length : 0, stonePlayed: stoneAudio ? stoneAudio.played : 0,
    tapFading: tapAudio ? tapAudio.voices.filter(function(voice){return voice.fading;}).length : 0,
    stoneFading: stoneAudio ? stoneAudio.voices.filter(function(voice){return voice.fading;}).length : 0,
    rippleReady: !!(rippleAudio && rippleAudio.buffer), rippleAudio: !!(rippleAudio && rippleAudio.node), rippleLevel: rippleAudio ? rippleAudio.level : 0,
    rippleFading: !!(rippleAudio && rippleAudio.fadeEnd), rippleDuration: rippleAudio && rippleAudio.buffer ? rippleAudio.buffer.duration : 0,
    rollReady: !!(rollAudio && rollAudio.buffer), rollAudio: !!(rollAudio && rollAudio.node), rollSpeed: rollAudio ? rollAudio.speed : 0,
    rollFading: !!(rollAudio && rollAudio.fadeEnd), rollPosition: rollAudio ? rollAudio.position() : 0, rollDuration: rollAudio && rollAudio.buffer ? rollAudio.buffer.duration : 0,
    snowBrush: !!(terrainLoops.snowBrush && terrainLoops.snowBrush.node),
    snowBrushSpeed: terrainLoops.snowBrush ? terrainLoops.snowBrush.speed : 0,
    snowBrushFading: !!(terrainLoops.snowBrush && terrainLoops.snowBrush.fadeEnd),
    snowStepPlayed: terrainHits.snowStep ? terrainHits.snowStep.played : 0,
    audioEnabled: true, leaves: leaves.length, leafPositions: leaves.map(function (leaf) { return { u: leaf.u, v: leaf.v }; }), drops: drops.length, rings: rings.length,
    energy: field ? field.energy() : 0, steps: field ? field.steps : 0, quality: quality, renderer: renderer ? 'webgl' : 'unavailable',
    surfaceVertices: renderer && renderer.mesh ? renderer.mesh.count : 0, surfaceTriangles: renderer && renderer.mesh ? renderer.mesh.indices.length / 3 : 0,
    waterMaps: renderer ? renderer.mapsLoaded : 0, width: width, height: height, bufferWidth: renderer ? canvas.width : fallback.width,
    bufferHeight: renderer ? canvas.height : fallback.height, activePointers: Object.keys(fingers).length
  }; } };
  window.NatureGarden = { inspect: function () { return { scene: sceneKind, renderLight: natureRenderer.light, renderer: natureRenderer.available() ? 'webgl' : 'unavailable', camera: natureRenderer.surface && natureRenderer.surface.camera ? 'perspective' : null, ballMeshes: natureRenderer.available() && sceneKind === 'snow' ? snow.balls.length : 0, drawCalls: natureRenderer.surface ? natureRenderer.surface.drawCalls : 0, triangles: natureRenderer.surface ? natureRenderer.surface.count / 3 : 0, mode: natureModes[sceneKind], weather: sceneKind === 'water' ? rain : natureWeather[sceneKind], snow: snow.inspect(), activePointers: Object.keys(fingers).length, bufferWidth: natureCanvas.width, bufferHeight: natureCanvas.height }; } };
  window.SandGarden = { inspect: function (u, v) {
    if (!sandRenderer) return null;
    return {
      renderer: sandRenderer.available() ? 'webgl' : 'unavailable',
      error: sandRenderer.error, textureReady: sandRenderer.textureReady,
      quality: sandRenderer.low ? 'low' : 'normal', triangles: sandRenderer.count / 3,
      active: sandRenderer.field.active, steps: sandRenderer.field.steps, revision: sandRenderer.field.revision,
      flow: sandRenderer.field.flow,
      brushSound: !!(terrainLoops.sandBrush && terrainLoops.sandBrush.node),
      brushFading: !!(terrainLoops.sandBrush && terrainLoops.sandBrush.fadeEnd),
      flowSound: !!(terrainLoops.sandFlow && terrainLoops.sandFlow.node),
      flowFading: !!(terrainLoops.sandFlow && terrainLoops.sandFlow.fadeEnd),
      tapPlayed: terrainHits.sandTap ? terrainHits.sandTap.played : 0,
      drawCalls: sandRenderer.drawCalls, hit: typeof u === 'number' ? sandRenderer.pick(u, v) : null,
      bufferWidth: sandCanvas.width, bufferHeight: sandCanvas.height
    };
  } };
  window.FogGarden = { inspect: function (u, v) {
    if (!fogRenderer) return null;
    var state = fogRenderer.field.inspect();
    return {
      renderer: fogRenderer.available() ? 'webgl' : 'unavailable',
      error: fogRenderer.error,
      quality: fogRenderer.low ? 'low' : 'normal',
      triangles: fogRenderer.triangles,
      drawCalls: fogRenderer.drawCalls,
      active: state.active,
      steps: state.steps,
      revision: state.revision,
      energy: state.energy,
      maxClear: state.maxClear,
      wakes: state.wakes,
      mistAudio: !!(mistAudio && mistAudio.node),
      mistFading: !!(mistAudio && mistAudio.fadeEnd),
      hit: typeof u === 'number' ? fogRenderer.pick(u, v) : null,
      bufferWidth: fogCanvas.width, bufferHeight: fogCanvas.height
    };
  } };
  resize();
  frameId=requestAnimationFrame(function () { garden.classList.add('ready'); frameId = requestAnimationFrame(tick); });
}());
