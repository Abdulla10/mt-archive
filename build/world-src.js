// Mystery World — المدينة ثلاثية الأبعاد (Three.js). تصميم أصلي كامل مرسوم بالكود، مو خريطة اللعبة
// المدينة مولّدة بشكل ثابت (نفس الشكل لكل زائر) على شبكة ١٠×١٠ خانات (A–J × 1–10)، والأماكن تنحط عليها من بيانات الموقع
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const S = 4;                 // كل وحدة في المدينة = ٤ وحدات في المشهد
const SIZE = 100 * S;
const GOLD = 0xd8b45a, GREEN = 0x0e9f6e;
const KCOL = { hq: 0xd8b45a, hospital: 0xff6b6b, court: 0x9db4ff, police: 0x4da3ff, gov: 0xb69cff, gang: 0xff8f3d, public: 0x5ee0a8, other: 0xcfd8d3 };

// رقم عشوائي ثابت (نفس المدينة كل مرة)
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ---- توليد المدينة (نفس البيانات للنسخة ثلاثية الأبعاد والنسخة المسطحة) ----
export function cityPlan() {
  const R = rng(20261221), B = [], parks = [], plazas = [];
  const PARK = new Set(['E5', 'F5', 'B8', 'H2']), PLAZA = new Set(['E6', 'F6']);
  for (let cx = 0; cx < 10; cx++) for (let cz = 0; cz < 10; cz++) {
    const lot = String.fromCharCode(65 + cx) + (cz + 1);
    const x0 = cx * 10 + 1.1, z0 = cz * 10 + 1.1, w = 7.8;     // الخانة ناقص الشوارع
    if (PARK.has(lot)) { parks.push({ x: x0, z: z0, w }); continue; }
    if (PLAZA.has(lot)) { plazas.push({ x: x0, z: z0, w }); continue; }
    // كثافة وطول المباني: وسط المدينة أطول، والأطراف أوطى
    const dc = Math.hypot(cx - 4.5, cz - 4.5) / 6.4;
    const tall = Math.max(0.12, 1 - dc);
    const split = R() < 0.5 ? 2 : (R() < 0.6 ? 3 : 1);
    const cell = w / split;
    for (let i = 0; i < split; i++) for (let j = 0; j < split; j++) {
      if (R() < 0.08) continue;
      const pad = 0.35 + R() * 0.5;
      const bw = cell - pad * 2, bd = cell - pad * 2;
      const h = (1.2 + R() * 3) * (1 + tall * tall * (split === 1 ? 9 : 5)) * (R() < 0.06 ? 1.7 : 1);
      B.push({ x: x0 + i * cell + pad, z: z0 + j * cell + pad, w: bw, d: bd, h, lot, hue: R(), tone: R() });
    }
  }
  return { buildings: B, parks, plazas };
}

