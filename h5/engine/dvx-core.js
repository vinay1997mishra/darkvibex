/* DarkVibeX H5 Engine — REUSABLE CORE (v1)
 * One engine for every asset: gifts, VIP vehicles, frames, chat bubbles,
 * entry effects, profile backgrounds, H5 games. Any asset plugs in with
 * just a config — no new engine per asset.
 *
 * Asset types:
 *   video — MP4/WebM, played as a live VideoTexture
 *   svga  — SVGA 1.x animation, played on a canvas used as a texture
 *           (page must load jszip.min.js + jszip-utils.min.js + svga.min.js)
 *   image — JPG/PNG/WebP still
 *
 * Rotation (real-time 3D):
 *   'sway' (default) — plane tilts left/right in 3D, always visible
 *   'spin'           — full 360° turntable (goes edge-on twice per turn)
 *   'off'            — no auto rotation (drag-to-orbit still works)
 *
 * Usage:
 *   const eng = DVXCore.create(document.getElementById('stage'), {
 *     asset: { type: 'svga', url: '../vip/svga/vehicles/vip18-dragon.svga', width: 360, height: 640 },
 *     size: 0.8, rotate: 'sway', dust: 250, beam: true,
 *     onAssetReady: function (info) { ... },
 *     onError: function (err) { ... }
 *   });
 *   eng.start();
 *   eng.setAsset({ type: 'video', url: 'x.mp4' });  // swap asset live
 *   eng.spin();   // burst + spin boost
 */
