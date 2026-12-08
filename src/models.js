import * as THREE from 'three';

export const C = {
  paper: 0xF6F4EF, plate: 0xFFFFFF, side: 0xE9E6DF, ink: 0x121110,
  ember: 0xFF7300, deep: 0xC44800, hot: 0xFFCBA3, tint: 0xFFE3D2, night: 0x0B0A09, coral: 0xE8574A,
};

// ---------- deterministic helpers ----------
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const wob = (a, s = 0) => Math.sin(3 * a + 1.3 + s) * 0.5 + Math.sin(7 * a + 2.1 + s * 2) * 0.28 + Math.sin(13 * a + 0.4 + s * 3) * 0.14 + Math.sin(23 * a + s) * 0.06;
function smooth(e0, e1, x) { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }
export function profile(points, n = 64) {
  return new THREE.SplineCurve(points.map(p => new THREE.Vector2(p[0], p[1]))).getPoints(n).map(v => new THREE.Vector2(Math.max(0, v.x), v.y));
}

// ---------- materials ----------
export const M = {
  porcelain: new THREE.MeshPhysicalMaterial({ color: 0xFBFAF6, roughness: 0.3, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.22, side: THREE.DoubleSide }),
  porcelainSide: new THREE.MeshPhysicalMaterial({ color: C.side, roughness: 0.45, clearcoat: 0.3, side: THREE.DoubleSide }),
  waxCut: new THREE.MeshStandardMaterial({ color: 0xF4B48A, roughness: 0.55, side: THREE.DoubleSide }),
  night: new THREE.MeshStandardMaterial({ color: C.night, roughness: 0.5, metalness: 0.25 }),
  inkMetal: new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.28, metalness: 0.85 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xcfc9bf, roughness: 0.22, metalness: 0.9 }),
  emberMetal: new THREE.MeshStandardMaterial({ color: C.ember, roughness: 0.3, metalness: 0.55 }),
  emberDeep: new THREE.MeshStandardMaterial({ color: C.deep, roughness: 0.35, metalness: 0.5 }),
  waxEmber: new THREE.MeshPhysicalMaterial({ color: 0xF06A12, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.3, side: THREE.DoubleSide }),
  waxDeep: new THREE.MeshPhysicalMaterial({ color: 0xA63C06, roughness: 0.4, clearcoat: 0.5, side: THREE.DoubleSide }),
  shard: new THREE.MeshStandardMaterial({ color: 0x1d1917, roughness: 0.25, metalness: 0.7, flatShading: true }),
  coralGlow: new THREE.MeshStandardMaterial({ color: C.coral, emissive: C.coral, emissiveIntensity: 1.4, roughness: 0.4 }),
  coralLine: new THREE.LineBasicMaterial({ color: C.coral }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, transmission: 0, transparent: true, opacity: 0.35, clearcoat: 1 }),
};

// ---------- canvas textures ----------
export function canvasTex(w, h, draw, renderer) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;
  t.userData.canvas = c; return t;
}
export function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
export const hex = n => '#' + n.toString(16).padStart(6, '0');

