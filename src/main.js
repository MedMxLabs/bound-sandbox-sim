import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RULES, SCENES, INTENT, assemble } from './data.js';
import { C, M, rng, profile, canvasTex, rr, buildSeal, buildWaxSeal, buildGate, buildToken, buildShard, buildFragments, buildCore, roundedPlate, paperSheet, buildPhone, label } from './models.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = x => Math.min(1, Math.max(0, x));
const sm = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const bez = (a, c, b, t) => a.clone().multiplyScalar((1 - t) * (1 - t)).add(c.clone().multiplyScalar(2 * (1 - t) * t)).add(b.clone().multiplyScalar(t * t));

await Promise.all([document.fonts.load('600 40px Inter', 'Bound \u20B9'), document.fonts.load('700 40px "JetBrains Mono"', 'R00')]);

// ---------------- renderer / scene ----------------
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(C.paper);
scene.fog = new THREE.Fog(C.paper, 42, 100);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.42;
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 300);
camera.position.set(0, 15, 24);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.47; controls.minDistance = 3; controls.maxDistance = 60;

scene.add(new THREE.HemisphereLight(0xFFF8EE, 0xCBBBA6, 0.42));
const key = new THREE.DirectionalLight(0xFFEEDC, 2.9); key.position.set(-15, 16, 11); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 70 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 3;
scene.add(key);
const fill = new THREE.DirectionalLight(0xFFE3D2, 0.45); fill.position.set(14, 7, -10); scene.add(fill);
const rim = new THREE.DirectionalLight(0xFFFFFF, 0.35); rim.position.set(4, 6, -18); scene.add(rim);
const tokenLight = new THREE.PointLight(0xFFB27A, 0, 4.5, 1.6); scene.add(tokenLight);

