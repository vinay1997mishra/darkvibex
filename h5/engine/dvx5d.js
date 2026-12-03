/* DarkVibeX 5D Immersive Engine — BASE (v1)
 * Three.js + WebGL. Reusable core for gifts, VIP vehicles, frames,
 * entry effects and games. No WebGPU yet (not in all phone WebViews);
 * WebGL is the safe base. The 5D layers:
 *   1. 3D Objects   — real geometry, lights, materials
 *   2. 4D Motion    — cinematic animation + camera tracking
 *   3. Depth        — perspective camera + fog + layered z-depth
 *   4. Environment  — gold-dust particles, bursts, glow
 *   5. Interactive  — drag to orbit, tap to react
 * Usage:
 *   const eng = DVX5D.create(document.getElementById('stage'), {
 *     coinTexture: 'gold-coin.jpg'   // optional, else $$ is drawn on canvas
 *   });
 *   eng.addCoin();        // 3D gold coin hero object
 *   eng.start();          // begin the render loop
 *   eng.stop();           // stop the render loop
 */
(function (global) {
  "use strict";

  var THREE = global.THREE;
  if (!THREE) throw new Error("DVX5D needs THREE (three.min.js) loaded first.");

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
    var t = new THREE.CanvasTexture(c);
    return t;
  }

  // Gold $$ face texture for the coin caps (same $$ coin as the app).
  function makeCoinFaceTexture() {
    var c = document.createElement("canvas");
    c.width = c.height = 512;
    var g = c.getContext("2d");
    // bright gold disc
    var grad = g.createRadialGradient(256, 256, 40, 256, 256, 256);
    grad.addColorStop(0, "#FFF3C4");
    grad.addColorStop(0.55, "#FFD700");
    grad.addColorStop(1, "#C9960A");
    g.fillStyle = grad;
    g.beginPath(); g.arc(256, 256, 256, 0, Math.PI * 2); g.fill();
    // thin rim
    g.strokeStyle = "rgba(120,72,0,0.55)";
    g.lineWidth = 10;
    g.beginPath(); g.arc(256, 256, 238, 0, Math.PI * 2); g.stroke();
    // big $$ in bright gold — near-white gold so it pops on the face
    g.fillStyle = "#FFF6C8";
    g.font = "900 260px Arial, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.shadowColor = "rgba(120,72,0,0.6)";
    g.shadowBlur = 10;
    g.shadowOffsetY = 6;
    g.fillText("$$", 256, 268);
    g.shadowColor = "transparent";
    g.strokeStyle = "rgba(160,100,0,0.5)";
    g.lineWidth = 4;
    g.strokeText("$$", 256, 268);
    var t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    return t;
  }

  // ---------- engine ----------
  function create(container, opts) {
    opts = opts || {};
    var W = container.clientWidth || 720;
    var H = container.clientHeight || 1280;

    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    var renderScale = opts.renderScale || 1; // <1 renders softer but much faster (for recordings)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * renderScale);
    renderer.setSize(W, H);
    renderer.setClearColor(0x000000, 0); // transparent: CSS purple-gold shows through
    container.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x1a1230, 9, 24); // depth

    var camera = new THREE.PerspectiveCamera(50, W / H, 0.1, 100);
    var orbit = { az: 0.0, pol: 1.15, r: 7.2, target: new THREE.Vector3(0, 0.2, 0) };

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

    // lights (gold key + purple fill + ambient)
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
    var P_COUNT = opts.dust || 420;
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

    // ---- hero object: 3D gold coin ----
    var coin = null;
    var tapTarget = null; // what a tap raycasts (coin by default; demo pages can set their own)
    function setTapTarget(obj) { tapTarget = obj; }
    var spinBoost = 0;
    function addCoin() {
      if (coin) return coin;
      var face = makeCoinFaceTexture();
      var sideMat = new THREE.MeshStandardMaterial({ color: 0xd4a017, metalness: 0.95, roughness: 0.3 });
      var capMat = new THREE.MeshStandardMaterial({ map: face, metalness: 0.85, roughness: 0.28 });
      var geo = new THREE.CylinderGeometry(1.35, 1.35, 0.16, 64);
      coin = new THREE.Mesh(geo, [sideMat, capMat, capMat]);
      coin.rotation.x = Math.PI / 2 - 0.35; // face the camera, slightly tilted
      coin.position.set(0, 0.2, 0);
      coin.userData.baseY = 0.2;
      tapTarget = coin;
      scene.add(coin);
      // soft gold glow ring under the coin
      var ringGeo = new THREE.RingGeometry(1.55, 1.85, 64);
      var ringMat = new THREE.MeshBasicMaterial({
        color: 0xffd700, transparent: true, opacity: 0.28,
        side: THREE.DoubleSide, depthWrite: false
      });
      var ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -1.7;
      ring.name = "glowRing";
      scene.add(ring);
      return coin;
    }

    // ---- interaction: drag to orbit, tap coin to burst ----
    function spin() {
      if (!coin) return;
      spawnBurst(coin.position);
      spinBoost = 1.0;
    }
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
      // tap (not a drag): raycast the tap target -> burst + spin
      if (Date.now() - downAt < 250 && Math.hypot(downX - (e.changedTouches ? e.changedTouches[0].clientX : e.clientX), 0) < 1e9) {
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
    var clock = new THREE.Clock();
    var raf = null, running = false;
    var frames = 0, fps = 0, fpsT = 0;
    var idleSway = true;
    function setSway(on) { idleSway = !!on; }
    function tick() {
      if (!running) return;
      raf = requestAnimationFrame(tick);
      var dt = Math.min(clock.getDelta(), 0.05);
      var t = clock.elapsedTime;
      // coin: gentle float + spin (boost on tap)
      if (coin) {
        coin.rotation.z += dt * (0.55 + spinBoost * 5.0);
        coin.position.y = coin.userData.baseY + Math.sin(t * 1.4) * 0.16;
        spinBoost = Math.max(0, spinBoost - dt * 0.7);
      }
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
      // idle camera sway when not dragging (off during scripted cinematics)
      if (!dragging && idleSway) {
        orbit.az += dt * 0.05;
        applyCamera();
      }
      renderer.render(scene, camera);
      frames++;
      if (t - fpsT >= 1) { fps = frames; frames = 0; fpsT = t; }
    }

    return {
      renderer: renderer, scene: scene, camera: camera,
      orbit: orbit, applyCamera: applyCamera,
      addCoin: addCoin, spin: spin, setTapTarget: setTapTarget, setSway: setSway,
      spawnBurst: spawnBurst,
      start: function () { if (!running) { running = true; clock.start(); tick(); } },
      stop: function () { running = false; if (raf) cancelAnimationFrame(raf); },
      resize: resize,
      fps: function () { return fps; },
      webglOK: function () { return !!renderer.getContext(); }
    };
  }

  global.DVX5D = { create: create };
})(window);