// ---------- seal ----------
export function buildSeal(renderer) {
  const g = new THREE.Group();
  // base: wax puddle ring with irregular foot
  const basePts = profile([[5.25, 0.18], [5.27, 1.2], [5.33, 1.62], [5.55, 1.8], [5.95, 1.78], [6.3, 1.55], [6.55, 1.15], [6.8, 0.6], [7.1, 0.22], [7.45, 0.05], [7.65, 0.0]], 70);
  const baseGeo = new THREE.LatheGeometry(basePts, 220);
  const p = baseGeo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const r = Math.hypot(v.x, v.z), a = Math.atan2(v.x, v.z);
    const k = smooth(5.6, 7.6, r) * 0.55 + smooth(5.3, 6.2, r) * 0.08;
    const nr = r + k * wob(a) * 0.9;
    const dy = smooth(6.0, 7.0, r) * 0.06 * wob(a, 5);
    p.setXYZ(i, v.x / r * nr, Math.max(0, v.y + dy), v.z / r * nr);
  }
  baseGeo.computeVertexNormals();
  const base = new THREE.Mesh(baseGeo, M.porcelain); base.castShadow = base.receiveShadow = true; g.add(base);
  // engraved rings on the rim
  for (const [r, y] of [[5.62, 1.79], [5.9, 1.77]]) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 6, 200), M.porcelainSide); t.rotation.x = Math.PI / 2; t.position.y = y + 0.01; g.add(t);
  }
  // interior floor (night cutaway)
  const floorTex = canvasTex(1024, 1024, (c, w, h) => {
    c.fillStyle = '#0B0A09'; c.fillRect(0, 0, w, h);
    c.translate(w / 2, h / 2);
    for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(0, 0, 80 + i * 52, 0, Math.PI * 2); c.strokeStyle = `rgba(255,203,163,${i % 3 === 0 ? 0.13 : 0.05})`; c.lineWidth = i % 3 === 0 ? 2 : 1; c.stroke(); }
    for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; c.beginPath(); c.moveTo(Math.cos(a) * 300, Math.sin(a) * 300); c.lineTo(Math.cos(a) * 500, Math.sin(a) * 500); c.strokeStyle = 'rgba(255,203,163,0.05)'; c.stroke(); }
  }, renderer);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(5.3, 128), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55, metalness: 0.2 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.18; floor.receiveShadow = true; g.add(floor);

  // lid halves
  const lidPts = profile([[0, 1.75], [3, 1.75], [5.6, 1.76], [5.9, 1.86], [6.02, 2.05], [5.92, 2.22], [5.5, 2.32], [3.0, 2.36], [2.75, 2.45], [2.6, 2.48], [2.45, 2.42], [2.3, 2.2], [1.5, 2.16], [0, 2.15]], 90);
  const medTex = canvasTex(1024, 1024, (c, w, h) => {
    c.fillStyle = '#F7F5F0'; c.fillRect(0, 0, w, h);
    const grd = c.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, w / 2); grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(120,100,80,0.10)'); c.fillStyle = grd; c.fillRect(0, 0, w, h);
    c.translate(w / 2, h / 2);
    const emb = (fn) => { c.save(); c.translate(-4, -4); c.fillStyle = c.strokeStyle = 'rgba(255,255,255,1)'; fn(); c.restore(); c.save(); c.translate(5, 5); c.fillStyle = c.strokeStyle = 'rgba(90,70,55,0.55)'; fn(); c.restore(); c.save(); c.fillStyle = c.strokeStyle = '#E4DED3'; fn(); c.restore(); };
    emb(() => { c.font = '600 190px Inter'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Bound', 0, 10); });
    emb(() => { c.lineWidth = 6; c.beginPath(); c.arc(0, 0, 400, 0, Math.PI * 2); c.stroke(); c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 300, 0, Math.PI * 2); c.stroke(); });
    const txt = 'INTENT INTEGRITY \u00B7 R00\u2013R17 \u00B7 SIGNED EVIDENCE \u00B7 UNDER 50 MS \u00B7 ';
    c.font = '600 34px "JetBrains Mono"'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const n = txt.length;
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; c.save(); c.rotate(a + Math.PI / 2); c.translate(0, -350); emb(() => c.fillText(txt[i], 0, 0)); c.restore(); }
  }, renderer);
  const lidMat = M.porcelain;
  const halves = [];
  for (const side of [1, -1]) {
    const h = new THREE.Group();
    const geo = new THREE.LatheGeometry(lidPts, 110, side > 0 ? 0 : Math.PI, Math.PI);
    const m = new THREE.Mesh(geo, lidMat); m.castShadow = m.receiveShadow = true; h.add(m);
    // cut face (wax interior)
    const sh = new THREE.Shape(); lidPts.forEach((q, i) => i ? sh.lineTo(q.x, q.y) : sh.moveTo(q.x, q.y)); for (let i = lidPts.length - 1; i >= 0; i--) sh.lineTo(-lidPts[i].x, lidPts[i].y);
    const cut = new THREE.Mesh(new THREE.ShapeGeometry(sh, 4), M.waxCut); cut.rotation.y = Math.PI / 2; cut.position.x = side * 0.001; cut.castShadow = true; h.add(cut);
    // cut-face inlay lines (layers inside the seal)
    for (const [y, col] of [[1.95, M.emberMetal], [2.07, M.emberDeep]]) {
      const ln = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 11.0, 6), col); ln.rotation.x = Math.PI / 2; ln.position.set(side * 0.004, y, 0); h.add(ln);
    }
    const med = new THREE.Mesh(new THREE.CircleGeometry(2.29, 96, side > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI), new THREE.MeshPhysicalMaterial({ map: medTex, bumpMap: medTex, bumpScale: 1.5, roughness: 0.35, clearcoat: 0.6 }));
    med.geometry.rotateX(-Math.PI / 2); med.position.y = 2.168; med.receiveShadow = true; h.add(med);
    for (const [r, tube, mat] of [[5.45, 0.035, M.emberMetal], [2.62, 0.03, M.emberMetal]]) { const tg = new THREE.TorusGeometry(r, tube, 10, 90, Math.PI); tg.rotateX(Math.PI / 2); const tm = new THREE.Mesh(tg, mat); tm.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2; tm.position.y = r > 3 ? 2.33 : 2.49; h.add(tm); }
    g.add(h); halves.push(h);
  }
  return { group: g, lidR: halves[0], lidL: halves[1] };
}