// ---------------- ground: paper with grid ----------------
const groundTex = canvasTex(1024, 1024, (c, w, h) => {
  c.fillStyle = '#F6F4EF'; c.fillRect(0, 0, w, h);
  const r = rng(7); for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(${r() > 0.5 ? '120,105,90' : '255,255,255'},${0.03 + r() * 0.05})`; c.fillRect(r() * w, r() * h, 1 + r() * 2, 1); }
  c.strokeStyle = 'rgba(18,17,16,0.075)'; c.lineWidth = 2; for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * 256, 0); c.lineTo(i * 256, h); c.stroke(); c.beginPath(); c.moveTo(0, i * 256); c.lineTo(w, i * 256); c.stroke(); }
  c.strokeStyle = 'rgba(18,17,16,0.035)'; c.lineWidth = 1; for (let i = 0; i < 16; i++) { c.beginPath(); c.moveTo(i * 64, 0); c.lineTo(i * 64, h); c.stroke(); c.beginPath(); c.moveTo(0, i * 64); c.lineTo(w, i * 64); c.stroke(); }
}, renderer);
groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(20, 20);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), new THREE.MeshStandardMaterial({ map: groundTex, color: 0xEAE5DB, roughness: 0.95 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const guideMat = new THREE.MeshBasicMaterial({ color: 0x121110, transparent: true, opacity: 0.12 });
for (const r of [9.4, 16]) { const g = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.03, 256), guideMat); g.rotation.x = -Math.PI / 2; g.position.y = 0.005; scene.add(g); }
for (const [x, z] of [[-16, -9], [16, -9], [-16, 11], [16, 11]]) for (const rot of [0, Math.PI / 2]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.03), guideMat); m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(x, 0.006, z); scene.add(m); }

const glowTex = canvasTex(512, 512, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,115,0,0.55)'); g.addColorStop(0.35, 'rgba(255,140,60,0.28)'); g.addColorStop(0.7, 'rgba(255,203,163,0.10)'); g.addColorStop(1, 'rgba(255,203,163,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }, renderer);
const glow = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.01; scene.add(glow);
// ---------------- the seal ----------------
const seal = buildSeal(renderer); scene.add(seal.group);
const RT = 3.9, TH0 = 150 * Math.PI / 180, ARC = 330 * Math.PI / 180, TOKY = 0.6;
const angAt = p => TH0 + (p / 18) * ARC;
const ringPos = (p, y = TOKY) => { const a = angAt(p); return V(RT * Math.cos(a), y, RT * Math.sin(a)); };
const tangentAt = p => { const a = angAt(p); return V(-Math.sin(a), 0, Math.cos(a)); };

// track
const trackMat = new THREE.MeshStandardMaterial({ color: 0x24201c, metalness: 0.8, roughness: 0.3 });
const trackGeo = new THREE.TorusGeometry(RT, 0.03, 8, 220, ARC + 0.2); trackGeo.rotateX(Math.PI / 2);
for (const dr of [-0.2, 0.2]) { const tr = new THREE.Mesh(trackGeo, trackMat); tr.scale.setScalar((RT + dr) / RT); tr.rotation.y = -(TH0 - 0.1); tr.position.y = 0.21; scene.add(tr); }
const segs = [];
for (let k = 0; k < 18; k++) {
  const geo = new THREE.TorusGeometry(RT, 0.018, 6, 24, ARC / 18 * 0.92); geo.rotateX(Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: 0x2a2622, emissive: C.hot, emissiveIntensity: 0 });
  const m = new THREE.Mesh(geo, mat); m.rotation.y = -(angAt(k) + ARC / 18 * 0.04); m.position.y = 0.2; scene.add(m); segs.push(mat);
}
// gates
const gates = RULES.map((r, k) => {
  const g = buildGate(r, renderer); const a = angAt(k + 0.5);
  g.group.position.set(RT * Math.cos(a), 0.18, RT * Math.sin(a)); g.group.rotation.y = -a; scene.add(g.group); return g;
});
const core = buildCore(renderer); core.group.position.y = 0.18; scene.add(core.group);
// assembly beams from each lamp to the core
const beamMats = { PASS: new THREE.MeshBasicMaterial({ color: C.hot, transparent: true, opacity: 0.8 }), STEP_UP: new THREE.MeshBasicMaterial({ color: C.ember, transparent: true }), DENY: new THREE.MeshBasicMaterial({ color: C.deep, transparent: true }) };
const asmBeams = gates.map((g, k) => {
  const from = ringPos(k + 0.5, 1.47), to = V(0, 1.55, 0);
  const len = from.distanceTo(to);
  const geo = new THREE.CylinderGeometry(0.012, 0.012, 1, 6); geo.translate(0, 0.5, 0); geo.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(geo, beamMats.PASS); m.position.copy(from); m.lookAt(to); m.userData.len = len; m.visible = false; scene.add(m); return m;
});

// ---------------- props around the seal ----------------
const AGENT = V(-12, 0, 5.5), INTENT_P = V(-11.5, 0, -3.6), PAYEE = V(12.5, 0, 4.5), EVID = V(11.5, 0, -4.2), PHONE = V(5.4, 2.6, 8.4);
// agent dispatcher
{
  const pts = profile([[0, 0], [0.95, 0], [1.0, 0.07], [0.85, 0.16], [0.5, 0.3], [0.36, 0.62], [0.33, 1.3], [0.45, 1.46], [0.72, 1.62], [0.78, 1.76], [0.62, 1.82], [0.52, 1.72], [0, 1.7]], 70);
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 80), M.porcelain); m.castShadow = m.receiveShadow = true; m.position.copy(AGENT); scene.add(m);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 12, 80), M.emberMetal); ring.rotation.x = Math.PI / 2; ring.position.copy(AGENT).add(V(0, 1.6, 0)); scene.add(ring);
  const orb = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.018, 8, 120), M.steel); orb.position.copy(AGENT).add(V(0, 1.1, 0)); orb.rotation.set(1.2, 0.3, 0); scene.add(orb); orb.userData.spin = true; scene.userData.agentOrb = orb;
  const orbB = new THREE.Mesh(new THREE.SphereGeometry(0.42, 48, 32), new THREE.MeshPhysicalMaterial({ color: 0x1b1917, metalness: 0.5, roughness: 0.22, clearcoat: 1 })); orbB.position.copy(AGENT).add(V(0, 2.12, 0)); orbB.castShadow = true; scene.add(orbB);
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 10, 80), new THREE.MeshStandardMaterial({ color: C.ember, emissive: C.ember, emissiveIntensity: 0.9 })); eye.position.copy(orbB.position); eye.rotation.x = Math.PI / 2 - 0.25; scene.add(eye);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.12, 32), new THREE.MeshStandardMaterial({ color: C.hot, emissive: C.ember, emissiveIntensity: 1.2 })); lens.position.copy(orbB.position).add(V(0.12, 0.1, 0.39)); lens.lookAt(lens.position.clone().add(V(0.3, 0.25, 1))); scene.add(lens);
  const lb = label('AI agent', 'starts the payment', renderer); lb.position.copy(AGENT).add(V(0, 3.6, 0)); scene.add(lb);
}
// signed intent: porcelain plate + curled paper + wax seal
const intentTexes = {};
const intentTex = (tampered) => intentTexes[tampered] || (intentTexes[tampered] = canvasTex(900, 1190, (c, w, h) => {
  c.fillStyle = '#FFFEFB'; c.fillRect(0, 0, w, h);
  const r = rng(11); for (let i = 0; i < 3000; i++) { c.fillStyle = `rgba(120,105,90,${r() * 0.04})`; c.fillRect(r() * w, r() * h, 2, 1); }
  c.strokeStyle = 'rgba(196,72,0,0.12)'; c.lineWidth = 1.5; for (let i = 0; i < 26; i++) { c.beginPath(); for (let x = 60; x <= w - 60; x += 6) { const y = 1010 + Math.sin(x * 0.03 + i * 0.5) * 18 + i * 2.2; x === 60 ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke(); }
  c.fillStyle = '#C44800'; c.font = '700 40px Inter'; c.fillText('SIGNED INTENT', 70, 120);
  c.fillStyle = '#8a847b'; c.font = '500 30px Inter'; c.fillText('What your agent may pay', 70, 168);
  c.fillStyle = '#E9E6DF'; c.fillRect(70, 200, w - 140, 3);
  const rows = [['Payee', INTENT.payee], ['Amount', INTENT.amount], ['Purpose', INTENT.purpose], ['Expiry', INTENT.expiry]];
  rows.forEach(([k, v], i) => { const y = 300 + i * 165; c.fillStyle = '#8a847b'; c.font = '600 30px Inter'; c.fillText(k.toUpperCase(), 70, y); c.fillStyle = '#121110'; c.font = '600 62px Inter'; c.fillText(v, 70, y + 74); c.fillStyle = '#EFECE5'; c.fillRect(70, y + 104, w - 140, 2); });
  if (!tampered) { c.fillStyle = '#8a847b'; c.font = '500 26px "JetBrains Mono"'; c.fillText('sig \u2713  hash \u2713', 70, 960); }
  if (tampered) {
    c.strokeStyle = '#E8574A'; c.lineWidth = 8; c.beginPath(); c.moveTo(60, 530); c.lineTo(520, 515); c.stroke();
    c.fillStyle = '#E8574A'; c.font = '700 54px Inter'; c.fillText('\u20B91,24,000', 470, 580);
    c.font = '700 30px "JetBrains Mono"'; c.fillText('sig \u2717  hash \u2717', 70, 960);
    c.lineWidth = 3; c.beginPath(); for (let i = 0; i < 9; i++) { c.lineTo(420 + i * 45, 470 + (i % 2) * 26); } c.stroke();
  }
}, renderer));
const intentPlate = roundedPlate(3.5, 4.5, 0.12, 0.28, M.porcelain); intentPlate.position.copy(INTENT_P); scene.add(intentPlate);
const intentPlateSide = roundedPlate(3.55, 4.55, 0.06, 0.28, M.porcelainSide); intentPlateSide.position.copy(INTENT_P).add(V(0, -0.04, 0)); scene.add(intentPlateSide);
const paper = paperSheet(3.1, 4.1, intentTex(false), 0.12); paper.position.copy(INTENT_P).add(V(0, 0.24, 0)); scene.add(paper);
const intentSeal = buildWaxSeal(0.42, M.waxEmber, renderer, 'B'); intentSeal.position.copy(INTENT_P).add(V(1.05, 0.25, 1.55)); scene.add(intentSeal);
const crack = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([V(-0.4, 0.12, -0.1), V(-0.1, 0.12, 0.05), V(-0.1, 0.12, 0.05), V(0.05, 0.12, -0.15), V(0.05, 0.12, -0.15), V(0.4, 0.12, 0.08), V(-0.1, 0.12, 0.05), V(0.0, 0.12, 0.35)]), new THREE.LineBasicMaterial({ color: C.coral }));
crack.position.copy(intentSeal.position); crack.visible = false; scene.add(crack);
{ const lb = label('Signed intent', 'payee \u00B7 amount \u00B7 purpose \u00B7 expiry', renderer); lb.position.copy(INTENT_P).add(V(0, 1.6, -2.8)); scene.add(lb); }
// payee dish with cradle
{
  const pts = profile([[0, 0.0], [1.25, 0.0], [1.35, 0.06], [1.4, 0.28], [1.3, 0.36], [1.12, 0.24], [0.6, 0.18], [0, 0.17]], 50);
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 96), M.porcelain); m.castShadow = m.receiveShadow = true; m.position.copy(PAYEE); scene.add(m);
  const r = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.025, 10, 100), M.emberMetal); r.rotation.x = Math.PI / 2; r.position.copy(PAYEE).add(V(0, 0.34, 0)); scene.add(r);
  for (const s of [-1, 1]) { const pr = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.22, 4, 10), M.steel); pr.position.copy(PAYEE).add(V(s * 0.22, 0.3, 0)); pr.rotation.z = s * 0.3; scene.add(pr); }
  const lb = label('Payee', INTENT.payee, renderer); lb.position.copy(PAYEE).add(V(0, 2.6, 0)); scene.add(lb);
}
// evidence slip + stamp
const evidTexes = {};
const evidTex = (o) => { const k = JSON.stringify(o); return evidTexes[k] || (evidTexes[k] = canvasTex(820, 1060, (c, w, h) => {
  c.fillStyle = '#FFFEFB'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#C44800'; c.font = '700 38px Inter'; c.fillText('SIGNED EVIDENCE', 60, 110);
  c.fillStyle = '#8a847b'; c.font = '500 28px Inter'; c.fillText('Tamper-evident decision record', 60, 156);
  c.fillStyle = '#E9E6DF'; c.fillRect(60, 186, w - 120, 3);
  if (!o.v) { c.fillStyle = '#b9b2a7'; c.font = '500 34px Inter'; c.fillText('Waiting for a decision\u2026', 60, 280); return; }
  c.fillStyle = '#8a847b'; c.font = '600 28px Inter'; c.fillText('OUTCOME', 60, 262);
  c.fillStyle = o.v === 'DENY' ? '#C44800' : '#121110'; c.font = '700 76px "JetBrains Mono"'; c.fillText(o.v, 60, 345);
  c.fillStyle = '#3d3a35'; c.font = '600 28px "JetBrains Mono"'; (o.codes || []).slice(0, 3).forEach((cd, i) => c.fillText(cd, 60, 400 + i * 40));
  c.fillStyle = '#8a847b'; c.font = '600 28px Inter'; c.fillText('TRACE', 60, 548);
  o.trace.forEach((st, k) => { const x = 60 + (k % 9) * 78, y = 580 + Math.floor(k / 9) * 92; rr(c, x, y, 66, 70, 10); c.fillStyle = st === 'DENY' ? '#C44800' : st === 'STEP_UP' ? '#FF7300' : '#EFECE5'; c.fill(); c.fillStyle = st === 'PASS' ? '#3d3a35' : '#fff'; c.font = '600 22px "JetBrains Mono"'; c.textAlign = 'center'; c.fillText(RULES[k].id, x + 33, y + 44); c.textAlign = 'left'; });
  c.fillStyle = '#3d3a35'; c.font = '500 28px Inter'; c.fillText(o.line || '', 60, 830);
  c.fillStyle = '#8a847b'; c.font = '500 26px Inter'; c.fillText('18 of 18 rules evaluated \u00B7 under 50 ms', 60, 880);
}, renderer)); };
const evPlate = roundedPlate(3.2, 4.0, 0.12, 0.26, M.porcelain); evPlate.position.copy(EVID); scene.add(evPlate);
const evPaper = paperSheet(2.8, 3.6, evidTex({}), 0.1); evPaper.position.copy(EVID).add(V(0, 0.24, 0)); scene.add(evPaper);
const STAMP_AT = EVID.clone().add(V(0.85, 0.25, 1.15));
const evBlobAllow = buildWaxSeal(0.38, M.waxEmber, renderer, '\u2713'), evBlobDeny = buildWaxSeal(0.38, M.waxDeep, renderer, '\u2715');
for (const b of [evBlobAllow, evBlobDeny]) { b.position.copy(STAMP_AT); b.visible = false; scene.add(b); }
const stamp = new THREE.Group();
{
  const pts = profile([[0, 0], [0.44, 0], [0.46, 0.05], [0.4, 0.12], [0.18, 0.22], [0.13, 0.6], [0.22, 0.78], [0.3, 0.98], [0.22, 1.12], [0, 1.16]], 60);
  const h = new THREE.Mesh(new THREE.LatheGeometry(pts, 64), M.inkMetal); h.castShadow = true; stamp.add(h);
  const k = new THREE.Mesh(new THREE.SphereGeometry(0.2, 32, 16), M.porcelain); k.position.y = 1.15; k.castShadow = true; stamp.add(k);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.02, 8, 40), M.emberMetal); band.rotation.x = Math.PI / 2; band.position.y = 0.6; stamp.add(band);
}
scene.add(stamp);
const STAMP_REST = EVID.clone().add(V(2.3, 0, 1.6));
{ const lb = label('Evidence', 'signed for every decision', renderer); lb.position.copy(EVID).add(V(0, 1.6, -2.6)); scene.add(lb); }
// phone
const phone = buildPhone(renderer); phone.group.visible = false; scene.add(phone.group);
// token, attacker
const token = buildToken(renderer); scene.add(token.group);
const shard = buildShard(5, 0.9); scene.add(shard);
const frags = buildFragments(22, 9); scene.add(frags.group);
const flash = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ color: C.coral, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(flash);
const probe = new THREE.Group();
for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.08 * (1 - i * 0.13), 16, 10), new THREE.MeshBasicMaterial({ color: i ? C.hot : C.tint, transparent: true, opacity: 1 - i * 0.15 })); probe.add(s); }
probe.visible = false; scene.add(probe);

// ---------------- timeline ----------------
let S = null; // current scene timeline
function buildTimeline(sc) {
  const sd = sc.attack ? 0.55 : 0.72;
  const segs = []; const add = (name, dur) => segs.push({ name, dur });
  add('intro', 3.2); if (sc.attack) add('attack', 3.6); add('travel', 2.8); add('rules', 18 * sd); add('assemble', 2.8);
  const a = assemble(sc.results);
  let final;
  if (a.outcome === 'ALLOW') { add('settle', 3.6); add('evidence', 3.2); final = { v: 'ALLOW', codes: [] }; }
  else if (a.outcome === 'DENY') { add('block', 3.0); add('evidence', 3.2); final = { v: 'DENY', codes: a.codes }; }
  else { add('hold', 2.4); add('ask', 4.4); if (sc.stepup === 'approve') { add('approved', 1.8); add('settle', 3.6); final = { v: 'ALLOW', codes: [], line: 'STEP_UP ' + a.codes.join(', ') + ' \u2192 approved by you' }; } else { add('timeout', 3.0); final = { v: 'DENY', codes: ['STEPUP_TIMEOUT', ...a.codes], line: 'STEP_UP \u2192 no answer \u2192 DENY' }; } add('evidence', 3.2); }
  add('end', 1.4);
  let t = 0; for (const s of segs) { s.t0 = t; t += s.dur; s.t1 = t; }
  const firstDeny = sc.results.findIndex(r => r.r === 'DENY');
  const seg = n => segs.find(s => s.name === n);
  return { sc, segs, seg, total: t, sd, a, final, firstDeny };
}
const START = AGENT.clone().add(V(0, 2.95, 0)), LATCH = V(-8.2, 3.6, 7.4), ENTRY = ringPos(0), EXIT = ringPos(18), HOLD = V(0, 2.45, 0), PAYEE_REST = PAYEE.clone().add(V(0, 0.62, 0));
const SHARD_FROM = V(-2, 9, 13);

function segAt(t) { for (const s of S.segs) if (t < s.t1) return s; return S.segs[S.segs.length - 1]; }
function rulesP(t) { const r = S.seg('rules'); if (t < r.t0) return -1; return Math.min(18, (t - r.t0) / S.sd); }
function stationTime(k) { return S.seg('rules').t0 + (k + 0.5) * S.sd; }
const restAfterRules = () => S.firstDeny >= 0 ? ringPos(S.firstDeny + 0.5) : EXIT;

function tokenPose(t) {
  const sg = segAt(t), u = clamp01((t - sg.t0) / sg.dur);
  const out = { pos: V(0, 0, 0), head: V(1, 0, 0) };
  switch (sg.name) {
    case 'intro': { const e = ease(sm(0.25, 1, u)); out.pos = bez(START.clone().add(V(0, -0.4 * (1 - sm(0, 0.25, u)), 0)), V(-11.0, 4.8, 6.6), LATCH, e); break; }
    case 'attack': { out.pos = LATCH.clone().add(V(0, Math.sin(u * 6) * 0.05, 0)); if (u > 0.55 && u < 0.72) out.pos.x += Math.sin(u * 120) * 0.06; break; }
    case 'travel': { const e = ease(u); const c = V(-5.0, 6.4, 5.0); out.pos = bez(LATCH, c, ENTRY, e); out.head = bez(LATCH, c, ENTRY, Math.min(1, e + 0.02)).sub(out.pos); if (out.head.lengthSq() < 1e-6) out.head = tangentAt(0); break; }
    case 'rules': { let p = rulesP(t); if (S.firstDeny >= 0) p = Math.min(p, S.firstDeny + 0.5); out.pos = ringPos(p).add(V(0, Math.sin(p * 9) * 0.015, 0)); out.head = tangentAt(p); break; }
    case 'assemble': case 'block': { out.pos = restAfterRules(); out.head = tangentAt(S.firstDeny >= 0 ? S.firstDeny + 0.5 : 18); if (sg.name === 'assemble' && S.firstDeny < 0) out.pos.y += sm(0, 1, u) * 0.4; break; }
    case 'hold': { const e = ease(u); const from = EXIT.clone().add(V(0, 0.4, 0)); out.pos = bez(from, V(-1.5, 3.2, 1.6), HOLD, e); out.head = V(1, 0, 0); break; }
    case 'ask': case 'approved': case 'timeout': { out.pos = HOLD.clone().add(V(0, Math.sin(t * 2) * 0.04, 0)); out.head = V(1, 0, 0); break; }
    case 'settle': { const from = S.final.line ? HOLD : EXIT.clone().add(V(0, 0.4, 0)); const e = ease(u); const c = from.clone().lerp(PAYEE_REST, 0.5).add(V(0, 6, 0)); out.pos = bez(from, c, PAYEE_REST, e); out.head = V(1, 0, 0); break; }
    default: { // evidence / end
      if (S.final.v === 'ALLOW') out.pos = PAYEE_REST.clone(); else if (S.final.line) out.pos = HOLD.clone(); else out.pos = restAfterRules();
      out.head = S.final.v === 'ALLOW' || S.final.line ? V(1, 0, 0) : tangentAt(S.firstDeny + 0.5);
    }
  }
  return { ...out, sg, u };
}

function shatterTime() { if (!S.sc.attack || S.firstDeny < 0) return Infinity; return stationTime(S.firstDeny) + 0.12; }

// ---------------- camera direction ----------------
const OV = { pos: V(0, 21, 30.5), look: V(0, 0.2, 0.8) };
function camFor(t, tp) {
  const sg = tp.sg, u = tp.u; let pos, look;
  const rulesCam = (p) => { const a = angAt(p); return { pos: V(0.9 * Math.cos(a - 1.1), 4.9, 0.9 * Math.sin(a - 1.1)), look: V((RT + 0.3) * Math.cos(a + 0.3), 0.3, (RT + 0.3) * Math.sin(a + 0.3)) }; };
  switch (sg.name) {
    case 'intro': pos = OV.pos.clone().lerp(V(-5, 7.8, 15.5), sm(0.2, 1, u)); look = OV.look.clone().lerp(V(-8.5, 1.8, 1.0), sm(0.2, 1, u)); break;
    case 'attack': { const sp = shard.position; if (S.sc.attack === 'tamper' && u < 0.5) { look = INTENT_P.clone().add(V(0.6, 0.5, 0.2)); pos = look.clone().add(V(2.2, 5.2, 6.2)); } else { look = tp.pos.clone().lerp(sp, 0.4); pos = look.clone().add(V(4.2, 4.6, 11.5)); } break; }
    case 'travel': { const rc = rulesCam(0); pos = V(-5, 7.2, 13).lerp(rc.pos, sm(0.25, 1, u)); look = tp.pos.clone().lerp(rc.look, sm(0.5, 1, u)); break; }
    case 'rules': { const rc = rulesCam(rulesP(t)); pos = rc.pos; look = rc.look; break; }
    case 'assemble': pos = V(0, 12.6, 6.4); look = V(0, 0.2, -0.5); break;
    case 'block': { const p = S.firstDeny + 0.5, a = angAt(p); pos = V(1.0 * Math.cos(a - 0.7), 2.9, 1.0 * Math.sin(a - 0.7)); look = ringPos(p, 0.5); break; }
    case 'hold': case 'ask': case 'approved': case 'timeout': pos = V(3.6, 8.6, 18.2); look = V(2.6, 1.6, 3.4); break;
    case 'settle': pos = V(9.5, 9.5, 18.5); look = V(8.0, 1.0, 2.0).lerp(tp.pos, 0.3); break;
    default: pos = EVID.clone().add(V(-3.4, 7.4, 8.8)); look = EVID.clone().add(V(0.4, 0.6, 0.2));
  }
  const asp = camera.aspect;
  if (asp < 0.9) {
    if (sg.name === 'rules' || sg.name === 'block') {
      const pp = sg.name === 'block' ? S.firstDeny + 0.5 : rulesP(t); const a = angAt(pp);
      look = V((RT - 0.2) * Math.cos(a + 0.07), 0.3, (RT - 0.2) * Math.sin(a + 0.07));
      pos = V(1.1 * Math.cos(a - 0.35), 6.4, 1.1 * Math.sin(a - 0.35));
    } else if (sg.name === 'assemble') { pos = V(0, 17.5, 4.2); look = V(0, 0, 0); }
    else { const k = sg.name === 'intro' && u < 0.3 ? 1.05 : 1.3; pos = look.clone().add(pos.clone().sub(look).multiplyScalar(k)); }
  }
  return { pos, look };
}

// ---------------- apply state ----------------
let T = 0, playing = true, guided = true, tour = false, sceneIdx = 0, clockT = 0;
const camLook = V(0, 0.5, 0);
const tmpQ = new THREE.Quaternion();

function headingToRotY(h) { return Math.atan2(h.x, h.z); }

function apply(t, dtCam) {
  const tp = tokenPose(t); const sg = tp.sg, u = tp.u; const sc = S.sc;
  const p = rulesP(t);
  // lid
  let open;
  if (sg.name === 'intro' || sg.name === 'attack') open = 0;
  else if (sg.name === 'travel') open = sm(0.05, 0.55, u);
  else if (sg.name === 'settle') open = 1 - sm(0.3, 0.85, u);
  else if (sg.name === 'evidence') open = S.final.v === 'ALLOW' ? 0 : 1 - sm(0, 0.35, u);
  else if (sg.name === 'end') open = 0;
  else open = 1;
  const oe = ease(open);
  seal.lidR.position.set(oe * 5.6, oe * 3.4, -oe * 1.2); seal.lidR.rotation.z = -oe * 0.55; seal.lidR.rotation.x = -oe * 0.12;
  seal.lidL.position.set(-oe * 5.6, oe * 3.4, -oe * 1.2); seal.lidL.rotation.z = oe * 0.55; seal.lidL.rotation.x = -oe * 0.12;

  // gates
  gates.forEach((g, k) => {
    const res = sc.results[k];
    const revealed = p >= k + 0.5;
    g.setStatus(revealed ? res.r : '', res.r === 'STEP_UP' ? (Math.sin(clockT * 6) * 0.5 + 0.5) : 0);
    const near = sg.name === 'rules' ? Math.max(0, 1 - Math.abs(p - (k + 0.5)) * 1.7) : 0;
    g.beam.material.opacity = near * 0.32; g.beam.material.color.setHex(res.r === 'DENY' && revealed ? C.deep : res.r === 'STEP_UP' && revealed ? C.ember : C.hot);
    g.setShutter(res.r === 'DENY' ? sm(0, 0.35, p - (k + 0.5)) : 0);
    const close = sg.name === 'rules' || sg.name === 'block' || (sg.name === 'travel' && u > 0.6);
    const focus = sg.name === 'block' ? S.firstDeny + 0.5 : Math.max(0, p);
    const d = (k + 0.5) - focus;
    const showP = !close || (d > -1.6 && d < 3.2);
    g.plaque.visible = showP;
    g.plaque.scale.setScalar(close && Math.abs(d) < 0.6 ? 1.12 : 1);
    const segMat = segs[k]; const lit = clamp01(p - k);
    segMat.emissive.setHex(res.r === 'DENY' && p >= k + 0.5 ? C.deep : res.r === 'STEP_UP' && p >= k + 0.5 ? C.ember : C.hot); segMat.emissiveIntensity = lit * (res.r === 'PASS' ? 0.9 : 1.8);
  });
  // assembly beams
  const asm = S.seg('assemble');
  const au = clamp01((t - asm.t0) / asm.dur);
  asmBeams.forEach((b, k) => { const on = t >= asm.t0 && t < asm.t1; b.visible = on; if (on) { const r = sc.results[k].r; b.material = beamMats[r]; const g = sm(k / 18 * 0.4, k / 18 * 0.4 + 0.25, au); b.scale.set(1, 1, Math.max(0.001, g * b.userData.len)); } });
  // core display
  let coreO;
  if (t < asm.t0 + asm.dur * 0.55) coreO = { v: '\u2026', top: 'OUTCOME', sub: `${Math.max(0, Math.min(18, Math.floor(p + 0.5)))} / 18 rules run` };
  else coreO = { v: S.a.outcome, codes: S.a.codes, top: 'OUTCOME' };
  if (['ask', 'hold'].includes(sg.name)) coreO = { v: 'STEP_UP', codes: S.a.codes, top: 'WAITING FOR YOU' };
  if (['approved', 'settle', 'evidence', 'end'].includes(sg.name) && S.final.line && S.final.v === 'ALLOW') coreO = { v: 'ALLOW', top: 'APPROVED BY YOU', sub: 'after step-up' };
  if (['timeout', 'evidence', 'end'].includes(sg.name) && S.final.line && S.final.v === 'DENY' && (sg.name !== 'timeout' || u > 0.45)) coreO = { v: 'DENY', codes: ['STEPUP_TIMEOUT'], top: 'NO ANSWER' };
  core.show(coreO);
  const cv = coreO.v; core.ringMat.emissive.setHex(cv === 'DENY' ? C.deep : cv === 'STEP_UP' ? C.ember : cv === 'ALLOW' ? C.hot : C.hot); core.ringMat.emissiveIntensity = cv === '\u2026' ? 0.25 : (cv === 'STEP_UP' ? 1.2 + Math.sin(clockT * 5) * 0.6 : 1.6);

  // token
  token.group.position.copy(tp.pos); token.group.rotation.set(0, headingToRotY(tp.head), 0);
  const atkSeg = S.seg('attack');
  const hit = sc.attack && t >= atkSeg.t0 + atkSeg.dur * 0.62;
  const tok = hit ? sc.tokenAfter : sc.token;
  token.setFace(tok);
  token.group.scale.setScalar(hit && sc.attack === 'amount' ? 1.0 + 0.3 * sm(0.62, 0.8, (t - atkSeg.t0) / atkSeg.dur) : 1);
  token.badRing.visible = !!hit; token.badRing.rotation.x = clockT * 2;
  const inHold = ['hold', 'ask'].includes(sg.name) || (sg.name === 'approved' && u < 0.6) || (sg.name === 'timeout' && u < 0.45);
  token.holdRing.visible = inHold; token.holdRing.rotation.x = clockT * 1.5; token.holdRing.scale.setScalar(1 + Math.sin(clockT * 4) * 0.05);
  const caged = (S.final.v === 'DENY' && !S.final.line && t >= stationTime(Math.max(0, S.firstDeny)) + 0.3) || (S.final.line && S.final.v === 'DENY' && (sg.name === 'evidence' || sg.name === 'end' || (sg.name === 'timeout' && u > 0.45)));
  token.cage.visible = !!caged; token.cage.rotation.x = clockT * 0.8; token.cage.rotation.z = clockT * 0.5;
  const inside = ['rules', 'assemble', 'block', 'hold', 'ask', 'approved', 'timeout'].includes(sg.name) || (sg.name === 'travel' && u > 0.7);
  tokenLight.intensity = inside ? 6 : 0; tokenLight.position.copy(tp.pos).add(V(0, 0.9, 0));
  tokenLight.color.setHex(caged ? 0xE06A3A : 0xFFB27A);

  // probe (trace keeps running after a DENY hold)
  probe.visible = sg.name === 'rules' && S.firstDeny >= 0 && p > S.firstDeny + 0.5;
  if (probe.visible) probe.children.forEach((s, i) => s.position.copy(ringPos(Math.max(S.firstDeny + 0.5, p - i * 0.09), 0.62)));

  // attacker shard
  const tsh = shatterTime();
  let shardVis = false;
  if (sc.attack && t >= atkSeg.t0 && t < tsh) {
    shardVis = true;
    const attachOff = V(0, 0.52, -0.25);
    const attachedPos = tp.pos.clone().add(attachOff.clone().applyAxisAngle(V(0, 1, 0), headingToRotY(tp.head)));
    if (t < atkSeg.t1) {
      const au2 = (t - atkSeg.t0) / atkSeg.dur;
      if (sc.attack === 'tamper') {
        const PP = INTENT_P.clone().add(V(1.7, 1.9, -1.4));
        if (au2 < 0.3) shard.position.copy(bez(SHARD_FROM, V(-8, 8, 6), PP, ease(au2 / 0.3)));
        else if (au2 < 0.45) shard.position.copy(PP).add(V(Math.sin(au2 * 90) * 0.15, -Math.abs(Math.sin(au2 * 40)) * 0.3, 0));
        else shard.position.copy(bez(PP, V(-9.5, 4.5, 1.5), attachedPos, ease(sm(0.45, 0.62, au2))));
      } else shard.position.copy(bez(SHARD_FROM, V(-4, 7, 9), attachedPos, ease(sm(0, 0.62, au2))));
      shard.scale.setScalar(1 - 0.5 * sm(0.5, 0.62, au2));
      shard.lookAt(au2 < 0.62 ? tp.pos : tp.pos.clone().add(V(0, -1, 0)));
      shard.rotateZ(au2 * 7);
    } else { shard.position.copy(attachedPos); shard.scale.setScalar(0.5); shard.lookAt(tp.pos); shard.rotateZ(clockT * 3); }
  }
  shard.visible = shardVis;
  // tampered paper
  const tampered = sc.attack === 'tamper' && t >= atkSeg.t0 + atkSeg.dur * 0.36;
  paper.material.map = intentTex(tampered); crack.visible = tampered;
  // fragments
  const dt = t - tsh;
  frags.group.visible = dt >= 0 && dt < 30;
  if (frags.group.visible) {
    const origin = ringPos(S.firstDeny + 0.5, 1.1);
    for (const f of frags.list) { const tt = Math.min(dt, 1.4); const pos = origin.clone().addScaledVector(f.v, tt * 0.9); pos.y += -4.9 * tt * tt * 0.6; pos.y = Math.max(0.24, pos.y); const rpos = Math.hypot(pos.x, pos.z); if (rpos > 5.1) { pos.x *= 5.1 / rpos; pos.z *= 5.1 / rpos; } f.m.position.copy(pos); f.m.rotation.set(f.w.x * tt, f.w.y * tt, f.w.z * tt); }
    flash.visible = dt < 0.6; flash.position.copy(origin); flash.scale.setScalar(0.2 + dt * 1.6); flash.material.opacity = 0.3 * (1 - dt / 0.6);
  } else flash.visible = false;

  // phone
  const holdSeg = S.seg('hold');
  const phoneOn = holdSeg && t >= holdSeg.t0;
  phone.group.visible = !!phoneOn;
  if (phoneOn) {
    const rise = sm(holdSeg.t0, holdSeg.t0 + 1.4, t);
    const ev = S.seg('evidence'); const down = sm(ev.t0, ev.t0 + 1.0, t);
    phone.group.position.copy(PHONE).add(V(0, -3.5 * (1 - rise) - 3.5 * down, 0));
    phone.group.lookAt(V(3.6, 8.6, 18.2)); phone.group.rotateY(Math.sin(clockT) * 0.03);
    let st = 'ask', secs = 60;
    if (sg.name === 'ask') secs = S.sc.stepup === 'approve' ? 60 - u * 17 : 60 - u * 48;
    if (sg.name === 'timeout') secs = 12 * (1 - sm(0, 0.45, u));
    if (['approved', 'settle', 'evidence', 'end'].includes(sg.name) && S.sc.stepup === 'approve') st = 'approved';
    if ((sg.name === 'timeout' && u > 0.45) || (S.sc.stepup === 'timeout' && ['evidence', 'end'].includes(sg.name))) st = 'timeout';
    phone.set(st, secs);
  }

  // evidence + stamp
  const ev = S.seg('evidence'); const eu = clamp01((t - ev.t0) / ev.dur);
  const stamped = t >= ev.t0 + ev.dur * 0.42;
  const evT = evidTex(stamped ? { v: S.final.v, codes: S.final.codes, line: S.final.line || (S.final.v === 'ALLOW' ? 'All 18 rules passed.' : 'Blocked before money moved.'), trace: sc.results.map(r => r.r) } : {}); if (evPaper.material.map !== evT) evPaper.material.map = evT;
  const blob = S.final.v === 'ALLOW' ? evBlobAllow : evBlobDeny; evBlobAllow.visible = evBlobDeny.visible = false;
  blob.visible = stamped; blob.scale.setScalar(stamped ? Math.min(1, 0.6 + (eu - 0.42) * 6) : 1);
  const on = t >= ev.t0;
  const over = on ? (eu < 0.42 ? sm(0.0, 0.25, eu) : 1 - sm(0.6, 0.9, eu)) : 0;
  const press = on ? (eu < 0.42 ? sm(0.22, 0.42, eu) : 1 - sm(0.47, 0.6, eu)) : 0;
  stamp.position.copy(STAMP_REST.clone().lerp(STAMP_AT, over)).add(V(0, Math.sin(over * Math.PI) * 1.6 + over * (1 - press) * 1.2 + (over > 0.99 ? -0.05 * press : 0), 0));
  if (over > 0.99) stamp.position.y = STAMP_AT.y + 0.22 + (1 - press) * 1.2;
  stamp.visible = true;

  scene.userData.agentOrb.rotation.z = clockT * 0.6;

  // camera
  if (guided) {
    const want = camFor(t, tp);
    const k = 1 - Math.exp(-dtCam * 2.4);
    camera.position.lerp(want.pos, k); camLook.lerp(want.look, k);
    camera.lookAt(camLook); controls.target.copy(camLook);
  }
  updateUI(t, tp, p);
}

// ---------------- UI ----------------
const $ = id => document.getElementById(id);
const sceneBox = $('scenes');
const chipEls = [];
let lastGroup = '';
SCENES.forEach((sc, i) => {
  if (sc.group !== lastGroup) { const g = document.createElement('span'); g.className = 'grp'; g.textContent = sc.group === 'attack' ? 'Attacks' : 'Decisions'; sceneBox.appendChild(g); lastGroup = sc.group; }
  const b = document.createElement('button'); b.className = 'chip' + (sc.group === 'attack' ? ' attack' : ''); b.textContent = sc.label; b.onclick = () => { tour = false; tourBtn.classList.remove('on'); loadScene(i); };
  sceneBox.appendChild(b); chipEls.push(b);
});
const tourBtn = document.createElement('button'); tourBtn.className = 'chip'; tourBtn.textContent = 'Tour all \u21BB'; tourBtn.onclick = () => { tour = !tour; tourBtn.classList.toggle('on', tour); if (tour) loadScene(0); }; sceneBox.appendChild(tourBtn);
const traceList = $('traceList');
const traceEls = RULES.map((r, k) => { const li = document.createElement('li'); li.innerHTML = `<span class="rid">${r.id}</span><span class="nm">${r.name}</span><span class="st">\u2014</span>`; li.onclick = () => { T = stationTime(k) + 0.01; playing = false; }; traceList.appendChild(li); return li; });

let uiKey = '';
function updateUI(t, tp, p) {
  const sg = tp.sg, u = tp.u, sc = S.sc;
  $('scrub').value = Math.round(t / S.total * 1000);
  $('btnPlay').textContent = playing ? '\u275A\u275A' : '\u25B6';
  let id = 'BOUND', name = sc.title, res = '', text = '';
  const curK = Math.min(17, Math.floor(Math.max(0, p)));
  switch (sg.name) {
    case 'intro': id = 'INTENT'; name = 'You sign the intent'; text = `Pay ${INTENT.payee} ${INTENT.amount} for ${INTENT.purpose}, valid until ${INTENT.expiry}. Your AI agent now starts the payment.`; break;
    case 'attack': id = 'ATTACK'; name = sc.label; res = 'ATTACK'; text = sc.attackText + ' The payment still has to pass through Bound.'; break;
    case 'travel': id = 'BOUND'; name = 'Into the seal'; text = 'The seal opens. Every payment is checked against the signed intent before any money moves.'; break;
    case 'rules': {
      const r = RULES[curK], rs = sc.results[curK];
      const evald = p >= curK + 0.5;
      id = r.id; name = r.name; res = evald ? rs.r : 'CHECKING'; if (res === 'CHECKING') res = '';
      text = `Checks: ${r.check}` + (evald ? ` \u2192 ${rs.r === 'PASS' ? 'Pass.' : rs.code + '. ' + (rs.note || '')}` : '');
      if (S.firstDeny >= 0 && p > S.firstDeny + 0.5) text += ` Payment held at ${RULES[S.firstDeny].id}; every rule still runs, so the trace is complete.`;
      break;
    }
    case 'assemble': id = 'R00\u2013R17'; name = 'Outcome assembled'; res = u > 0.55 ? S.a.outcome : ''; text = 'DENY if any rule denied, else STEP_UP if any stepped up, else ALLOW.' + (u > 0.55 && S.a.codes.length ? ' Codes: ' + S.a.codes.join(', ') + '.' : ''); break;
    case 'block': id = 'DENY'; name = 'Blocked before money moves'; res = 'DENY'; text = sc.attack ? `The ${sc.label.toLowerCase()} attack is stopped at ${RULES[S.firstDeny].id} ${RULES[S.firstDeny].name}. No money moved.` : `Stopped at ${RULES[S.firstDeny].id} ${RULES[S.firstDeny].name} (${S.a.codes.join(', ')}). No money moved.`; break;
    case 'hold': id = 'STEP_UP'; name = 'Held for you'; res = 'STEP_UP'; text = 'Bound pauses the payment and asks you on WhatsApp, with voice as a fallback.'; break;
    case 'ask': id = 'STEP_UP'; name = 'Waiting for your answer'; res = 'STEP_UP'; text = `R12 NEW_PAYEE: first payment to ${INTENT.payee}. Approve continues; deny or timeout becomes DENY.`; break;
    case 'approved': id = 'APPROVED'; name = 'You approved'; res = 'ALLOW'; text = 'Your approval is recorded. The payment continues.'; break;
    case 'timeout': id = 'TIMEOUT'; name = 'No answer in time'; res = u > 0.45 ? 'DENY' : 'STEP_UP'; text = 'No answer becomes DENY (STEPUP_TIMEOUT). A step-up never auto-allows.'; break;
    case 'settle': id = 'ALLOW'; name = 'Money moves to the payee'; res = 'ALLOW'; text = `${INTENT.amount} settles to ${INTENT.payee}. The seal closes.`; break;
    default: id = 'EVIDENCE'; name = 'Signed evidence stamped'; res = S.final.v; text = 'The decision and the full R00\u2013R17 trace are signed, so the record is tamper-evident.'; break;
  }
  const k = [id, name, res, text, p.toFixed(1), sg.name].join('|');
  if (k !== uiKey) {
    uiKey = k;
    $('capId').textContent = id; $('capName').textContent = name; const cr = $('capRes'); cr.textContent = res; cr.className = 'cap-res ' + res; $('capText').textContent = text;
    traceEls.forEach((li, j) => { const done = p >= j + 0.5; const r = sc.results[j].r; li.className = (done ? 'done ' + r : '') + (sg.name === 'rules' && j === curK ? ' cur' : ''); li.querySelector('.st').textContent = done ? (r === 'STEP_UP' ? 'STEP' : r) : '\u2014'; });
    const showOut = t >= S.seg('assemble').t0 + S.seg('assemble').dur * 0.55;
    const fin = ['approved', 'timeout', 'settle', 'evidence', 'end'].includes(sg.name) && S.final.line && (sg.name !== 'timeout' || u > 0.45);
    const ov = $('outcomeV'); const v = !showOut ? '\u2014' : fin ? S.final.v : S.a.outcome; ov.textContent = v; ov.className = 'v ' + v;
    $('outcomeCodes').textContent = !showOut ? '' : fin ? S.final.line : S.a.codes.join(' \u00B7 ');
  }
}

function loadScene(i) {
  sceneIdx = i; S = buildTimeline(SCENES[i]); T = 0; playing = true; guided = true; $('btnCam').classList.add('on');
  chipEls.forEach((c, j) => c.classList.toggle('on', j === i));
  const ticks = $('ticks'); ticks.innerHTML = '';
  for (let k = 0; k < 18; k++) { const s = document.createElement('span'); const r = S.sc.results[k].r; s.className = r === 'DENY' ? 'dn' : r === 'STEP_UP' ? 'su' : ''; s.style.left = (stationTime(k) / S.total * 100) + '%'; ticks.appendChild(s); }
  uiKey = '';
}
$('btnPlay').onclick = () => { if (T >= S.total - 0.01) T = 0; playing = !playing; };
$('btnReplay').onclick = () => { T = 0; playing = true; guided = true; $('btnCam').classList.add('on'); };
const curRule = () => Math.floor(rulesP(T) - 0.5 + 1e-6);
$('btnNext').onclick = () => { const k = Math.min(17, Math.max(0, curRule() + 1)); T = stationTime(k) + 0.01; playing = false; guided = true; };
$('btnPrev').onclick = () => { const k = Math.max(0, curRule() - (rulesP(T) > 18 ? 0 : 1)); T = stationTime(Math.min(17, k)) + 0.01; playing = false; guided = true; };
$('scrub').oninput = e => { T = e.target.value / 1000 * S.total; playing = false; };
$('btnCam').onclick = () => { guided = !guided; $('btnCam').classList.toggle('on', guided); };
controls.addEventListener('start', () => { guided = false; $('btnCam').classList.remove('on'); });
window.addEventListener('keydown', e => { if (e.code === 'Space') { e.preventDefault(); $('btnPlay').click(); } if (e.code === 'ArrowRight') $('btnNext').click(); if (e.code === 'ArrowLeft') $('btnPrev').click(); });

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < 0.9 ? 58 : 40;
  if (w / h > 1.2 && w > 900) camera.setViewOffset(w, h, Math.round(w * 0.09), Math.round(h * 0.05), w, h); else if (w / h < 0.9) camera.setViewOffset(w, h, 0, Math.round(h * 0.13), w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

// ---------------- loop ----------------
const clock = new THREE.Clock();
function frame(dt) {
  clockT += dt;
  if (playing) { T += dt; if (T >= S.total) { if (tour) { loadScene((sceneIdx + 1) % SCENES.length); } else { T = S.total; playing = false; } } }
  apply(Math.min(T, S.total - 1e-4), dt);
  if (!guided) controls.update();
  renderer.render(scene, camera);
}
const api = window.__sim = {
  ready: false, manual: false,
  scenes: SCENES.map(s => s.key),
  setScene(key) { loadScene(SCENES.findIndex(s => s.key === key)); },
  total: () => S.total,
  segs: () => S.segs.map(s => ({ name: s.name, t0: s.t0, t1: s.t1 })),
  stationTime: k => stationTime(k),
  // jump to time and let the guided camera settle (for screenshots)
  seek(t, settle = 120) { playing = false; T = t; for (let i = 0; i < settle; i++) apply(T, 1 / 30); renderer.render(scene, camera); },
  step(dt) { frame(dt); },
  play(v = true) { playing = v; },
  setTour(v) { tour = v; },
};
loadScene(0);
function loop() { const dt = Math.min(0.05, clock.getDelta()); if (!api.manual) frame(dt); requestAnimationFrame(loop); }
loop();
api.ready = true;