(function (global) {
  "use strict";

  var THREE = global.THREE;
  if (!THREE) throw new Error("DVXCore needs THREE (three.min.js) loaded first.");

  // ---------- helpers ----------
  function makeDotTexture() {
    var c = document.createElement("canvas");
    c.width = c.height = 64;
    var g = c.getContext("2d");
    var grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,240,180,1)");
    grad.addColorStop(0.35, "rgba(255,215,0,0.9)");
    grad.addColorStop(1, "rgba(255,215,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  // Load an asset and hand back a THREE texture + its pixel size.
  // video: live VideoTexture. svga: canvas texture (player draws to it).
  // image: static texture. All async via callbacks.
  function loadAsset(cfg, onReady, onError) {
    if (!cfg || !cfg.url) { onError(new Error("DVXCore: asset.url missing")); return; }
    var type = cfg.type || "video";

    if (type === "video") {
      var v = document.createElement("video");
      v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true;
      v.preload = "auto";
      v.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;";
      document.body.appendChild(v);
      v.addEventListener("canplay", function onCan() {
        v.removeEventListener("canplay", onCan);
        var tex = new THREE.VideoTexture(v);
        tex.colorSpace = THREE.SRGBColorSpace;
        onReady(tex, { w: v.videoWidth || 720, h: v.videoHeight || 1280, el: v });
      });
      v.addEventListener("error", function () { onError(new Error("DVXCore: video failed to load: " + cfg.url)); });
      v.src = cfg.url;
      v.play().catch(function () { /* autoplay policy: muted+playsInline usually allows it */ });
      return;
    }

    if (type === "svga") {
      if (!global.SVGA) { onError(new Error("DVXCore: SVGA player not loaded (svga.min.js + jszip + jszip-utils)")); return; }
      var w = cfg.width || 360, h = cfg.height || 640;
      // Canvas MUST be in the DOM at full size for the player to draw;
      // park it off-screen so the user never sees it.
      var c = document.createElement("canvas");
      c.width = w; c.height = h;
      c.style.cssText = "position:fixed;left:-10000px;top:0;width:" + w + "px;height:" + h + "px;pointer-events:none;";
      document.body.appendChild(c);
      var player = new global.SVGA.Player(c);
      // loops: 0 = loop forever (default), 1 = play once. Entry videos play once.
      player.loops = (cfg.loops !== undefined) ? cfg.loops : 0;
      // clearsAfterStop: false rakho taaki ek baar chalne ke baad aakhri frame
      // (ruki hui car) dikhti rahe — warna canvas kaala ho jata hai.
      player.clearsAfterStop = false;
      var parser = new global.SVGA.Parser();
      parser.load(cfg.url, function (videoItem) {
        player.setVideoItem(videoItem);
        player.startAnimation();
        var tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        onReady(tex, { w: w, h: h, el: c, player: player, frames: videoItem.frames });
      }, function (err) {
        onError(new Error("DVXCore: SVGA failed to load: " + err));
      });
      return;
    }

    if (type === "image") {
      new THREE.TextureLoader().load(cfg.url, function (tex) {
        tex.colorSpace = THREE.SRGBColorSpace;
        var img = tex.image;
        onReady(tex, { w: img ? img.width : 512, h: img ? img.height : 512, el: img });
      }, undefined, function () { onError(new Error("DVXCore: image failed to load: " + cfg.url)); });
      return;
    }

    if (type === "glb") {
      // Real 3D model (GLB/glTF). Needs GLTFLoader.js loaded after three.min.js.
      if (!global.THREE || !global.THREE.GLTFLoader) {
        onError(new Error("DVXCore: GLTFLoader not loaded (GLTFLoader.js after three.min.js)"));
        return;
      }
      new global.THREE.GLTFLoader().load(cfg.url, function (gltf) {
        // Pass the model group through as the "texture"; info.isModel marks it.
        onReady(gltf.scene, { isModel: true, w: 1, h: 1, gltf: gltf });
      }, undefined, function () { onError(new Error("DVXCore: GLB failed to load: " + cfg.url)); });
      return;
    }

    onError(new Error("DVXCore: unknown asset type '" + type + "' (use video, svga, image or glb)"));
  }

  // ---------- engine ----------
  function create(container, cfg) {
    cfg = cfg || {};
    var W = container.clientWidth || 720;
    var H = container.clientHeight || 1280;

    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    var renderScale = cfg.renderScale || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * renderScale);
    renderer.setSize(W, H);
    renderer.setClearColor(0x000000, 0); // transparent: CSS purple-gold shows through
    container.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x1a1230, 9, 24); // depth

    var camera = new THREE.PerspectiveCamera(50, W / H, 0.1, 100);
    var orbit = { az: 0.0, pol: 1.15, r: 7.6, target: new THREE.Vector3(0, 0.2, 0) };
    function applyCamera() {
      var sp = Math.sin(orbit.pol), cp = Math.cos(orbit.pol);
      camera.position.set(
        orbit.target.x + orbit.r * sp * Math.sin(orbit.az),
        orbit.target.y + orbit.r * cp,
        orbit.target.z + orbit.r * sp * Math.cos(orbit.az)
      );
      camera.lookAt(orbit.target);
    }
    applyCamera();

    // lights (gold key + purple fill + gold rim + ambient)
    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    var key = new THREE.DirectionalLight(0xffd700, 1.4);
    key.position.set(4, 6, 5);
    scene.add(key);
    var fill = new THREE.PointLight(0x9d7bff, 1.1, 30);
    fill.position.set(-5, 2, -3);
    scene.add(fill);
    var rim = new THREE.PointLight(0xffd700, 0.9, 20);
    rim.position.set(0, -3, -4);
    scene.add(rim);

    // ---- environment: gold-dust particle field ----
    var dotTex = makeDotTexture();
    var P_COUNT = cfg.dust != null ? cfg.dust : 250;
    var pGeo = new THREE.BufferGeometry();
    var pPos = new Float32Array(P_COUNT * 3);
    var pSeed = new Float32Array(P_COUNT);
    for (var i = 0; i < P_COUNT; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 16;
      pPos[i * 3 + 1] = (Math.random() - 0.5) * 10;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 10 - 2;
      pSeed[i] = Math.random() * Math.PI * 2;
    }
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    var pMat = new THREE.PointsMaterial({
      size: 0.14, map: dotTex, transparent: true, opacity: 0.9,
      color: 0xffd700, depthWrite: false, blending: THREE.AdditiveBlending,
      sizeAttenuation: true
    });
    var dust = new THREE.Points(pGeo, pMat);
    scene.add(dust);

    // ---- light beam behind the asset ----
    var beam = null;
    if (cfg.beam !== false) {
      var beamGeo = new THREE.CylinderGeometry(0.6, 1.8, 10, 24, 1, true);
      var beamMat = new THREE.MeshBasicMaterial({
        color: 0xffd700, transparent: true, opacity: 0.09,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
      });
      beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(0, 0.6, -2.4);
      scene.add(beam);
    }

    // ---- burst pool (tap reaction) ----
    var bursts = [];
    function spawnBurst(at) {
      var n = 90;
      var g = new THREE.BufferGeometry();
      var pos = new Float32Array(n * 3);
      var vel = [];
      for (var i = 0; i < n; i++) {
        pos[i * 3] = at.x; pos[i * 3 + 1] = at.y; pos[i * 3 + 2] = at.z;
        var th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
        var sp = 2.2 + Math.random() * 3.2;
        vel.push(new THREE.Vector3(
          Math.sin(ph) * Math.cos(th) * sp,
          Math.cos(ph) * sp,
          Math.sin(ph) * Math.sin(th) * sp
        ));
      }
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      var m = new THREE.PointsMaterial({
        size: 0.22, map: dotTex, transparent: true, opacity: 1,
        color: 0xffe27a, depthWrite: false, blending: THREE.AdditiveBlending
      });
      var pts = new THREE.Points(g, m);
      scene.add(pts);
      bursts.push({ pts: pts, vel: vel, life: 1.0 });
    }

    // ---- asset plane ----
    var plane = null, planeTex = null, planeInfo = null;
    var model3d = null, mixer = null; // GLB model + its animation mixer
    var tapTarget = null;
    var spinBoost = 0;
    var rotateMode = cfg.rotate || "sway"; // 'sway' | 'spin' | 'off'
    var rotateSpeed = cfg.rotateSpeed || 0.4;
    var doFloat = cfg.float !== false;
    var planeSize = cfg.size != null ? cfg.size : 0.8; // fraction of screen height
    var coverFit = !!cfg.cover;

    function planeSizeFor(aspect) {
      var r = 7.6;
      var visH = 2 * r * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      var stageAspect = (container.clientWidth || W) / (container.clientHeight || H);
      if (coverFit) {
        var visW = visH * stageAspect;
        if (aspect < stageAspect) return { w: visW, h: visW / aspect };
        return { w: visH * aspect, h: visH };
      }
      var h = visH * planeSize;
      return { w: h * aspect, h: h };
    }

    function setAsset(assetCfg) {
      // loops: asset-level wins, else top-level cfg.loops (entry pages set loops:1
      // at top level). Without this, cfg.loops never reaches loadAsset.
      if (assetCfg && assetCfg.loops === undefined && cfg.loops !== undefined) {
        assetCfg = Object.assign({}, assetCfg, { loops: cfg.loops });
      }
      // remove old plane
      if (plane) {
        scene.remove(plane);
        plane.geometry.dispose();
        plane.material.dispose();
        plane = null;
      }
      // remove old 3D model
      if (model3d) {
        scene.remove(model3d);
        model3d = null; mixer = null;
      }
      if (planeTex) { planeTex.dispose(); planeTex = null; }
      planeInfo = null;
      // STOP the render loop while the new asset loads — the SVGA parser
      // (Web Worker) never completes while the loop hogs the main thread.
      // The loop restarts when loading finishes (startPending -> doStart()
      // in the loadAsset onOk callback). Without this, setAsset() after the
      // first load hangs on "loading…" forever (seen 2026-11-26, v7 retry).
      if (running) { running = false; if (raf) cancelAnimationFrame(raf); raf = null; }
      startPending = true;
      assetPending = true;
      loadAsset(assetCfg, function (tex, info) {
        assetPending = false;
        planeInfo = info;
        if (info.isModel) {
          // Real 3D model: add the group directly (no plane). Scale it to fit
          // the view: target height ~ (size fraction of visible height).
          var group = tex; // gltf.scene
          var box = new THREE.Box3().setFromObject(group);
          var size = new THREE.Vector3();
          box.getSize(size);
          var center = new THREE.Vector3();
          box.getCenter(center);
          var r = 7.6;
          var visH = 2 * r * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
          var targetH = visH * (cfg.size != null ? cfg.size : 0.8);
          var maxDim = Math.max(size.x, size.y, size.z) || 1;
          var modelScale = targetH / maxDim;
          group.scale.setScalar(modelScale);
          // Center the model on the origin (keep its base near y=0.2 like planes).
          group.position.set(-center.x * modelScale, 0.2 - center.y * modelScale, -center.z * modelScale);
          group.userData.baseY = group.position.y;
          group.userData.baseRotY = 0;
          // Optional tint: recolor the whole model (e.g. gold 0xffd700).
          if (cfg.tint != null) {
            group.traverse(function (obj) {
              if (obj.isMesh && obj.material) {
                obj.material = obj.material.clone();
                obj.material.color.set(cfg.tint);
                if ('metalness' in obj.material) obj.material.metalness = 0.85;
                if ('roughness' in obj.material) obj.material.roughness = 0.35;
              }
            });
          }
          model3d = group;
          tapTarget = group;
          scene.add(group);
          // Play the model's own animations (if any) on a loop.
          if (info.gltf && info.gltf.animations && info.gltf.animations.length) {
            mixer = new THREE.AnimationMixer(group);
            info.gltf.animations.forEach(function (clip) {
              mixer.clipAction(clip).play();
            });
          }
          if (cfg.onAssetReady) cfg.onAssetReady(info);
          if (startPending) { startPending = false; doStart(); }
          return;
        }
        planeTex = tex;
        var aspect = info.w / info.h;
        var sz = planeSizeFor(aspect);
        if (coverFit) { sz.w *= 1.12; sz.h *= 1.12; } // oversize so it covers while orbiting
        plane = new THREE.Mesh(
          new THREE.PlaneGeometry(sz.w, sz.h),
          new THREE.MeshBasicMaterial({ map: tex })
        );
        plane.rotation.y = -0.05;
        plane.position.set(0, 0.2, 0);
        plane.userData.baseY = 0.2;
        plane.userData.baseRotY = -0.05;
        tapTarget = plane;
        scene.add(plane);
        if (cfg.onAssetReady) cfg.onAssetReady(info);
        if (startPending) { startPending = false; doStart(); }
      }, function (err) {
        assetPending = false;
        if (cfg.onError) cfg.onError(err);
        if (startPending) { startPending = false; doStart(); }
      });
    }

    function setTapTarget(obj) { tapTarget = obj; }
    function spin() {
      var obj = model3d || plane;
      if (!obj) return;
      spawnBurst(obj.position);
      spinBoost = 1.0;
    }
    function setRotateMode(m) { rotateMode = m; }

    // ---- interaction: drag to orbit, tap asset to burst ----
    var dragging = false, lastX = 0, lastY = 0, downAt = 0, downX = 0, downY = 0;
    var ray = new THREE.Raycaster();
    var ptr = new THREE.Vector2();
    function setPtr(e) {
      var r = renderer.domElement.getBoundingClientRect();
      var x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
      var y = (e.touches ? e.touches[0].clientY : e.clientY) - r.top;
      ptr.x = (x / r.width) * 2 - 1;
      ptr.y = -(y / r.height) * 2 + 1;
      return { x: x, y: y };
    }
    function onDown(e) {
      dragging = true;
      var p = setPtr(e);
      lastX = downX = p.x; lastY = downY = p.y; downAt = Date.now();
    }
    function onMove(e) {
      if (!dragging) return;
      var p = setPtr(e);
      orbit.az -= (p.x - lastX) * 0.008;
      orbit.pol -= (p.y - lastY) * 0.006;
      orbit.pol = Math.max(0.35, Math.min(2.4, orbit.pol));
      lastX = p.x; lastY = p.y;
      applyCamera();
    }
    function onUp(e) {
      dragging = false;
      if (Date.now() - downAt < 250) {
        setPtr(e.changedTouches ? { touches: e.changedTouches } : e);
        ray.setFromCamera(ptr, camera);
        if (tapTarget && ray.intersectObject(tapTarget, false).length) {
          spawnBurst(tapTarget.position);
          spinBoost = 1.0;
        }
      }
    }
    var el = renderer.domElement;
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", function () { dragging = false; });
    el.style.touchAction = "none";

    // ---- resize ----
    function resize() {
      var w = container.clientWidth || W, h = container.clientHeight || H;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener("resize", resize);

    // ---- loop ----
    // NOTE: the render loop must NOT run while an SVGA asset is still
    // loading — the SVGA parser (Web Worker) never completes while the
    // loop hogs the main thread. So start() waits for a pending asset.
    var clock = new THREE.Clock();
    var raf = null, running = false;
    var frames = 0, fps = 0, fpsT = 0;
    var idleSway = true;
    var assetPending = false, startPending = false;
    function doStart() {
      if (running) return;
      running = true; clock.start(); tick();
    }
    function setSway(on) { idleSway = !!on; }
    function tick() {
      if (!running) return;
      raf = requestAnimationFrame(tick);
      var dt = Math.min(clock.getDelta(), 0.05);
      var t = clock.elapsedTime;
      // asset: rotate + float (+ spin boost) — plane or 3D model, whichever is loaded
      var assetObj = model3d || plane;
      if (assetObj) {
        if (rotateMode === "sway") {
          // gentle 3D tilt, always visible (never edge-on)
          assetObj.rotation.y = (assetObj.userData.baseRotY || 0) + Math.sin(t * rotateSpeed) * 0.45;
          assetObj.rotation.x = Math.sin(t * rotateSpeed * 0.7) * 0.06;
        } else if (rotateMode === "spin") {
          // full 360° turntable
          assetObj.rotation.y += dt * (rotateSpeed + spinBoost * 5.0);
          assetObj.rotation.x = 0;
        } else if (rotateMode === "off") {
          // fully stable: flat, facing the camera, no tilt at all
          assetObj.rotation.y = 0;
          assetObj.rotation.x = 0;
        }
        if (doFloat) assetObj.position.y = assetObj.userData.baseY + Math.sin(t * 1.2) * 0.12;
        spinBoost = Math.max(0, spinBoost - dt * 0.7);
        // canvas textures (SVGA) need a refresh each frame
        if (planeTex && planeTex.isCanvasTexture) planeTex.needsUpdate = true;
      }
      // GLB model animations
      if (mixer) mixer.update(dt);
      // dust: slow drift + twinkle
      dust.rotation.y += dt * 0.02;
      var pos = dust.geometry.attributes.position;
      for (var i = 0; i < P_COUNT; i++) {
        pos.array[i * 3 + 1] += Math.sin(t * 0.7 + pSeed[i]) * 0.0012;
      }
      pos.needsUpdate = true;
      // bursts: expand + fade
      for (var b = bursts.length - 1; b >= 0; b--) {
        var br = bursts[b];
        br.life -= dt * 0.9;
        var bp = br.pts.geometry.attributes.position;
        for (var j = 0; j < br.vel.length; j++) {
          bp.array[j * 3] += br.vel[j].x * dt;
          bp.array[j * 3 + 1] += br.vel[j].y * dt;
          bp.array[j * 3 + 2] += br.vel[j].z * dt;
          br.vel[j].multiplyScalar(1 - dt * 1.4);
        }
        bp.needsUpdate = true;
        br.pts.material.opacity = Math.max(0, br.life);
        if (br.life <= 0) {
          scene.remove(br.pts);
          br.pts.geometry.dispose();
          br.pts.material.dispose();
          bursts.splice(b, 1);
        }
      }
      // idle camera sway when not dragging
      if (!dragging && idleSway) {
        orbit.az += dt * 0.05;
        applyCamera();
      }
      renderer.render(scene, camera);
      frames++;
      if (t - fpsT >= 1) { fps = frames; frames = 0; fpsT = t; }
    }

    // load the first asset (if any) right away
    if (cfg.asset) setAsset(cfg.asset);

    return {
      renderer: renderer, scene: scene, camera: camera,
      orbit: orbit, applyCamera: applyCamera,
      setAsset: setAsset, spin: spin, setTapTarget: setTapTarget,
      setSway: setSway, setRotateMode: setRotateMode, spawnBurst: spawnBurst,
      start: function () {
        if (assetPending) { startPending = true; return; } // wait for the asset, then auto-start
        doStart();
      },
      stop: function () { running = false; if (raf) cancelAnimationFrame(raf); },
      resize: resize,
      fps: function () { return fps; },
      assetInfo: function () { return planeInfo; },
      webglOK: function () { return !!renderer.getContext(); }
    };
  }

  global.DVXCore = { create: create, loadAsset: loadAsset };
})(window);