// ---------- small wax seal (for intent form + evidence) ----------
export function buildWaxSeal(r, mat, renderer, label = 'B') {
  const g = new THREE.Group();
  const pts = profile([[0, 0.22], [0.55, 0.22], [0.62, 0.3], [0.7, 0.3], [0.8, 0.26], [0.92, 0.18], [1.0, 0.08], [1.05, 0.0]].map(([a, b]) => [a * r, b * r]), 40);
  const geo = new THREE.LatheGeometry(pts, 96);
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const rr_ = Math.hypot(v.x, v.z); if (rr_ < 1e-5) continue; const a = Math.atan2(v.x, v.z); const k = smooth(0.6 * r, 1.05 * r, rr_) * 0.12 * r; const nr = rr_ + k * wob(a, r * 7); p.setXYZ(i, v.x / rr_ * nr, v.y, v.z / rr_ * nr); }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; g.add(m);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45 * r, 0.025 * r, 8, 64), mat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.225 * r; g.add(ring);
  const tex = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '700 150px Inter'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, w / 2, h / 2 + 8); }, renderer);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.42 * r, 48), new THREE.MeshPhysicalMaterial({ color: mat.color, roughness: 0.4, clearcoat: 0.5, bumpMap: tex, bumpScale: 4 }));
  face.rotation.x = -Math.PI / 2; face.position.y = 0.222 * r; g.add(face);
  return g;
}

