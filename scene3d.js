import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";

const COLORS = {
  bg: 0x07110e,
  floor: 0x0e1a16,
  grid: 0x1f3730,
  teal: 0x3dd6c6,
  amber: 0xf0b429,
  rose: 0xff6b6b,
  ok: 0x5ad67d,
  ink: 0xd8ebe2,
  metal: 0x1a2a24,
  metalHi: 0x243832,
};

const NODES = {
  agent: { label: "Agent sim", pos: [-6.2, 0, -1.2], size: [1.6, 1.4, 1.6], color: 0x2a6f66 },
  proxy: { label: "MCP proxy", pos: [-2.4, 0, -1.2], size: [1.7, 1.8, 1.7], color: 0x2f5f78 },
  api: { label: "Bound engine", pos: [1.4, 0, -1.2], size: [2.0, 2.8, 2.0], color: 0x3a6b52 },
  stepup: { label: "Step-up", pos: [-2.4, 0, 2.6], size: [1.6, 1.5, 1.6], color: 0x7a6230 },
  psp: { label: "Fake PSP", pos: [5.4, 0, -0.2], size: [1.9, 1.7, 1.9], color: 0x3d5a40 },
  evidence: { label: "Evidence", pos: [5.4, 0, 2.8], size: [1.5, 1.2, 1.5], color: 0x355a58 },
  clock: { label: "Clock", pos: [-6.2, 0, 2.6], size: [1.2, 0.9, 1.2], color: 0x4a5540 },
  chaos: { label: "Chaos", pos: [1.4, 0, 2.8], size: [1.4, 1.1, 1.4], color: 0x6a3a3a },
  keys: { label: "Key gate", pos: [-4.4, 0, 2.6], size: [1.2, 1.0, 1.2], color: 0x456050 },
};

const LINKS = [
  ["agent", "proxy"],
  ["proxy", "api"],
  ["api", "stepup"],
  ["api", "psp"],
  ["psp", "evidence"],
  ["api", "chaos"],
  ["clock", "api"],
  ["keys", "proxy"],
];

export class SandboxScene {
  constructor(container) {
    this.container = container;
    this.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.nodes = {};
    this.packet = null;
    this.packetTween = null;
    this.links = [];
    this.clock = new THREE.Clock();
    this.activeId = null;
    this._fps = 0;
    this._frames = 0;
    this._fpsT = 0;
    this.onNodeHover = null;

    this._init();
    this._buildWorld();
    this._animate();
    window.addEventListener("resize", () => this._resize());
  }

  _init() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.setClearColor(COLORS.bg, 1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.setSize(w, h);
    this.labelRenderer.domElement.className = "label-layer";
    this.container.appendChild(this.labelRenderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(COLORS.bg, 18, 42);

    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
    this.camera.position.set(11.8, 10.2, 13.2);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.reduced;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 28;
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.target.set(1.2, 1.0, 0.6);
    this.controls.update();

    const amb = new THREE.AmbientLight(0x8fb8a8, 0.55);
    this.scene.add(amb);
    const key = new THREE.DirectionalLight(0xe8fff6, 1.15);
    key.position.set(8, 14, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 40;
    key.shadow.camera.left = -14;
    key.shadow.camera.right = 14;
    key.shadow.camera.top = 14;
    key.shadow.camera.bottom = -14;
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0x3dd6c6, 0.35);
    fill.position.set(-10, 6, -4);
    this.scene.add(fill);
    const rim = new THREE.PointLight(0xf0b429, 0.55, 30);
    rim.position.set(0, 5, 6);
    this.scene.add(rim);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(2, 2);
    this.renderer.domElement.addEventListener("pointermove", (e) => {
      const r = this.renderer.domElement.getBoundingClientRect();
      this.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      this._hoverX = e.clientX - r.left;
      this._hoverY = e.clientY - r.top;
    });

    if (typeof ResizeObserver !== "undefined") {
      this._ro = new ResizeObserver(() => this._resize());
      this._ro.observe(this.container);
    }
  }

  _buildWorld() {
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(16, 64),
      new THREE.MeshStandardMaterial({
        color: COLORS.floor,
        roughness: 0.92,
        metalness: 0.08,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(28, 28, COLORS.grid, 0x15241f);
    grid.position.y = 0.01;
    this.scene.add(grid);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(11.2, 11.45, 64),
      new THREE.MeshBasicMaterial({ color: COLORS.teal, transparent: true, opacity: 0.22 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    this.scene.add(ring);

    // floating dust
    const dustGeo = new THREE.BufferGeometry();
    const count = this.reduced ? 40 : 180;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 22;
      pos[i * 3 + 1] = Math.random() * 8 + 0.5;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 22;
    }
    dustGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({ color: 0x7fd9c8, size: 0.04, transparent: true, opacity: 0.45 })
    );
    this.scene.add(this.dust);

    for (const [id, def] of Object.entries(NODES)) {
      this.nodes[id] = this._makeNode(id, def);
      this.scene.add(this.nodes[id].group);
    }

    for (const [a, b] of LINKS) {
      const link = this._makeLink(NODES[a].pos, NODES[b].pos, NODES[a].size[1], NODES[b].size[1]);
      this.links.push(link);
      this.scene.add(link.line);
    }

    const pGeo = new THREE.SphereGeometry(0.18, 24, 24);
    const pMat = new THREE.MeshStandardMaterial({
      color: COLORS.teal,
      emissive: COLORS.teal,
      emissiveIntensity: 1.4,
      roughness: 0.25,
      metalness: 0.2,
    });
    this.packet = new THREE.Mesh(pGeo, pMat);
    this.packet.visible = false;
    this.packet.castShadow = true;
    this.scene.add(this.packet);

    const glow = new THREE.PointLight(COLORS.teal, 0, 4);
    this.packet.add(glow);
    this.packetLight = glow;
  }

  _makeNode(id, def) {
    const group = new THREE.Group();
    group.position.set(def.pos[0], 0, def.pos[2]);
    group.userData.id = id;

    const [sx, sy, sz] = def.size;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(sx, sy, sz),
      new THREE.MeshStandardMaterial({
        color: def.color,
        emissive: 0x000000,
        emissiveIntensity: 0,
        roughness: 0.55,
        metalness: 0.25,
      })
    );
    body.position.y = sy / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData.id = id;
    group.add(body);

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(sx * 0.92, 0.08, sz * 0.92),
      new THREE.MeshStandardMaterial({
        color: COLORS.teal,
        emissive: COLORS.teal,
        emissiveIntensity: 0.15,
        roughness: 0.4,
        metalness: 0.5,
      })
    );
    cap.position.y = sy + 0.04;
    group.add(cap);

    // antenna / beacon
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.35, 8),
      new THREE.MeshStandardMaterial({ color: 0xb8d4c8, metalness: 0.6, roughness: 0.3 })
    );
    beacon.position.y = sy + 0.28;
    group.add(beacon);