// شادر الشبابيك: الشبابيك مرسومة حسب مكان البيكسل في المشهد، وتنور بالليل (بعضها مطفي)
function windowMaterial(uni) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.18 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uNight = uni.uNight;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 wpI = vec4(transformed,1.0);\n#ifdef USE_INSTANCING\nwpI = instanceMatrix * wpI;\n#endif\nvWP = (modelMatrix * wpI).xyz; vWN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; varying vec3 vWP; varying vec3 vWN;\nfloat h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float side = 1.0 - step(0.5, abs(vWN.y));
        float u = (abs(vWN.x) > 0.5 ? vWP.z : vWP.x) / 4.4; float v = (vWP.y - 2.0) / 5.2;
        vec2 cellId = floor(vec2(u, v)); vec2 f = fract(vec2(u, v));
        float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.25, f.y) * step(f.y, 0.75) * step(0.0, v) * side;
        float lit = step(0.5, h21(cellId + floor(vWP.xz * 0.02)));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55, win);
        totalEmissiveRadiance += win * lit * uNight * vec3(1.0, 0.78, 0.45) * 1.25;
        totalEmissiveRadiance += win * (1.0 - lit) * uNight * vec3(0.04, 0.09, 0.08);
        totalEmissiveRadiance += uNight * diffuseColor.rgb * 0.22;`);
  };
  return m;
}

function labelTex(text, sub, color = '#d8b45a') {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 512; c.height = 160;
  x.direction = 'rtl'; x.textAlign = 'center';
  x.fillStyle = 'rgba(4,16,12,.86)'; const r = 26; x.beginPath(); x.roundRect(8, 8, 496, sub ? 140 : 100, r); x.fill();
  x.strokeStyle = color; x.lineWidth = 4; x.stroke();
  x.fillStyle = '#fff'; x.font = '800 44px Alexandria, "IBM Plex Sans Arabic", sans-serif';
  let t = text; while (x.measureText(t).width > 460 && t.length > 3) t = t.slice(0, -2); if (t !== text) t += '…';
  x.fillText(t, 256, 72);
  if (sub) { x.fillStyle = color; x.font = '600 30px "IBM Plex Sans Arabic", sans-serif'; x.fillText(sub, 256, 122); }
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; return tx;
}

export function webglOK() { try { const c = document.createElement('canvas'); return !!(window.WebGL2RenderingContext && c.getContext('webgl2')) || !!c.getContext('webgl'); } catch { return false; } }

export function mount(el, opt = {}) {
  const Q = { low: { pr: 1, shadow: false, lights: false, fps: 30 }, mid: { pr: Math.min(1.5, devicePixelRatio), shadow: false, lights: true, fps: 60 }, high: { pr: Math.min(2, devicePixelRatio), shadow: true, lights: true, fps: 60 } };
  let q = Q[opt.quality] ? opt.quality : 'mid';
  const renderer = new THREE.WebGLRenderer({ antialias: q !== 'low', powerPreference: 'high-performance' });
  renderer.setPixelRatio(Q[q].pr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = Q[q].shadow; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  el.appendChild(renderer.domElement);
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';

  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(0x061410, 0.0013); scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(45, 1, 1, 4000);
  camera.position.set(SIZE * 0.5 + 300, 400, SIZE * 0.5 + 380);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(SIZE / 2, 0, SIZE / 2); controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.47; controls.minDistance = 40; controls.maxDistance = 900; controls.screenSpacePanning = false;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

  // ---- الإضاءة ----
  const uni = { uNight: { value: 0 } };
  const hemi = new THREE.HemisphereLight(0xbfe8d6, 0x0a1a12, 0.9); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -280, right: 280, top: 280, bottom: -280, near: 10, far: 1200 }); sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target); sun.target.position.set(SIZE / 2, 0, SIZE / 2);
  const moon = new THREE.DirectionalLight(0x6f8fd8, 0.0); scene.add(moon, moon.target); moon.target.position.copy(sun.target.position);

  // ---- السما (تدرج يتغير مع الوقت) ----
  const skyU = { top: { value: new THREE.Color() }, bot: { value: new THREE.Color() } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6+0.15, 0.0, 1.0); gl_FragColor = vec4(mix(bot, top, h), 1.0); }' }));
  sky.position.set(SIZE / 2, 0, SIZE / 2); scene.add(sky);

  // ---- الأرض والبحر والشوارع ----
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x1c2a24, roughness: 0.95 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(SIZE + 120, SIZE + 120), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.position.set(SIZE / 2, -0.05, SIZE / 2); ground.receiveShadow = true; scene.add(ground);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: 0x0a2a2c, roughness: 0.25, metalness: 0.4 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(SIZE / 2, -0.6, SIZE / 2); scene.add(sea);
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x2a2f2d, roughness: 0.9 });
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xd8b45a, transparent: true, opacity: 0.55 });
  const roads = new THREE.Group(); scene.add(roads);
  for (let i = 0; i <= 10; i++) {
    for (const vert of [true, false]) {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(vert ? 2.2 * S : SIZE + 8, vert ? SIZE + 8 : 2.2 * S), roadMat);
      g.rotation.x = -Math.PI / 2; g.position.set(vert ? i * 10 * S : SIZE / 2, 0.02, vert ? SIZE / 2 : i * 10 * S); g.receiveShadow = true; roads.add(g);
      const l = new THREE.Mesh(new THREE.PlaneGeometry(vert ? 0.25 : SIZE + 8, vert ? SIZE + 8 : 0.25), lineMat);
      l.rotation.x = -Math.PI / 2; l.position.set(vert ? i * 10 * S : SIZE / 2, 0.05, vert ? SIZE / 2 : i * 10 * S); roads.add(l);
    }
  }
  // ---- المباني (كلها نسخ من مكعب واحد = سريعة) ----
  const plan = cityPlan();
  const bGeo = new THREE.BoxGeometry(1, 1, 1); bGeo.translate(0.5, 0.5, 0.5);
  const bMat = windowMaterial(uni);
  const blds = new THREE.InstancedMesh(bGeo, bMat, plan.buildings.length);
  blds.castShadow = true; blds.receiveShadow = true;
  const M = new THREE.Matrix4(), C = new THREE.Color();
  const pal = [0x1f3b31, 0x2b4a3e, 0x34433d, 0x3d3a33, 0x283a44, 0x46483f, 0x23302c];
  plan.buildings.forEach((b, i) => {
    M.makeScale(b.w * S, b.h * S, b.d * S).setPosition(b.x * S, 0, b.z * S); blds.setMatrixAt(i, M);
    C.setHex(pal[Math.floor(b.hue * pal.length)]).offsetHSL(0, 0, (b.tone - 0.5) * 0.06); blds.setColorAt(i, C);
  });
  scene.add(blds);
  // أسطح ذهبية خفيفة لأطول المباني
  const tops = plan.buildings.filter(b => b.h > 18);
  const roofMat = new THREE.MeshStandardMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.15, metalness: 0.8, roughness: 0.35 });
  const roofs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.35, 1), roofMat, Math.max(1, tops.length));
  tops.forEach((b, i) => { M.makeScale(b.w * S * 0.7, 1, b.d * S * 0.7).setPosition((b.x + b.w / 2) * S, b.h * S + 0.6, (b.z + b.d / 2) * S); roofs.setMatrixAt(i, M); });
  roofs.count = tops.length; scene.add(roofs);
  // الحدائق والساحات
  const parkMat = new THREE.MeshStandardMaterial({ color: 0x1f5a3c, roughness: 1 });
  const plazaMat = new THREE.MeshStandardMaterial({ color: 0x3a3a33, roughness: 0.8 });
  const treeGeo = new THREE.ConeGeometry(1.6, 5, 7); treeGeo.translate(0, 3.2, 0);
  const trees = [];
  const R = rng(77);
  for (const p of plan.parks) { const m = new THREE.Mesh(new THREE.BoxGeometry(p.w * S, 0.3, p.w * S), parkMat); m.position.set((p.x + p.w / 2) * S, 0.15, (p.z + p.w / 2) * S); m.receiveShadow = true; scene.add(m); for (let i = 0; i < 26; i++) trees.push([(p.x + 0.6 + R() * (p.w - 1.2)) * S, (p.z + 0.6 + R() * (p.w - 1.2)) * S, 0.8 + R() * 0.6]); }
  for (const p of plan.plazas) { const m = new THREE.Mesh(new THREE.BoxGeometry(p.w * S, 0.2, p.w * S), plazaMat); m.position.set((p.x + p.w / 2) * S, 0.1, (p.z + p.w / 2) * S); m.receiveShadow = true; scene.add(m); }
  // نافورة الساحة الكبيرة
  { const f = new THREE.Mesh(new THREE.CylinderGeometry(9, 10, 1.2, 40), new THREE.MeshStandardMaterial({ color: 0x0e3b30, metalness: 0.3, roughness: 0.4 })); f.position.set(60 * S - 0.5 * S, 0.6, 55.5 * S); scene.add(f);
    const gold = new THREE.Mesh(new THREE.TorusGeometry(9.5, 0.4, 8, 48), roofMat); gold.rotation.x = Math.PI / 2; gold.position.set(f.position.x, 1.25, f.position.z); scene.add(gold); }
  const treeMesh = new THREE.InstancedMesh(treeGeo, new THREE.MeshStandardMaterial({ color: 0x1d6b45, roughness: 0.9 }), trees.length);
  trees.forEach(([x, z, s], i) => { M.makeScale(s, s, s).setPosition(x, 0, z); treeMesh.setMatrixAt(i, M); }); treeMesh.castShadow = true; scene.add(treeMesh);
  // أعمدة الإنارة (تنور بالليل)
  const lampPos = [];
  for (let i = 0; i <= 10; i++) for (let j = 0; j < 10; j++) { lampPos.push([i * 10 * S + 3.4, (j * 10 + 5) * S]); lampPos.push([(j * 10 + 5) * S, i * 10 * S + 3.4]); }
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffd28a });
  const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.7, 8, 6), lampMat, lampPos.length);
  lampPos.forEach(([x, z], i) => { M.makeTranslation(x, 5, z); lamps.setMatrixAt(i, M); }); scene.add(lamps);

  // ---- شبكة الخانات (A–J × 1–10) ----
  const gridG = new THREE.Group(); scene.add(gridG);
  for (let i = 0; i < 10; i++) {
    for (const [txt, x, z] of [[String.fromCharCode(65 + i), (i * 10 + 5) * S, -14], [String(i + 1), -14, (i * 10 + 5) * S]]) {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
      g.fillStyle = 'rgba(216,180,90,.9)'; g.font = '800 84px Alexandria, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 64, 70);
      const t = new THREE.CanvasTexture(c); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false })); sp.scale.set(16, 16, 1); sp.position.set(x, 4, z); gridG.add(sp);
    }
  }
  gridG.visible = !!opt.grid;

  // ---- الأماكن ----
  const pins = new THREE.Group(); scene.add(pins);
  let pinObjs = [], hot = new Set(), selected = null;
  function clearPins() { for (const o of pinObjs) { o.group.traverse(x => { x.geometry?.dispose?.(); if (x.material) { x.material.map?.dispose?.(); x.material.dispose?.(); } }); pins.remove(o.group); } pinObjs = []; }
  function setPlaces(list, hotIds = []) {
    clearPins(); hot = new Set(hotIds);
    for (const p of list) {
      const col = KCOL[p.kind] || KCOL.other, g = new THREE.Group();
      const x = p.x * S, z = p.z * S;
      const tall = 80;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, tall, 12, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, depthWrite: false }));
      beam.position.set(x, tall / 2, z);
      const head = new THREE.Mesh(new THREE.OctahedronGeometry(5.5), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.65, metalness: 0.5, roughness: 0.3 }));
      head.position.set(x, tall + 4, z);
      const ring = new THREE.Mesh(new THREE.RingGeometry(8, 10.5, 48), new THREE.MeshBasicMaterial({ color: hot.has(p.id) ? 0xff5a5f : col, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.3, z);
      const lab = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex(p.name, p.kindName + (p.status === 'confirmed' ? '' : ' · غير مؤكد'), '#' + col.toString(16).padStart(6, '0')), depthTest: false, transparent: true }));
      lab.scale.set(70, 21.9, 1); lab.position.set(x, tall + 24, z); lab.renderOrder = 10;
      g.add(beam, head, ring, lab); g.userData.id = p.id; pins.add(g);
      pinObjs.push({ id: p.id, group: g, head, ring, lab, beam, x, z, p });
    }
    applyLayers();
  }
  let layers = { labels: true, kinds: {} };
  function applyLayers() { for (const o of pinObjs) { o.group.visible = layers.kinds[o.p.kind] !== false; o.lab.visible = layers.labels; } gridG.visible = !!layers.grid; }
  function setLayer(k, v) { if (k === 'labels' || k === 'grid') layers[k] = v; else layers.kinds[k] = v; applyLayers(); }

  // ---- الوقت: ليل ونهار ----
  let tod = opt.tod ?? (((Date.now() / 36e5) + 4) % 24) / 24;   // وقت الإمارات الحين
  let cycle = false;
  const cDay = { top: new THREE.Color(0x2f6fa8), bot: new THREE.Color(0xbfd6d8), fog: new THREE.Color(0xa9c2bd) };
  const cDusk = { top: new THREE.Color(0x1b2b4a), bot: new THREE.Color(0xd98a4e), fog: new THREE.Color(0x6a4a3a) };
  const cNight = { top: new THREE.Color(0x020807), bot: new THREE.Color(0x0b2019), fog: new THREE.Color(0x061410) };
  const tmp = { a: new THREE.Color(), b: new THREE.Color(), c: new THREE.Color() };
  function applyTime() {
    const ang = (tod - 0.25) * Math.PI * 2;               // ٦ الصبح = شروق
    const h = Math.sin(ang);                              // ارتفاع الشمس
    const day = THREE.MathUtils.smoothstep(h, -0.12, 0.25), dusk = Math.max(0, 1 - Math.abs(h) / 0.28) * (h > -0.3 ? 1 : 0);
    sun.position.set(SIZE / 2 + Math.cos(ang) * 700, Math.max(20, h * 700), SIZE / 2 + 260);
    sun.intensity = 2.4 * day; moon.intensity = 1.1 * (1 - day); moon.position.set(SIZE / 2 - Math.cos(ang) * 600, 500, SIZE / 2 - 200);
    hemi.intensity = 0.5 + 0.5 * day;
    const mix3 = (k) => tmp[k === 'top' ? 'a' : k === 'bot' ? 'b' : 'c'].copy(cNight[k]).lerp(cDay[k], day).lerp(cDusk[k], dusk * 0.7);
    skyU.top.value.copy(mix3('top')); skyU.bot.value.copy(mix3('bot')); fog.color.copy(mix3('fog'));
    uni.uNight.value = 1 - day;
    lampMat.color.setScalar(0.25 + 0.75 * (1 - day)).multiply(new THREE.Color(0xffd28a));
    lamps.visible = Q[q].lights || day < 0.5;
    renderer.toneMappingExposure = 0.85 + 0.3 * day;
    fog.density = 0.0005 + 0.0009 * (1 - day);
  }
  applyTime();

  // ---- التحكم بالكاميرا ----
  let anim = null;
  function flyTo(tx, tz, dist = 160, top = false) {
    const from = { p: camera.position.clone(), t: controls.target.clone() };
    const to = { t: new THREE.Vector3(tx, 0, tz), p: top ? new THREE.Vector3(tx + 0.01, dist * 2.2, tz + 0.01) : new THREE.Vector3(tx + dist * 0.75, dist * 0.85, tz + dist) };
    anim = { from, to, t0: performance.now(), dur: 900 };
  }
  let mode = '3d';
  function setView(v) {
    mode = v;
    if (v === 'top') { controls.maxPolarAngle = 0.02; flyTo(controls.target.x, controls.target.z, 260, true); }
    else { controls.maxPolarAngle = Math.PI * 0.47; flyTo(controls.target.x, controls.target.z, 220); }
  }
  function focus(pid) {
    const o = pinObjs.find(x => x.id === pid); if (!o) return false;
    selected = pid; flyTo(o.x, o.z, mode === 'top' ? 160 : 230, mode === 'top'); return true;
  }
  function home() { selected = null; flyTo(SIZE / 2, SIZE / 2, mode === 'top' ? 300 : 400, mode === 'top'); }

  // ---- الضغط على مكان ----
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    const r = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hits = ray.intersectObjects(pinObjs.flatMap(o => o.group.visible ? [o.head, o.lab, o.beam] : []), false);
    if (hits.length) { const g = hits[0].object.parent; opt.onPick?.(g.userData.id); }
    else if (opt.onGround) { const gh = ray.intersectObject(ground); if (gh.length) opt.onGround(gh[0].point.x / S, gh[0].point.z / S); }
  });

  // ---- الرسم ----
  let W = 0, H = 0, running = true, last = 0, visible = true;
  // مركز الصورة يكون في المساحة الفاضية (جنب اللوحة أو فوقها)، مو تحتها
  function resize() {
    const r = el.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height); renderer.setSize(W, H, false); camera.aspect = W / H;
    const o = opt.offset?.() || { x: 0, y: 0 };
    if (o.x || o.y) camera.setViewOffset(W + Math.abs(o.x), H + o.y, o.x > 0 ? o.x : 0, o.y, W, H); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(el); resize();
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; }); io.observe(el);
  const onVis = () => { running = document.visibilityState === 'visible'; };
  document.addEventListener('visibilitychange', onVis);
  let frames = 0, fpsT = performance.now(), fps = 0;
  renderer.setAnimationLoop(now => {
    if (!running || !visible) return;
    if (now - last < 1000 / Q[q].fps - 1) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (cycle) { tod = (tod + dt / 60) % 1; applyTime(); opt.onTime?.(tod); }
    if (anim) { const k = Math.min(1, (now - anim.t0) / anim.dur), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; camera.position.lerpVectors(anim.from.p, anim.to.p, e); controls.target.lerpVectors(anim.from.t, anim.to.t, e); if (k >= 1) anim = null; }
    const s = 1 + Math.sin(now / 300) * 0.18;
    for (const o of pinObjs) {
      o.head.rotation.y = now / 900;
      if (hot.has(o.id) || o.id === selected) { o.ring.scale.setScalar(o.id === selected ? 1.35 : s); }
      else o.ring.scale.setScalar(1);
    }
    controls.update();
    renderer.render(scene, camera);
    frames++; if (now - fpsT > 1000) { fps = frames; frames = 0; fpsT = now; }
  });

  function setQuality(v) {
    if (!Q[v]) return; q = v;
    renderer.setPixelRatio(Q[q].pr); renderer.shadowMap.enabled = Q[q].shadow; sun.castShadow = Q[q].shadow;
    scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    resize(); applyTime();
  }
  setQuality(q);
  return {
    setPlaces, setLayer, focus, home, setView, setQuality, refit: () => resize(),
    setTime: v => { tod = ((v % 1) + 1) % 1; applyTime(); }, getTime: () => tod, setCycle: v => { cycle = !!v; },
    fps: () => fps,
    shot: () => { renderer.render(scene, camera); return renderer.domElement.toDataURL('image/jpeg', 0.85); },
    destroy() { renderer.setAnimationLoop(null); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', onVis); controls.dispose(); clearPins(); scene.traverse(o => { o.geometry?.dispose?.(); if (o.material) { o.material.map?.dispose?.(); o.material.dispose?.(); } }); renderer.dispose(); renderer.domElement.remove(); },
  };
}

// ---- النسخة المسطحة (للأجهزة الضعيفة أو بدون WebGL) ----
export function mount2d(el, opt = {}) {
  const cv = document.createElement('canvas'); el.appendChild(cv); cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  const x = cv.getContext('2d'), plan = cityPlan();
  let places = [], hot = new Set(), sel = null, view = { s: 1, ox: 0, oy: 0 }, W = 0, H = 0, layers = { labels: true, grid: !!opt.grid, kinds: {} };
  const col = k => '#' + (KCOL[k] || KCOL.other).toString(16).padStart(6, '0');
  function fit() { const r = el.getBoundingClientRect(); W = r.width; H = r.height; const d = devicePixelRatio || 1; cv.width = W * d; cv.height = H * d; x.setTransform(d, 0, 0, d, 0, 0); const s = Math.min(W, H) / 112; view = { s, ox: (W - 100 * s) / 2, oy: (H - 100 * s) / 2 }; draw(); }
  const P = (u, v) => [view.ox + u * view.s, view.oy + v * view.s];
  function draw() {
    x.fillStyle = '#0a2a2c'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#16231e'; const [a, b] = P(-2, -2); x.fillRect(a, b, 104 * view.s, 104 * view.s);
    x.fillStyle = '#2a2f2d'; for (let i = 0; i <= 10; i++) { const [p] = P(i * 10 - 1.1, 0); x.fillRect(p, view.oy - 2, 2.2 * view.s, 100 * view.s + 4); const [, q] = P(0, i * 10 - 1.1); x.fillRect(view.ox - 2, q, 100 * view.s + 4, 2.2 * view.s); }
    x.fillStyle = '#1f5a3c'; for (const p of plan.parks) { const [u, v] = P(p.x, p.z); x.fillRect(u, v, p.w * view.s, p.w * view.s); }
    x.fillStyle = '#3a3a33'; for (const p of plan.plazas) { const [u, v] = P(p.x, p.z); x.fillRect(u, v, p.w * view.s, p.w * view.s); }
    for (const bd of plan.buildings) { const [u, v] = P(bd.x, bd.z); const l = Math.min(1, bd.h / 40); x.fillStyle = `rgb(${30 + l * 40},${52 + l * 50},${44 + l * 36})`; x.fillRect(u, v, bd.w * view.s, bd.d * view.s); }
    if (layers.grid) { x.fillStyle = 'rgba(216,180,90,.9)'; x.font = `800 ${Math.max(10, view.s * 3)}px Alexandria, sans-serif`; x.textAlign = 'center'; for (let i = 0; i < 10; i++) { const [u] = P(i * 10 + 5, 0); x.fillText(String.fromCharCode(65 + i), u, view.oy - 4); const [, v] = P(0, i * 10 + 5); x.fillText(String(i + 1), view.ox - view.s * 3, v + 4); } }
    for (const p of places) {
      if (layers.kinds[p.kind] === false) continue;
      const [u, v] = P(p.x, p.z), r = Math.max(6, view.s * 1.6);
      if (hot.has(p.id) || p.id === sel) { x.strokeStyle = p.id === sel ? '#fff' : '#ff5a5f'; x.lineWidth = 3; x.beginPath(); x.arc(u, v, r + 6, 0, 7); x.stroke(); }
      x.fillStyle = col(p.kind); x.beginPath(); x.arc(u, v, r, 0, 7); x.fill(); x.strokeStyle = '#04100c'; x.lineWidth = 2; x.stroke();
      if (layers.labels) { x.font = '700 13px Alexandria, sans-serif'; x.textAlign = 'center'; x.lineWidth = 4; x.strokeStyle = 'rgba(4,16,12,.9)'; x.strokeText(p.name, u, v - r - 6); x.fillStyle = '#fff'; x.fillText(p.name, u, v - r - 6); }
    }
  }
  // تكبير وتحريك باللمس والماوس
  let drag = null, pinch = null; const pts = new Map();
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.offsetX, e.offsetY]); drag = { x: e.offsetX, y: e.offsetY, ox: view.ox, oy: view.oy, moved: false }; if (pts.size === 2) { const [p1, p2] = [...pts.values()]; pinch = { d: Math.hypot(p1[0] - p2[0], p1[1] - p2[1]), s: view.s }; } });
  cv.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (pinch && pts.size === 2) { const [p1, p2] = [...pts.values()]; zoom(Math.hypot(p1[0] - p2[0], p1[1] - p2[1]) / pinch.d * pinch.s / view.s, (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2); return; }
    if (drag) { const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y; if (Math.hypot(dx, dy) > 4) drag.moved = true; view.ox = drag.ox + dx; view.oy = drag.oy + dy; draw(); }
  });
  cv.addEventListener('pointerup', e => {
    pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
    if (drag && !drag.moved) { const u = (e.offsetX - view.ox) / view.s, v = (e.offsetY - view.oy) / view.s; const hit = places.filter(p => layers.kinds[p.kind] !== false).find(p => Math.hypot(p.x - u, p.z - v) < Math.max(3, 9 / view.s)); if (hit) opt.onPick?.(hit.id); else opt.onGround?.(u, v); }
    drag = null;
  });
  function zoom(f, cx, cy) { const ns = Math.max(2, Math.min(40, view.s * f)); const k = ns / view.s; view.ox = cx - (cx - view.ox) * k; view.oy = cy - (cy - view.oy) * k; view.s = ns; draw(); }
  cv.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 0.87, e.offsetX, e.offsetY); }, { passive: false });
  const ro = new ResizeObserver(fit); ro.observe(el); fit();
  return {
    setPlaces(L, h = []) { places = L; hot = new Set(h); draw(); },
    setLayer(k, v) { if (k === 'labels' || k === 'grid') layers[k] = v; else layers.kinds[k] = v; draw(); },
    focus(id) { const p = places.find(x => x.id === id); if (!p) return false; sel = id; view.s = Math.max(view.s, Math.min(W, H) / 40); view.ox = W / 2 - p.x * view.s; view.oy = H / 2 - p.z * view.s; draw(); return true; },
    home() { sel = null; fit(); }, setView() {}, setQuality() {}, setTime() {}, getTime: () => 0.5, setCycle() {}, fps: () => 0,
    shot: () => cv.toDataURL('image/jpeg', 0.85),
    destroy() { ro.disconnect(); cv.remove(); },
  };
}