// ---------- inspection gate ----------
export function buildGate(rule, renderer) {
  const g = new THREE.Group();
  const pedPts = profile([[0, 0.0], [0.7, 0.0], [0.74, 0.03], [0.72, 0.06], [0.62, 0.075], [0, 0.075]], 20);
  const ped = new THREE.Mesh(new THREE.LatheGeometry(pedPts, 48), M.porcelainSide); ped.scale.set(1, 1, 0.45); ped.receiveShadow = ped.castShadow = true; g.add(ped);
  const colPts = profile([[0, 0.06], [0.11, 0.06], [0.12, 0.09], [0.085, 0.13], [0.07, 0.2], [0.065, 0.55], [0.08, 0.62], [0.1, 0.66], [0.1, 0.7], [0, 0.7]], 40);
  const colGeo = new THREE.LatheGeometry(colPts, 32);
  for (const x of [-0.5, 0.5]) { const c = new THREE.Mesh(colGeo, M.porcelain); c.position.x = x; c.castShadow = true; g.add(c); }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 16, 60, Math.PI), M.inkMetal); arch.position.y = 0.7; arch.castShadow = true; g.add(arch);
  // machined lens ring the token passes through
  const lens = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.028, 14, 64), M.steel); lens.position.y = 0.42; lens.castShadow = true; g.add(lens);
  const bandMat = new THREE.MeshStandardMaterial({ color: 0x2a2622, emissive: C.ember, emissiveIntensity: 0, roughness: 0.4 });
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.012, 8, 64), bandMat); band.position.y = 0.42; g.add(band);
  for (const s of [-1, 1]) { const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.1, 8), M.steel); arm.rotation.z = Math.PI / 2; arm.position.set(s * 0.43, 0.42, 0); g.add(arm); }
  // scanner head at the apex + beam
  const headPts = profile([[0, 0.0], [0.06, 0.0], [0.09, -0.04], [0.1, -0.09], [0.07, -0.12], [0, -0.13]], 20);
  const head = new THREE.Mesh(new THREE.LatheGeometry(headPts, 24), M.inkMetal); head.position.y = 1.18; g.add(head);
  const lensGlass = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 12), new THREE.MeshStandardMaterial({ color: 0x332a22, emissive: C.hot, emissiveIntensity: 0.2, roughness: 0.1 })); lensGlass.position.y = 1.055; g.add(lensGlass);
  const beamMat = new THREE.MeshBasicMaterial({ color: C.hot, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 32, 1, true), beamMat); beam.position.y = 0.72; g.add(beam);
  // status lamp
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x3a3530, emissive: 0x000000, roughness: 0.25, metalness: 0.2 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.065, 24, 16), lampMat); lamp.position.y = 1.29; g.add(lamp);
  const lampCup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.05, 24), M.inkMetal); lampCup.position.y = 1.235; g.add(lampCup);
  // shutters (deny)
  const blades = [];
  for (const s of [1, -1]) {
    const bg = new THREE.CylinderGeometry(0.4, 0.4, 0.035, 40, 1, false, s > 0 ? Math.PI : 0, Math.PI); bg.rotateX(Math.PI / 2);
    const b = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: C.deep, roughness: 0.35, metalness: 0.55, emissive: C.deep, emissiveIntensity: 0.25 }));
    b.position.set(s * 0.9, 0.42, 0.12); b.visible = false; b.castShadow = true; g.add(b); blades.push({ m: b, s });
  }
  // plaque
  const plaque = new THREE.Group();
  const ps = new THREE.Shape(); const W = 0.68, H = 0.42, R = 0.06; ps.moveTo(-W / 2 + R, -H / 2); ps.lineTo(W / 2 - R, -H / 2); ps.quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + R); ps.lineTo(W / 2, H / 2 - R); ps.quadraticCurveTo(W / 2, H / 2, W / 2 - R, H / 2); ps.lineTo(-W / 2 + R, H / 2); ps.quadraticCurveTo(-W / 2, H / 2, -W / 2, H / 2 - R); ps.lineTo(-W / 2, -H / 2 + R); ps.quadraticCurveTo(-W / 2, -H / 2, -W / 2 + R, -H / 2);
  const pg = new THREE.ExtrudeGeometry(ps, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 3, curveSegments: 8 });
  const pm = new THREE.Mesh(pg, M.porcelain); pm.position.z = -0.05; pm.castShadow = true; plaque.add(pm);
  const texes = {};
  const plaqueTex = (st) => texes[st] || (texes[st] = canvasTex(512, 300, (c, w, h) => {
    c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, w, h);
    c.fillStyle = st === 'DENY' ? '#C44800' : st === 'STEP_UP' ? '#FF7300' : '#121110';
    c.font = '700 74px "JetBrains Mono"'; c.textBaseline = 'alphabetic'; c.fillText(rule.id, 34, 100);
    c.fillStyle = '#121110'; c.font = '600 46px Inter';
    const words = rule.name; let fs = 46; while (c.measureText(words).width > w - 68 && fs > 30) { fs -= 2; c.font = `600 ${fs}px Inter`; } c.fillText(words, 34, 170);
    const lab = st || 'WAITING'; c.font = '700 30px "JetBrains Mono"'; const tw = c.measureText(lab).width;
    rr(c, 34, 205, tw + 36, 56, 12); c.fillStyle = st === 'DENY' ? '#C44800' : st === 'STEP_UP' ? '#FF7300' : st === 'PASS' ? '#121110' : '#ECE8E0'; c.fill();
    c.fillStyle = st ? '#FFFFFF' : '#8a847b'; c.fillText(lab, 52, 244);
    c.strokeStyle = '#E9E6DF'; c.lineWidth = 4; rr(c, 4, 4, w - 8, h - 8, 26); c.stroke();
  }, renderer));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.04, H - 0.04), new THREE.MeshStandardMaterial({ map: plaqueTex(''), roughness: 0.5 }));
  face.position.z = 0.0021; plaque.add(face);
  plaque.rotation.order = 'YXZ'; plaque.rotation.y = -Math.PI / 2; plaque.rotation.x = -1.05; plaque.position.set(-1.0, 0.2, 0);
  g.add(plaque);
  // little stand behind plaque
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.22, 10), M.inkMetal); stand.position.set(-0.9, 0.1, 0); g.add(stand);
  return {
    group: g, beam, lamp, band, blades, plaque,
    setStatus(st, pulse = 0) {
      const tx = plaqueTex(st); if (face.material.map !== tx) { face.material.map = tx; face.material.needsUpdate = true; }
      const col = st === 'DENY' ? C.deep : st === 'STEP_UP' ? C.ember : st === 'PASS' ? C.tint : 0x000000;
      lampMat.emissive.setHex(col); lampMat.emissiveIntensity = st === 'STEP_UP' ? 1.2 + pulse * 1.5 : st ? 1.6 : 0;
      lampMat.color.setHex(st ? col : 0x3a3530);
      bandMat.emissive.setHex(st === 'DENY' ? C.deep : st === 'STEP_UP' ? C.ember : C.hot); bandMat.emissiveIntensity = st ? (st === 'PASS' ? 0.8 : 2) : 0;
    },
    setShutter(k) { for (const b of blades) { b.m.visible = k > 0.01; b.m.position.x = b.s * (0.02 + 0.88 * (1 - k)); } },
  };
}

