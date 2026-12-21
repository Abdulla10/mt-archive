// متحف البلدة ثلاثي الأبعاد (Three.js) — تصميم أصلي كله مرسوم بالكود: رخام وذهب وإضاءة، بدون نماذج أو صور منسوخة
// المحتوى من بيانات الموقع (القاعات والمعروضات تجي من /api/museum)
import * as THREE from 'three';

const GOLD = 0xc9a24a, WALL = 0x0c241b, DARK = 0x06120d;
const HALL_LEN = 34, HALL_W = 8, LOBBY_R = 9, H = 6;

function marbleTex(size = 512, base = '#0b1a14', vein = 'rgba(201,162,74,', seed = 7) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  x.fillStyle = base; x.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(255,255,255,${rnd() * 0.035})`; x.fillRect(rnd() * size, rnd() * size, 2, 2); }
  for (let v = 0; v < 9; v++) {
    x.strokeStyle = vein + (0.06 + rnd() * 0.12) + ')'; x.lineWidth = 0.6 + rnd() * 2.2; x.beginPath();
    let px = rnd() * size, py = 0; x.moveTo(px, py);
    while (py < size) { px += (rnd() - 0.5) * 60; py += 20 + rnd() * 40; x.lineTo(px, py); }
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function textTex(lines, w = 1024, h = 320, bg = '#08150f', font = '"Noto Kufi Arabic", "Alexandria", sans-serif') {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h); x.strokeStyle = '#c9a24a'; x.lineWidth = 6; x.strokeRect(10, 10, w - 20, h - 20);
  x.direction = 'rtl'; x.textAlign = 'center'; x.fillStyle = '#fff';
  let y = 0; const total = lines.reduce((a, l) => a + l.size * 1.35, 0); y = (h - total) / 2;
  for (const l of lines) {
    x.font = `${l.weight || 800} ${l.size}px ${font}`; x.fillStyle = l.color || '#fff';
    let t = String(l.text || ''); while (x.measureText(t).width > w - 80 && t.length > 3) t = t.slice(0, -2);
    if (t !== String(l.text || '')) t += '…';
    y += l.size * 1.1; x.fillText(t, w / 2, y); y += l.size * 0.25;
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; return tex;
}
function emblemTex(title, color = '#c9a24a') {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576; const x = c.getContext('2d');
  const g = x.createRadialGradient(512, 288, 40, 512, 288, 600); g.addColorStop(0, '#173d2e'); g.addColorStop(1, '#050d09'); x.fillStyle = g; x.fillRect(0, 0, 1024, 576);
  x.strokeStyle = color; x.lineWidth = 8; x.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i - Math.PI / 2; x.lineTo(512 + Math.cos(a) * 170, 270 + Math.sin(a) * 170); } x.closePath(); x.stroke();
  x.direction = 'rtl'; x.textAlign = 'center'; x.fillStyle = color; x.font = '900 120px "Noto Kufi Arabic", sans-serif'; x.fillText([...String(title)].find(ch => /\S/.test(ch)) || '★', 512, 315);
  x.fillStyle = '#fff'; x.font = '800 54px "Noto Kufi Arabic", sans-serif'; x.fillText(String(title).slice(0, 26), 512, 520);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function mount(root, data, ui) {
  const Q = { low: { pr: 1, aa: false, sh: false, lights: false }, medium: { pr: Math.min(1.5, devicePixelRatio || 1), aa: true, sh: false, lights: true }, high: { pr: Math.min(2, devicePixelRatio || 1), aa: true, sh: true, lights: true } }[ui.quality] || null;
  const q = Q || { pr: 1, aa: false, sh: false, lights: false };
  const renderer = new THREE.WebGLRenderer({ antialias: q.aa, powerPreference: 'high-performance' });
  renderer.setPixelRatio(q.pr); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = q.sh; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  root.appendChild(renderer.domElement); renderer.domElement.className = 'mu3d';
  const scene = new THREE.Scene(); scene.background = new THREE.Color(DARK); scene.fog = new THREE.Fog(DARK, 14, 46);
  const cam = new THREE.PerspectiveCamera(70, 1, 0.05, 80);
  const disposables = [];
  const mat = (o) => { const m = new THREE.MeshStandardMaterial(o); disposables.push(m); return m; };
  const geo = g => { disposables.push(g); return g; };

  // ---- الإضاءة ----
  scene.add(new THREE.HemisphereLight(0xfff2d6, 0x0a1a12, q.lights ? 0.55 : 1.1));
  const key = new THREE.PointLight(0xffd79a, q.lights ? 60 : 30, 26, 1.6); key.position.set(0, 5.2, 0); key.castShadow = q.sh; key.shadow.mapSize.set(1024, 1024); scene.add(key);

  // ---- البهو ----
  const floorTex = marbleTex(); floorTex.repeat.set(6, 6); disposables.push(floorTex);
  const floorMat = mat({ map: floorTex, roughness: 0.25, metalness: 0.15 });
  const lobbyFloor = new THREE.Mesh(geo(new THREE.CircleGeometry(LOBBY_R + 0.2, 64)), floorMat); lobbyFloor.rotation.x = -Math.PI / 2; lobbyFloor.receiveShadow = true; scene.add(lobbyFloor);
  const ring = new THREE.Mesh(geo(new THREE.RingGeometry(2.4, 2.6, 64)), mat({ color: GOLD, metalness: 1, roughness: 0.3, emissive: 0x3a2a08 })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; scene.add(ring);
  const wallMat = mat({ color: WALL, roughness: 0.85, side: THREE.DoubleSide });
  const half = Math.asin((HALL_W / 2) / LOBBY_R);
  for (let i = 0; i < 4; i++) {
    const th0 = i * Math.PI / 2 + half, len = Math.PI / 2 - 2 * half;
    const w = new THREE.Mesh(geo(new THREE.CylinderGeometry(LOBBY_R, LOBBY_R, H, 32, 1, true, th0, len)), wallMat); w.position.y = H / 2; w.receiveShadow = true; scene.add(w);
    const trim = new THREE.Mesh(geo(new THREE.CylinderGeometry(LOBBY_R - 0.02, LOBBY_R - 0.02, 0.12, 32, 1, true, th0, len)), mat({ color: GOLD, metalness: 1, roughness: 0.35, side: THREE.DoubleSide })); trim.position.y = 0.6; scene.add(trim);
    const trim2 = trim.clone(); trim2.position.y = H - 0.4; scene.add(trim2);
  }
  const ceil = new THREE.Mesh(geo(new THREE.CircleGeometry(LOBBY_R + 0.2, 48)), mat({ color: 0x040b08, roughness: 1 })); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; scene.add(ceil);
  const halo = new THREE.Mesh(geo(new THREE.TorusGeometry(3.2, 0.06, 8, 80)), mat({ color: GOLD, emissive: 0xc9a24a, emissiveIntensity: 0.9 })); halo.rotation.x = Math.PI / 2; halo.position.y = H - 0.15; scene.add(halo);
  // تمثال في النص: نجمة البلدة (شكل هندسي أصلي)
  const ped = new THREE.Mesh(geo(new THREE.CylinderGeometry(1.25, 1.35, 1, 8)), mat({ map: marbleTex(256, '#122a20', 'rgba(255,255,255,', 3), roughness: 0.3 })); ped.position.y = 0.5; ped.castShadow = ped.receiveShadow = true; scene.add(ped);
  const star = new THREE.Mesh(geo(new THREE.IcosahedronGeometry(0.75, 0)), mat({ color: GOLD, metalness: 1, roughness: 0.22, emissive: 0x2a1d05 })); star.position.y = 1.9; star.castShadow = true; scene.add(star);
  const orbit = new THREE.Mesh(geo(new THREE.TorusGeometry(1.05, 0.03, 8, 64)), mat({ color: GOLD, metalness: 1, roughness: 0.3 })); orbit.position.y = 1.9; scene.add(orbit);
  const welcome = new THREE.Mesh(geo(new THREE.PlaneGeometry(1.7, 0.53)), new THREE.MeshBasicMaterial({ map: textTex([{ text: 'متحف البلدة الغامضة', size: 92 }, { text: 'موقع معجبين غير رسمي', size: 44, weight: 500, color: '#c9a24a' }], 1024, 320) })); welcome.position.set(0, 0.5, 1.32); scene.add(welcome);
  const welcome2 = welcome.clone(); welcome2.position.set(0, 0.5, -1.32); welcome2.rotation.y = Math.PI; scene.add(welcome2);

  // ---- القاعات ----
  const halls = [], exhibits = [], pickables = [];
  const placeholder = textTex([{ text: '…', size: 120 }], 512, 288, '#0a1712');
  data.halls.forEach((hall, hi) => {
    const g = new THREE.Group(); g.rotation.y = -hi * Math.PI / 2; scene.add(g);   // ٠: قدّام (-z)، ١: يمين، ٢: ورا، ٣: يسار
    const fl = new THREE.Mesh(geo(new THREE.PlaneGeometry(HALL_W, HALL_LEN)), floorMat); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0, -LOBBY_R - HALL_LEN / 2 + 0.5); fl.receiveShadow = true; g.add(fl);
    const runner = new THREE.Mesh(geo(new THREE.PlaneGeometry(2.2, HALL_LEN - 2)), mat({ color: 0x3a0f14, roughness: 0.95 })); runner.rotation.x = -Math.PI / 2; runner.position.set(0, 0.005, -LOBBY_R - HALL_LEN / 2); g.add(runner);
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(geo(new THREE.BoxGeometry(0.3, H, HALL_LEN)), wallMat); w.position.set(sx * (HALL_W / 2 + 0.15), H / 2, -LOBBY_R - HALL_LEN / 2 + 0.5); w.receiveShadow = true; g.add(w);
      for (const y of [0.6, H - 0.4]) { const t = new THREE.Mesh(geo(new THREE.BoxGeometry(0.06, 0.1, HALL_LEN)), mat({ color: GOLD, metalness: 1, roughness: 0.35 })); t.position.set(sx * (HALL_W / 2 - 0.02), y, -LOBBY_R - HALL_LEN / 2 + 0.5); g.add(t); }
    }
    const end = new THREE.Mesh(geo(new THREE.BoxGeometry(HALL_W + 0.6, H, 0.3)), wallMat); end.position.set(0, H / 2, -LOBBY_R - HALL_LEN); g.add(end);
    const ce = new THREE.Mesh(geo(new THREE.PlaneGeometry(HALL_W, HALL_LEN)), mat({ color: 0x040b08, roughness: 1 })); ce.rotation.x = Math.PI / 2; ce.position.set(0, H, -LOBBY_R - HALL_LEN / 2 + 0.5); g.add(ce);
    for (let k = 0; k < 6; k++) { const strip = new THREE.Mesh(geo(new THREE.PlaneGeometry(1.4, 0.18)), new THREE.MeshBasicMaterial({ color: 0xffe2a8 })); strip.rotation.x = Math.PI / 2; strip.position.set(0, H - 0.01, -LOBBY_R - 3 - k * 5.6); g.add(strip); }
    // اسم القاعة فوق المدخل
    const sign = new THREE.Mesh(geo(new THREE.PlaneGeometry(4.4, 0.9)), new THREE.MeshBasicMaterial({ map: textTex([{ text: hall.title, size: 96, color: '#e9c46a' }], 1024, 210, '#07130e'), transparent: false })); sign.position.set(0, H - 1, -LOBBY_R + 0.02); sign.rotation.y = 0; g.add(sign);
    const sign2 = sign.clone(); sign2.position.z = -LOBBY_R - 0.2; sign2.rotation.y = Math.PI; g.add(sign2);
    if (q.lights) { for (const z of [-LOBBY_R - 9, -LOBBY_R - 25]) { const l = new THREE.PointLight(0xfff0d0, 28, 22, 1.6); l.position.set(0, H - 0.6, z); g.add(l); } }
    // المعروضات على الجدارين
    hall.items.slice(0, data.max || 10).forEach((it, i) => {
      const side = i % 2 ? 1 : -1, z = -LOBBY_R - 4.5 - Math.floor(i / 2) * 6;
      const fg = new THREE.Group(); fg.position.set(side * (HALL_W / 2 - 0.05), 2.5, z); fg.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(fg);
      const frame = new THREE.Mesh(geo(new THREE.BoxGeometry(3.3, 2.05, 0.12)), mat({ color: GOLD, metalness: 1, roughness: 0.32 })); frame.castShadow = q.sh; fg.add(frame);
      const picMat = new THREE.MeshBasicMaterial({ map: placeholder }); disposables.push(picMat);
      const pic = new THREE.Mesh(geo(new THREE.PlaneGeometry(3.05, 1.72)), picMat); pic.position.z = 0.07; fg.add(pic);
      const plq = new THREE.Mesh(geo(new THREE.PlaneGeometry(2.2, 0.62)), new THREE.MeshBasicMaterial({ map: textTex([{ text: it.title, size: 70 }, { text: it.sub || '', size: 40, weight: 500, color: '#c9a24a' }, { text: 'اضغط للتفاصيل', size: 34, weight: 500, color: '#9fb8ac' }]) })); plq.position.set(0, -1.55, 0.05); fg.add(plq);
      const glow = new THREE.Mesh(geo(new THREE.CircleGeometry(1.4, 32)), new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0.1, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.set(0, -2.48, 1.3); fg.add(glow);
      const ex = { it, pic, picMat, loaded: false, world: new THREE.Vector3() };
      pic.userData.ex = plq.userData.ex = frame.userData.ex = ex; pickables.push(pic, plq, frame); exhibits.push(ex);
    });
    halls.push({ g, title: hall.title });
  });
  scene.updateMatrixWorld(true);
  for (const ex of exhibits) ex.pic.getWorldPosition(ex.world);

  // ---- تحميل الصور تدريجياً (بس اللي قريبة منك) ----
  const loader = new THREE.TextureLoader();
  function lazy() {
    for (const ex of exhibits) {
      if (ex.loaded || ex.world.distanceTo(cam.position) > 22) continue;
      ex.loaded = true;
      if (!ex.it.img) { const t = emblemTex(ex.it.title); disposables.push(t); ex.picMat.map = t; ex.picMat.needsUpdate = true; continue; }
      loader.load(ex.it.img, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; disposables.push(t); ex.picMat.map = t; ex.picMat.needsUpdate = true; }, undefined, () => { const t = emblemTex(ex.it.title); disposables.push(t); ex.picMat.map = t; ex.picMat.needsUpdate = true; });
    }
  }

  // ---- الحركة ----
  const st = { x: 0, z: 5.5, yaw: 0, pitch: -0.04, keys: new Set(), joy: { x: 0, y: 0 }, look: null };
  function hallLocal(x, z, hi) { const a = hi * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); return { x: x * c - z * s, z: x * s + z * c }; }   // من العالم لإحداثيات القاعة
  function free(x, z) {
    if (Math.hypot(x, z) < LOBBY_R - 0.6) return true;
    for (let hi = 0; hi < halls.length; hi++) { const p = hallLocal(x, z, hi); if (Math.abs(p.x) < HALL_W / 2 - 0.6 && p.z < -LOBBY_R + 1.5 && p.z > -LOBBY_R - HALL_LEN + 0.6) return true; }
    return false;
  }
  function go(hi) { const a = -hi * Math.PI / 2; const p = { x: 0, z: -LOBBY_R - 1.5 }; st.x = p.x * Math.cos(a) + p.z * Math.sin(a); st.z = -p.x * Math.sin(a) + p.z * Math.cos(a); st.yaw = a; st.pitch = -0.04; }
  ui.setGo?.(i => { if (i < 0) { st.x = 0; st.z = 5.5; st.yaw = 0; } else go(i); });
  const el = renderer.domElement;
  const kd = e => { if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) { st.keys.add(e.code); e.preventDefault(); } };
  const ku = e => st.keys.delete(e.code);
  addEventListener('keydown', kd); addEventListener('keyup', ku);
  let down = null;
  const pd = e => { el.setPointerCapture?.(e.pointerId); down = { x: e.clientX, y: e.clientY, t: Date.now(), moved: false, id: e.pointerId, joy: e.pointerType === 'touch' && e.clientX > el.clientWidth * 0.6 ? false : e.pointerType === 'touch' }; if (down.joy) ui.joy?.(e.clientX, e.clientY, 0, 0); };
  const pm = e => {
    if (!down || e.pointerId !== down.id) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.hypot(dx, dy) > 6) down.moved = true;
    if (down.joy) { const m = 60, jx = Math.max(-m, Math.min(m, dx)), jy = Math.max(-m, Math.min(m, dy)); st.joy = { x: jx / m, y: jy / m }; ui.joy?.(down.x, down.y, jx, jy); }
    else { st.yaw -= (e.movementX || 0) * 0.005; st.pitch = Math.max(-0.9, Math.min(0.6, st.pitch - (e.movementY || 0) * 0.004)); if (!e.movementX && !e.movementY && down.lx !== undefined) { st.yaw -= (e.clientX - down.lx) * 0.005; st.pitch = Math.max(-0.9, Math.min(0.6, st.pitch - (e.clientY - down.ly) * 0.004)); } down.lx = e.clientX; down.ly = e.clientY; }
  };
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
  const pu = e => {
    if (!down || e.pointerId !== down.id) return;
    if (down.joy) { st.joy = { x: 0, y: 0 }; ui.joy?.(null); }
    if (!down.moved && Date.now() - down.t < 450) {
      const r = el.getBoundingClientRect(); v2.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(v2, cam); ray.far = 9; const hit = ray.intersectObjects(pickables, false)[0];
      if (hit) ui.pick?.(hit.object.userData.ex.it);
    }
    down = null;
  };
  el.addEventListener('pointerdown', pd); el.addEventListener('pointermove', pm); el.addEventListener('pointerup', pu); el.addEventListener('pointercancel', pu);
  el.style.touchAction = 'none';

  // ---- الرسم ----
  let raf = 0, last = performance.now(), lazyT = 0, curHall = -2;
  function size() { const w = root.clientWidth, h = root.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  const ro = new ResizeObserver(size); ro.observe(root); size();
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (document.hidden) { last = t; return; }
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    const K = st.keys, fwd = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0) - st.joy.y, side = (K.has('KeyD') ? 1 : 0) - (K.has('KeyA') ? 1 : 0) + st.joy.x;
    st.yaw += ((K.has('ArrowLeft') ? 1 : 0) - (K.has('ArrowRight') ? 1 : 0)) * dt * 1.8;
    const sp = 3.4 * dt, sx = -Math.sin(st.yaw), sz = -Math.cos(st.yaw);
    const nx = st.x + (sx * fwd - sz * side) * sp, nz = st.z + (sz * fwd + sx * side) * sp;
    if (free(nx, nz)) { st.x = nx; st.z = nz; } else if (free(nx, st.z)) st.x = nx; else if (free(st.x, nz)) st.z = nz;
    cam.position.set(st.x, 1.65, st.z); cam.rotation.set(st.pitch, st.yaw, 0, 'YXZ');
    star.rotation.y += dt * 0.25; orbit.rotation.x = Math.PI / 2 + Math.sin(t / 3000) * 0.3;
    if ((lazyT += dt) > 0.4) {
      lazyT = 0; lazy();
      let h = -1; for (let hi = 0; hi < halls.length; hi++) { const p = hallLocal(st.x, st.z, hi); if (Math.abs(p.x) < HALL_W && p.z < -LOBBY_R + 0.5) h = hi; }
      if (h !== curHall) { curHall = h; ui.hall?.(h); }
    }
    renderer.render(scene, cam);
  }
  raf = requestAnimationFrame(frame);
  return {
    stop() {
      cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('keydown', kd); removeEventListener('keyup', ku);
      el.removeEventListener('pointerdown', pd); el.removeEventListener('pointermove', pm); el.removeEventListener('pointerup', pu); el.removeEventListener('pointercancel', pu);
      scene.traverse(o => { if (o.geometry) o.geometry.dispose?.(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.map?.dispose?.(); m.dispose?.(); }); } });
      for (const d of disposables) d.dispose?.();
      renderer.dispose(); renderer.forceContextLoss?.(); el.remove();
    },
  };
}
export const webglOK = () => { try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch { return false; } };