    const light = new THREE.PointLight(COLORS.teal, 0, 3.5);
    light.position.y = sy + 0.5;
    group.add(light);

    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(sx + 0.45, 0.08, sz + 0.45),
      new THREE.MeshStandardMaterial({ color: COLORS.metal, roughness: 0.85 })
    );
    pad.position.y = 0.04;
    pad.receiveShadow = true;
    group.add(pad);

    const labelEl = document.createElement("div");
    labelEl.className = "node-label";
    labelEl.textContent = def.label;
    const label = new CSS2DObject(labelEl);
    label.position.set(0, sy + 0.7, 0);
    group.add(label);

    return {
      id,
      group,
      body,
      cap,
      light,
      labelEl,
      baseColor: def.color,
      baseY: sy,
      pulse: 0,
    };
  }

  _makeLink(a, b, ha, hb) {
    const start = new THREE.Vector3(a[0], ha * 0.65, a[2]);
    const end = new THREE.Vector3(b[0], hb * 0.65, b[2]);
    const mid = start.clone().lerp(end, 0.5);
    mid.y += 1.4;
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 48, 0.035, 8, false),
      new THREE.MeshStandardMaterial({
        color: 0x3dd6c6,
        emissive: 0x3dd6c6,
        emissiveIntensity: 0.18,
        transparent: true,
        opacity: 0.42,
        roughness: 0.35,
        metalness: 0.4,
      })
    );
    return { line: tube, curve, mat: tube.material };
  }

  _resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.labelRenderer.setSize(w, h);
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const dt = this.clock.getDelta();
    const t = this.clock.elapsedTime;

    if (!this.reduced) {
      this.dust.rotation.y = t * 0.02;
      for (const node of Object.values(this.nodes)) {
        if (node.pulse > 0) {
          node.pulse = Math.max(0, node.pulse - dt);
          const k = Math.sin(t * 10) * 0.5 + 0.5;
          node.light.intensity = 0.4 + k * 1.8;
          node.group.position.y = Math.sin(t * 6) * 0.04;
        } else if (node.id !== this.activeId) {
          node.light.intensity = THREE.MathUtils.lerp(node.light.intensity, 0, 0.08);
          node.group.position.y = THREE.MathUtils.lerp(node.group.position.y, 0, 0.1);
        }
      }
      if (this.packet.visible) {
        this.packet.rotation.y += dt * 2;
        this.packetLight.intensity = 1.2 + Math.sin(t * 8) * 0.5;
      }
    }

    if (this.packetTween) {
      this.packetTween.u += dt / this.packetTween.dur;
      const u = Math.min(1, this.packetTween.u);
      const p = this.packetTween.curve.getPoint(u);
      this.packet.position.copy(p);
      if (u >= 1) {
        const done = this.packetTween.onDone;
        this.packetTween = null;
        if (done) done();
      }
    }

    this._frames += 1;
    this._fpsT += dt;
    if (this._fpsT >= 0.5) {
      this._fps = Math.round(this._frames / this._fpsT);
      this._frames = 0;
      this._fpsT = 0;
      const fpsEl = document.getElementById("fpsPill");
      if (fpsEl) fpsEl.textContent = `${this._fps} fps`;
    }

    this._pickHover();
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);
  }

  _pickHover() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const meshes = Object.values(this.nodes).map((n) => n.body);
    const hits = this.raycaster.intersectObjects(meshes, false);
    const tip = document.getElementById("tooltip");
    if (!hits.length) {
      if (tip) tip.hidden = true;
      if (this.onNodeHover) this.onNodeHover(null);
      return;
    }
    const id = hits[0].object.userData.id;
    if (tip) {
      tip.hidden = false;
      tip.textContent = NODES[id]?.label || id;
      tip.style.transform = `translate(${(this._hoverX || 0) + 14}px, ${(this._hoverY || 0) + 14}px)`;
    }
    if (this.onNodeHover) this.onNodeHover(id);
  }

  resetCamera() {
    this.camera.position.set(11.8, 10.2, 13.2);
    this.controls.target.set(1.2, 1.0, 0.6);
    this.controls.update();
  }

  clearActive() {
    this.activeId = null;
    for (const node of Object.values(this.nodes)) {
      node.body.material.emissive.setHex(0x000000);
      node.body.material.emissiveIntensity = 0;
      node.cap.material.emissiveIntensity = 0.15;
      node.cap.material.color.setHex(COLORS.teal);
      node.cap.material.emissive.setHex(COLORS.teal);
      node.labelEl.classList.remove("hot", "warn", "bad");
      node.pulse = 0;
      node.light.intensity = 0;
      node.light.color.setHex(COLORS.teal);
      node.group.position.y = 0;
    }
    for (const link of this.links) {
      link.mat.opacity = 0.42;
      link.mat.color.setHex(COLORS.teal);
      if (link.mat.emissive) {
        link.mat.emissive.setHex(COLORS.teal);
        link.mat.emissiveIntensity = 0.18;
      }
    }
    this.packet.visible = false;
    this.packetTween = null;
  }

  activate(id, mood = "active") {
    this.clearActiveSoft();
    const node = this.nodes[id];
    if (!node) return;
    this.activeId = id;
    const color =
      mood === "deny" || mood === "error"
        ? COLORS.rose
        : mood === "step_up" || mood === "chaos" || mood === "warn"
          ? COLORS.amber
          : mood === "allow"
            ? COLORS.ok
            : COLORS.teal;

    node.body.material.emissive = new THREE.Color(color);
    node.body.material.emissiveIntensity = 0.35;
    node.cap.material.color.setHex(color);
    node.cap.material.emissive.setHex(color);
    node.cap.material.emissiveIntensity = 0.9;
    node.light.color.setHex(color);
    node.light.intensity = 1.6;
    node.pulse = 1.4;
    node.labelEl.classList.add(
      mood === "deny" || mood === "error" ? "bad" : mood === "step_up" || mood === "chaos" ? "warn" : "hot"
    );

    // brighten links touching this node
    for (let i = 0; i < LINKS.length; i++) {
      const [a, b] = LINKS[i];
      if (a === id || b === id) {
        this.links[i].mat.opacity = 0.9;
        this.links[i].mat.color.setHex(color);
        if (this.links[i].mat.emissive) {
          this.links[i].mat.emissive.setHex(color);
          this.links[i].mat.emissiveIntensity = 0.75;
        }
      }
    }
  }

  clearActiveSoft() {
    for (const node of Object.values(this.nodes)) {
      if (node.id === this.activeId) continue;
      node.labelEl.classList.remove("hot", "warn", "bad");
    }
  }

  travelTo(fromId, toId, duration = 0.55) {
    return new Promise((resolve) => {
      const from = this.nodes[fromId];
      const to = this.nodes[toId];
      if (!from || !to) {
        resolve();
        return;
      }
      const start = new THREE.Vector3(
        NODES[fromId].pos[0],
        NODES[fromId].size[1] * 0.7,
        NODES[fromId].pos[2]
      );
      const end = new THREE.Vector3(
        NODES[toId].pos[0],
        NODES[toId].size[1] * 0.7,
        NODES[toId].pos[2]
      );
      const mid = start.clone().lerp(end, 0.5);
      mid.y += 1.6;
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      this.packet.visible = true;
      this.packet.position.copy(start);
      this.packet.material.emissive.setHex(COLORS.teal);
      this.packet.material.color.setHex(COLORS.teal);
      this.packetLight.color.setHex(COLORS.teal);
      if (this.reduced) {
        this.packet.position.copy(end);
        resolve();
        return;
      }
      this.packetTween = { curve, u: 0, dur: Math.max(0.2, duration), onDone: resolve };
    });
  }

  flashVerdict(mood) {
    const color =
      mood === "DENY" || mood === "REJECTED" || mood === "FAIL-CLOSED"
        ? COLORS.rose
        : mood === "STEP_UP"
          ? COLORS.amber
          : COLORS.ok;
    this.packet.material.color.setHex(color);
    this.packet.material.emissive.setHex(color);
    this.packetLight.color.setHex(color);
    this.packetLight.intensity = 2.2;
  }
}

let singleton = null;

export function getScene() {
  return singleton;
}

export function bootScene() {
  const el = document.getElementById("viewport");
  if (!el || singleton) return singleton;
  singleton = new SandboxScene(el);
  return singleton;
}