// ---------- payment token (coin) ----------
export function buildToken(renderer) {
  const g = new THREE.Group();
  const coin = new THREE.Group(); g.add(coin);
  const pts = profile([[0, 0.034], [0.19, 0.034], [0.215, 0.05], [0.26, 0.058], [0.292, 0.046], [0.305, 0.0], [0.292, -0.046], [0.26, -0.058], [0.215, -0.05], [0.19, -0.034], [0, -0.034]], 60);
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 96), M.emberMetal); body.castShadow = true; coin.add(body);
  // reeded edge
  const reed = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.06, 5), M.emberDeep, 110);
  const mtx = new THREE.Matrix4();
  for (let i = 0; i < 110; i++) { const a = i / 110 * Math.PI * 2; mtx.makeTranslation(Math.sin(a) * 0.302, 0, Math.cos(a) * 0.303); reed.setMatrixAt(i, mtx); }
  coin.add(reed);
  const faceMat = new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.8, metalness: 0.0 });
  for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.CircleGeometry(0.19, 64), faceMat); f.rotation.y = s * Math.PI / 2; f.position.x = s * 0.0352; g.add(f); }
  coin.rotation.z = Math.PI / 2; // axis -> local x (face looks radially)
  coin.rotation.y = 0;
  const badRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.018, 10, 64), M.coralGlow); badRing.rotation.y = Math.PI / 2; badRing.visible = false; g.add(badRing);
  const holdRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 12, 80), new THREE.MeshStandardMaterial({ color: C.ember, emissive: C.ember, emissiveIntensity: 1.2, metalness: 0.4, roughness: 0.3 })); holdRing.rotation.y = Math.PI / 2; holdRing.visible = false; g.add(holdRing);
  const cage = new THREE.Group(); for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.02, 10, 64), M.inkMetal); t.rotation.set(i * 1.05, Math.PI / 2 + i * 0.6, 0); cage.add(t); } cage.visible = false; g.add(cage);
  const cache = {};
  function faceTex(tok) {
    const key = JSON.stringify(tok);
    return cache[key] || (cache[key] = canvasTex(512, 512, (c, w, h) => {
      const grd = c.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w / 2); grd.addColorStop(0, '#FFF6EE'); grd.addColorStop(1, '#FFE3D2'); c.fillStyle = grd; c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(196,72,0,0.35)'; c.lineWidth = 6; c.beginPath(); c.arc(w / 2, h / 2, 230, 0, Math.PI * 2); c.stroke();
      c.textAlign = 'center'; c.fillStyle = '#C44800'; c.font = '600 34px Inter'; c.fillText('PAYMENT', w / 2, 150);
      c.fillStyle = tok.bad === 'amount' ? '#E8574A' : '#121110'; let fs = 96; c.font = `700 ${fs}px Inter`; while (c.measureText(tok.amount).width > 400) { fs -= 4; c.font = `700 ${fs}px Inter`; } c.fillText(tok.amount, w / 2, 280);
      c.fillStyle = tok.bad === 'payee' ? '#E8574A' : '#3d3a35'; c.font = '600 40px Inter'; c.fillText(tok.payee, w / 2, 350);
      if (tok.bad === 'replay') { c.fillStyle = '#E8574A'; c.font = '700 34px Inter'; c.fillText('REPLAYED COPY', w / 2, 410); }
      else if (tok.bad === 'tamper') { c.fillStyle = '#E8574A'; c.font = '700 32px Inter'; c.fillText('ALTERED INTENT', w / 2, 410); }
      else { c.fillStyle = '#8a847b'; c.font = '500 30px Inter'; c.fillText('Invoice 204', w / 2, 405); }
    }, renderer));
  }
  return {
    group: g, coin, badRing, holdRing, cage,
    setFace(tok) { const tx = faceTex(tok); if (faceMat.map !== tx) { const first = !faceMat.map; faceMat.map = tx; if (first) faceMat.needsUpdate = true; } },
  };
}

// ---------- attacker shard ----------
export function buildShard(seed = 3, size = 0.7) {
  const r = rng(seed);
  const g = new THREE.Group();
  const geo = new THREE.IcosahedronGeometry(size, 1);
  const p = geo.attributes.position, v = new THREE.Vector3();
  const map = new Map();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const key = v.toArray().map(x => x.toFixed(3)).join(); if (!map.has(key)) map.set(key, 0.7 + r() * 0.6); const k = map.get(key); p.setXYZ(i, v.x * k * 0.75, v.y * k * 1.5, v.z * k * 0.6); }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, M.shard); m.castShadow = true; g.add(m);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), M.coralLine); edges.scale.setScalar(1.002); g.add(edges);
  const eye = new THREE.Mesh(new THREE.TorusGeometry(size * 0.28, size * 0.05, 8, 40), M.coralGlow); eye.position.z = size * 0.5; g.add(eye);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(size * 0.16), M.coralGlow); core.position.z = size * 0.52; g.add(core);
  // barbs
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.ConeGeometry(size * 0.08, size * 0.9, 5), M.shard); const a = i / 4 * Math.PI * 2 + 0.4; b.position.set(Math.cos(a) * size * 0.55, Math.sin(a) * size * 0.8, -size * 0.1); b.rotation.z = a - Math.PI / 2; b.castShadow = true; g.add(b); }
  return g;
}

export function buildFragments(n, seed) {
  const r = rng(seed); const list = [];
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const s = 0.08 + r() * 0.18;
    const geo = new THREE.TetrahedronGeometry(s, 0); const p = geo.attributes.position; for (let j = 0; j < p.count; j++) p.setXYZ(j, p.getX(j) * (0.6 + r()), p.getY(j) * (0.8 + r() * 1.2), p.getZ(j) * (0.5 + r() * 0.6)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, i % 5 === 0 ? M.coralGlow : M.shard); m.castShadow = true; if (i % 5) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), M.coralLine));
    const dir = new THREE.Vector3(r() - 0.5, r() * 0.9 + 0.2, r() - 0.5).normalize().multiplyScalar(2.2 + r() * 3);
    list.push({ m, v: dir, w: new THREE.Vector3(r() * 9, r() * 9, r() * 9), s }); g.add(m);
  }
  g.visible = false;
  return { group: g, list };
}

// ---------- center verdict core ----------
export function buildCore(renderer) {
  const g = new THREE.Group();
  const pts = profile([[0, 0], [1.5, 0], [1.56, 0.06], [1.42, 0.16], [1.0, 0.28], [0.74, 0.48], [0.68, 0.95], [0.86, 1.08], [1.2, 1.17], [1.27, 1.26], [1.18, 1.32], [0, 1.32]], 80);
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 96), M.porcelain); m.castShadow = m.receiveShadow = true; g.add(m);
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x2a2622, emissive: C.hot, emissiveIntensity: 0.2, metalness: 0.6, roughness: 0.3 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.23, 0.04, 12, 120), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = 1.27; g.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.025, 10, 80), M.steel); ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.6; g.add(ring2);
  const cache = {};
  const dispTex = (key, o) => cache[key] || (cache[key] = canvasTex(768, 768, (c, w, h) => {
    c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, w, h);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.strokeStyle = '#E9E6DF'; c.lineWidth = 10; c.beginPath(); c.arc(w / 2, h / 2, 360, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#8a847b'; c.font = '600 40px Inter'; c.fillText(o.top || 'OUTCOME', w / 2, 200);
    const col = o.v === 'DENY' ? '#C44800' : o.v === 'STEP_UP' ? '#FF7300' : o.v === 'ALLOW' ? '#121110' : '#b9b2a7';
    c.fillStyle = col; let fs = 132; c.font = `700 ${fs}px "JetBrains Mono"`; while (c.measureText(o.v).width > 600) { fs -= 6; c.font = `700 ${fs}px "JetBrains Mono"`; } c.fillText(o.v, w / 2, 370);
    c.fillStyle = '#3d3a35'; c.font = '600 34px "JetBrains Mono"'; (o.codes || []).slice(0, 3).forEach((cd, i) => c.fillText(cd, w / 2, 480 + i * 46));
    if (o.sub) { c.fillStyle = '#8a847b'; c.font = '500 34px Inter'; c.fillText(o.sub, w / 2, 620); }
  }, renderer));
  const disp = new THREE.Mesh(new THREE.CircleGeometry(1.1, 96), new THREE.MeshStandardMaterial({ map: dispTex('idle', { v: '\u2026', sub: 'assembling trace' }), roughness: 0.45 }));
  disp.rotation.x = -Math.PI / 2; disp.position.y = 1.325; g.add(disp);
  return {
    group: g, ring, ringMat,
    show(o) { const key = JSON.stringify(o); const tx = dispTex(key, o); if (disp.material.map !== tx) disp.material.map = tx; },
  };
}

// ---------- plate (beveled rounded, like the site's iso plates) ----------
export function roundedPlate(W, H, depth, R, mat) {
  const s = new THREE.Shape(); s.moveTo(-W / 2 + R, -H / 2); s.lineTo(W / 2 - R, -H / 2); s.quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + R); s.lineTo(W / 2, H / 2 - R); s.quadraticCurveTo(W / 2, H / 2, W / 2 - R, H / 2); s.lineTo(-W / 2 + R, H / 2); s.quadraticCurveTo(-W / 2, H / 2, -W / 2, H / 2 - R); s.lineTo(-W / 2, -H / 2 + R); s.quadraticCurveTo(-W / 2, -H / 2, -W / 2 + R, -H / 2);
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.06, bevelSegments: 5, curveSegments: 12 });
  geo.rotateX(-Math.PI / 2); geo.translate(0, 0.05, 0);
  const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m;
}

// ---------- paper sheet with curl ----------
export function paperSheet(W, H, tex, curl = 0.08) {
  const geo = new THREE.PlaneGeometry(W, H, 24, 30);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const ex = Math.max(0, Math.abs(x) / (W / 2) - 0.7) / 0.3, ey = Math.max(0, (y / (H / 2)) - 0.75) / 0.25; p.setZ(i, curl * (ex * ex * 0.6 + ey * ey * 1.0) + 0.006 * Math.sin(x * 5 + y * 3)); }
  geo.computeVertexNormals(); geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, side: THREE.DoubleSide })); m.castShadow = true; m.receiveShadow = true; return m;
}

// ---------- phone ----------
export function buildPhone(renderer) {
  const g = new THREE.Group();
  const W = 1.25, H = 2.55, R = 0.2;
  const s = new THREE.Shape(); s.moveTo(-W / 2 + R, -H / 2); s.lineTo(W / 2 - R, -H / 2); s.quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + R); s.lineTo(W / 2, H / 2 - R); s.quadraticCurveTo(W / 2, H / 2, W / 2 - R, H / 2); s.lineTo(-W / 2 + R, H / 2); s.quadraticCurveTo(-W / 2, H / 2, -W / 2, H / 2 - R); s.lineTo(-W / 2, -H / 2 + R); s.quadraticCurveTo(-W / 2, -H / 2, -W / 2 + R, -H / 2);
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 6, curveSegments: 16 }), new THREE.MeshPhysicalMaterial({ color: 0x1b1917, metalness: 0.6, roughness: 0.3, clearcoat: 0.8 }));
  body.position.z = -0.07; body.castShadow = true; g.add(body);
  const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.045, bevelSegments: 3, curveSegments: 16 }), M.steel); frame.position.z = -0.045; frame.scale.set(1.0, 1.0, 1); g.add(frame);
  for (const [y, h] of [[0.55, 0.3], [0.15, 0.22]]) { const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, h, 4, 8), M.steel); b.position.set(W / 2 + 0.05, y, -0.02); g.add(b); }
  const cam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 24), M.inkMetal); cam.rotation.x = Math.PI / 2; cam.position.set(0, H / 2 - 0.12, 0.04); g.add(cam);
  const cache = {};
  const tex = (key, draw) => cache[key] || (cache[key] = canvasTex(500, 1024, draw, renderer));
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.1, H - 0.1), new THREE.MeshBasicMaterial({ toneMapped: false }));
  screen.position.z = 0.04; g.add(screen);
  // rounded screen corners via alpha map
  const alpha = canvasTex(256, 512, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; rr(c, 0, 0, w, h, 34); c.fill(); });
  screen.material.alphaMap = alpha; screen.material.transparent = true;
  function draw(state, secs) {
    return (c, w, h) => {
      c.fillStyle = '#F6F4EF'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#121110'; c.font = '600 26px Inter'; c.fillText('9:41', 40, 58);
      c.fillStyle = '#FFFFFF'; rr(c, 0, 90, w, 110, 0); c.fill();
      c.fillStyle = '#FF7300'; c.beginPath(); c.arc(70, 145, 30, 0, Math.PI * 2); c.fill(); c.fillStyle = '#fff'; c.font = '700 32px Inter'; c.textAlign = 'center'; c.fillText('B', 70, 157); c.textAlign = 'left';
      c.fillStyle = '#121110'; c.font = '600 30px Inter'; c.fillText('Bound', 118, 138); c.fillStyle = '#8a847b'; c.font = '400 22px Inter'; c.fillText('via WhatsApp \u00B7 voice fallback', 118, 172);
      // message bubble
      c.fillStyle = '#FFFFFF'; rr(c, 30, 240, w - 60, 330, 26); c.fill(); c.strokeStyle = '#E9E6DF'; c.lineWidth = 2; c.stroke();
      c.fillStyle = '#C44800'; c.font = '700 22px Inter'; c.fillText('STEP-UP \u00B7 R12 NEW_PAYEE', 56, 286);
      c.fillStyle = '#121110'; c.font = '500 28px Inter';
      ['Your agent wants to pay', '\u20B912,400 to Acme Supplies', 'for Invoice 204.', 'First payment to this payee.', 'Approve?'].forEach((l, i) => { c.font = i === 1 ? '700 30px Inter' : '500 27px Inter'; c.fillText(l, 56, 336 + i * 44); });
      // countdown ring
      const cx = w / 2, cy = 690, frac = Math.max(0, secs) / 60;
      c.lineWidth = 14; c.strokeStyle = '#E9E6DF'; c.beginPath(); c.arc(cx, cy, 70, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = state === 'timeout' ? '#C44800' : '#FF7300'; c.beginPath(); c.arc(cx, cy, 70, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); c.stroke();
      c.fillStyle = '#121110'; c.textAlign = 'center'; c.font = '700 40px Inter'; c.fillText(`0:${String(Math.max(0, Math.ceil(secs))).padStart(2, '0')}`, cx, cy + 14);
      // buttons
      const btn = (x, label, fill, txt, ring) => { c.fillStyle = fill; rr(c, x, 820, 200, 84, 42); c.fill(); if (ring) { c.strokeStyle = ring; c.lineWidth = 6; c.stroke(); } c.fillStyle = txt; c.font = '700 30px Inter'; c.fillText(label, x + 100, 872); };
      if (state === 'approved') { btn(40, '\u2713 Approved', '#121110', '#fff', '#FF7300'); btn(260, 'Deny', '#ECE8E0', '#b9b2a7'); }
      else if (state === 'timeout') { c.fillStyle = '#C44800'; rr(c, 40, 810, w - 80, 110, 24); c.fill(); c.fillStyle = '#fff'; c.font = '700 28px Inter'; c.fillText('No answer \u2192 DENY', w / 2, 856); c.font = '600 22px "JetBrains Mono"'; c.fillText('STEPUP_TIMEOUT', w / 2, 894); }
      else { btn(40, 'Approve', '#FF7300', '#fff'); btn(260, 'Deny', '#FFFFFF', '#121110', '#d9d4ca'); }
      c.textAlign = 'left'; c.fillStyle = '#8a847b'; c.font = '400 20px Inter'; c.fillText('Timeout never auto-allows.', 40, 970);
    };
  }
  return {
    group: g,
    set(state, secs) { const key = state + ':' + (state === 'ask' ? Math.ceil(secs) : ''); if (screen.userData.key === key) return; screen.userData.key = key; const first = !screen.material.map; screen.material.map = tex(key, draw(state, secs)); if (first) screen.material.needsUpdate = true; },
  };
}

// ---------- sprite label ----------
export function label(text, sub, renderer, accent = '#C44800') {
  const t = canvasTex(640, 170, (c, w, h) => {
    c.fillStyle = 'rgba(255,255,255,0.94)'; rr(c, 6, 6, w - 12, h - 12, 30); c.fill(); c.strokeStyle = '#E2DDD3'; c.lineWidth = 3; c.stroke();
    c.fillStyle = accent; c.font = '700 30px Inter'; c.fillText(text.toUpperCase(), 36, 66);
    c.fillStyle = '#121110'; c.font = '500 40px Inter'; c.fillText(sub, 36, 126);
  }, renderer);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, toneMapped: false })); s.scale.set(2.5, 0.66, 1); s.renderOrder = 10; return s;
}
