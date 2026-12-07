import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";

const COLORS = {
  bg: 0x0a0c0b,
  floor: 0x101412,
  grid: 0x1c2622,
  teal: 0x3dd6c6,
  amber: 0xf0b429,
  rose: 0xff6b6b,
  ok: 0x5ad67d,
  metal: 0x1a2a24,
  metalHi: 0x2a3f37,
  steel: 0x4a635a,
  dark: 0x101816,
};

const NODES = {
  agent: { label: "Agent sim", pos: [-6.2, 0, -1.2], height: 2.2, accent: 0x2a8f7e },
  proxy: { label: "MCP proxy", pos: [-2.4, 0, -1.2], height: 2.4, accent: 0x2f6f8a },
  api: { label: "Bound engine", pos: [1.5, 0, -1.0], height: 3.4, accent: 0x3dd6c6 },
  stepup: { label: "Step-up", pos: [-2.4, 0, 2.8], height: 2.0, accent: 0xc9922e },
  psp: { label: "Fake PSP", pos: [5.6, 0, -0.2], height: 2.3, accent: 0x3d7a4a },
  evidence: { label: "Evidence", pos: [5.6, 0, 2.9], height: 1.8, accent: 0x3a7a78 },
  clock: { label: "Clock", pos: [-6.2, 0, 2.8], height: 1.7, accent: 0x6a7a50 },
  chaos: { label: "Chaos", pos: [1.5, 0, 2.9], height: 1.9, accent: 0xb84a4a },
  keys: { label: "Key gate", pos: [-4.4, 0, 2.8], height: 1.8, accent: 0x4a7a68 },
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

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.45,
    metalness: opts.metalness ?? 0.35,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  });
}

function cast(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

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
    this._spinParts = [];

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
    this.scene.fog = new THREE.Fog(COLORS.bg, 16, 38);

    this.camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 100);
    this.camera.position.set(10.2, 7.6, 12.4);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.reduced;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 7;
    this.controls.maxDistance = 22;
    this.controls.maxPolarAngle = Math.PI * 0.45;
    this.controls.target.set(0.2, 1.15, 0.4);
    this.controls.update();

    this.scene.add(new THREE.AmbientLight(0xb8cfc4, 0.48));
    const key = new THREE.DirectionalLight(0xf2fff8, 1.15);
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
    const fill = new THREE.DirectionalLight(0x3dceb8, 0.35);
    fill.position.set(-10, 6, -4);
    this.scene.add(fill);
    const rim = new THREE.PointLight(0xf0b429, 0.4, 28);
    rim.position.set(0, 5.5, 5.5);
    this.scene.add(rim);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(2, 2);
    this.renderer.domElement.addEventListener("pointermove", (e) => {
      const r = this.renderer.domElement.getBoundingClientRect();
      this.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      this._hoverX = e.clientX;
      this._hoverY = e.clientY;
    });

    if (typeof ResizeObserver !== "undefined") {
      this._ro = new ResizeObserver(() => this._resize());
      this._ro.observe(this.container);
    }
  }

  _buildWorld() {
    const floor = cast(
      new THREE.Mesh(
        new THREE.CircleGeometry(16, 64),
        mat(COLORS.floor, { roughness: 0.92, metalness: 0.08 })
      )
    );
    floor.rotation.x = -Math.PI / 2;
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
      const link = this._makeLink(NODES[a].pos, NODES[b].pos, NODES[a].height, NODES[b].height);
      this.links.push(link);
      this.scene.add(link.line);
    }

    this.packet = cast(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 24, 24),
        mat(COLORS.teal, { emissive: COLORS.teal, emissiveIntensity: 1.4, roughness: 0.25, metalness: 0.2 })
      )
    );
    this.packet.visible = false;
    this.scene.add(this.packet);
    this.packetLight = new THREE.PointLight(COLORS.teal, 0, 4);
    this.packet.add(this.packetLight);
  }

  _pad(w = 2.2, d = 2.2) {
    const pad = cast(new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), mat(COLORS.metal, { roughness: 0.85 })));
    pad.position.y = 0.05;
    const lip = cast(
      new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.92, 0.04, d * 0.92),
        mat(COLORS.metalHi, { roughness: 0.7, metalness: 0.45 })
      )
    );
    lip.position.y = 0.12;
    return [pad, lip];
  }

  _makeNode(id, def) {
    const group = new THREE.Group();
    group.position.set(def.pos[0], 0, def.pos[2]);
    group.userData.id = id;

    const builders = {
      api: () => this._buildEngine(def),
      agent: () => this._buildAgent(def),
      proxy: () => this._buildProxy(def),
      psp: () => this._buildPsp(def),
      stepup: () => this._buildStepup(def),
      evidence: () => this._buildEvidence(def),
      clock: () => this._buildClock(def),
      chaos: () => this._buildChaos(def),
      keys: () => this._buildKeys(def),
    };

    const built = (builders[id] || builders.api)();
    for (const part of built.parts) group.add(part);

    const light = new THREE.PointLight(COLORS.teal, 0, 4);
    light.position.y = def.height + 0.4;
    group.add(light);

    const labelEl = document.createElement("div");
    labelEl.className = "node-label";
    labelEl.textContent = def.label;
    const label = new CSS2DObject(labelEl);
    label.position.set(0, def.height + 0.55, 0);
    group.add(label);

    for (const m of built.pick) m.userData.id = id;

    return {
      id,
      group,
      body: built.pick[0],
      pick: built.pick,
      highlight: built.highlight,
      cap: built.cap,
      light,
      labelEl,
      baseY: def.height,
      pulse: 0,
      spin: built.spin || [],
    };
  }

  _buildEngine(def) {
    const parts = [...this._pad(2.8, 2.8)];
    const pick = [];
    const highlight = [];

    const pedestal = cast(
      new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 0.35, 24), mat(COLORS.metalHi, { metalness: 0.55 }))
    );
    pedestal.position.y = 0.35;
    parts.push(pedestal);
    pick.push(pedestal);

    // layered policy rings (L1–L6)
    const layerColors = [0x2a4a40, 0x2f5a48, 0x356a52, 0x3a7a5c, 0x458a66, 0x3dd6c6];
    for (let i = 0; i < 6; i++) {
      const ring = cast(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.95 - i * 0.04, 1.0 - i * 0.04, 0.32, 24),
          mat(layerColors[i], { metalness: 0.4, roughness: 0.4 })
        )
      );
      ring.position.y = 0.7 + i * 0.36;
      parts.push(ring);
      pick.push(ring);
      highlight.push(ring.material);
    }

    // glowing core
    const core = cast(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.35, 2.4, 20),
        mat(COLORS.teal, { emissive: COLORS.teal, emissiveIntensity: 0.55, metalness: 0.2, roughness: 0.3 })
      )
    );
    core.position.y = 1.7;
    parts.push(core);
    pick.push(core);
    highlight.push(core.material);

    // cooling fins
    for (let i = 0; i < 8; i++) {
      const fin = cast(
        new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.6, 0.55), mat(COLORS.steel, { metalness: 0.7, roughness: 0.35 }))
      );
      const a = (i / 8) * Math.PI * 2;
      fin.position.set(Math.cos(a) * 0.72, 1.8, Math.sin(a) * 0.72);
      fin.rotation.y = -a;
      parts.push(fin);
    }

    // top crown / decide head
    const crown = cast(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.75, 0.35, 16),
        mat(COLORS.teal, { emissive: COLORS.teal, emissiveIntensity: 0.35, metalness: 0.5 })
      )
    );
    crown.position.y = 3.05;
    parts.push(crown);
    highlight.push(crown.material);

    const orb = cast(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 20, 20),
        mat(0xdffffa, { emissive: COLORS.teal, emissiveIntensity: 0.8, metalness: 0.1, roughness: 0.2 })
      )
    );
    orb.position.y = 3.4;
    parts.push(orb);
    this._spinParts.push(orb);

    // status lights
    ["ALLOW", "STEP", "DENY"].forEach((name, i) => {
      const c = [COLORS.ok, COLORS.amber, COLORS.rose][i];
      const lamp = cast(
        new THREE.Mesh(
          new THREE.SphereGeometry(0.08, 12, 12),
          mat(c, { emissive: c, emissiveIntensity: 0.4 })
        )
      );
      lamp.position.set(-0.45 + i * 0.45, 0.58, 1.05);
      parts.push(lamp);
    });

    return { parts, pick, highlight, cap: crown, spin: [orb] };
  }

  _buildAgent(def) {
    const parts = [...this._pad(2.2, 2.2)];
    const pick = [];
    const highlight = [];
    const bodyMat = mat(def.accent, { metalness: 0.35, roughness: 0.4 });
    highlight.push(bodyMat);

    const torso = cast(new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.7, 6, 12), bodyMat));
    torso.position.y = 1.15;
    parts.push(torso);
    pick.push(torso);

    const head = cast(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 18, 18),
        mat(0xd8ebe2, { metalness: 0.2, roughness: 0.35, emissive: COLORS.teal, emissiveIntensity: 0.15 })
      )
    );
    head.position.y = 1.95;
    parts.push(head);
    pick.push(head);
    highlight.push(head.material);

    // visor
    const visor = cast(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.12, 0.18),
        mat(COLORS.teal, { emissive: COLORS.teal, emissiveIntensity: 0.7, metalness: 0.3 })
      )
    );
    visor.position.set(0, 1.98, 0.22);
    parts.push(visor);

    // arms
    for (const side of [-1, 1]) {
      const arm = cast(new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.45, 4, 8), bodyMat));
      arm.position.set(side * 0.62, 1.2, 0);
      arm.rotation.z = side * 0.35;
      parts.push(arm);
    }

    // tool call badge
    const badge = cast(
      new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.28, 0.08), mat(COLORS.dark, { metalness: 0.5 }))
    );
    badge.position.set(0, 1.15, 0.48);
    parts.push(badge);
    const led = cast(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 10, 10),
        mat(COLORS.ok, { emissive: COLORS.ok, emissiveIntensity: 0.8 })
      )
    );
    led.position.set(0.22, 1.15, 0.54);
    parts.push(led);

    const antenna = cast(
      new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), mat(COLORS.steel, { metalness: 0.7 }))
    );
    antenna.position.y = 2.35;
    parts.push(antenna);
    const tip = cast(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 10, 10),
        mat(COLORS.amber, { emissive: COLORS.amber, emissiveIntensity: 0.6 })
      )
    );
    tip.position.y = 2.58;
    parts.push(tip);

    return { parts, pick, highlight, cap: tip };
  }

  _buildProxy(def) {
    const parts = [...this._pad(2.4, 2.2)];
    const pick = [];
    const highlight = [];
    const frameMat = mat(def.accent, { metalness: 0.5, roughness: 0.35 });
    highlight.push(frameMat);

    // gateway arch
    const left = cast(new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.9, 0.45), frameMat));
    left.position.set(-0.7, 1.1, 0);
    const right = cast(new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.9, 0.45), frameMat));
    right.position.set(0.7, 1.1, 0);
    const top = cast(new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.35, 0.5), frameMat));
    top.position.y = 2.15;
    parts.push(left, right, top);
    pick.push(left, right, top);

    // portal plane
    const portal = cast(
      new THREE.Mesh(
        new THREE.PlaneGeometry(1.1, 1.5),
        mat(COLORS.teal, {
          emissive: COLORS.teal,
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.35,
          roughness: 0.2,
          metalness: 0.1,
        })
      )
    );
    portal.position.set(0, 1.15, 0);
    parts.push(portal);
    highlight.push(portal.material);

    // MCP badge cylinder
    const hub = cast(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.35, 0.5, 16),
        mat(COLORS.metalHi, { metalness: 0.6, emissive: COLORS.teal, emissiveIntensity: 0.2 })
      )
    );
    hub.rotation.z = Math.PI / 2;
    hub.position.set(0, 2.35, 0);
    parts.push(hub);
    this._spinParts.push(hub);

    // dual pipes in/out
    for (const z of [-0.55, 0.55]) {
      const pipe = cast(
        new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.2, 10), mat(COLORS.steel, { metalness: 0.7 }))
      );
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(0, 0.55, z);
      parts.push(pipe);
    }

    const shield = cast(
      new THREE.Mesh(
        new THREE.TorusGeometry(0.55, 0.05, 8, 24),
        mat(COLORS.ok, { emissive: COLORS.ok, emissiveIntensity: 0.4 })
      )
    );
    shield.position.y = 1.15;
    parts.push(shield);

    return { parts, pick, highlight, cap: hub, spin: [hub] };
  }

  _buildPsp(def) {
    const parts = [...this._pad(2.5, 2.3)];
    const pick = [];
    const highlight = [];
    const vaultMat = mat(def.accent, { metalness: 0.55, roughness: 0.35 });
    highlight.push(vaultMat);

    const vault = cast(new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.7, 1.5), vaultMat));
    vault.position.y = 1.05;
    parts.push(vault);
    pick.push(vault);

    // door
    const door = cast(
      new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.3, 0.12), mat(COLORS.metalHi, { metalness: 0.65, roughness: 0.3 }))
    );
    door.position.set(0, 1.05, 0.78);
    parts.push(door);

    // dial
    const dial = cast(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 0.12, 20),
        mat(COLORS.steel, { metalness: 0.8, roughness: 0.25 })
      )
    );
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0, 1.15, 0.88);
    parts.push(dial);
    this._spinParts.push(dial);

    const handle = cast(
      new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 0.1), mat(COLORS.amber, { metalness: 0.6 }))
    );
    handle.position.set(0, 0.75, 0.9);
    parts.push(handle);

    // ₹ badge
    const badge = cast(
      new THREE.Mesh(
        new THREE.CircleGeometry(0.22, 20),
        mat(COLORS.amber, { emissive: COLORS.amber, emissiveIntensity: 0.35 })
      )
    );
    badge.position.set(0, 1.55, 0.9);
    parts.push(badge);

    // counting bars
    for (let i = 0; i < 4; i++) {
      const bar = cast(
        new THREE.Mesh(
          new THREE.BoxGeometry(0.15, 0.25 + i * 0.12, 0.15),
          mat(COLORS.teal, { emissive: COLORS.teal, emissiveIntensity: 0.25 })
        )
      );
      bar.position.set(-0.55 + i * 0.35, 0.35 + (0.25 + i * 0.12) / 2, 1.0);
      parts.push(bar);
    }

    const cap = cast(
      new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 0.12, 1.3),
        mat(COLORS.teal, { emissive: COLORS.teal, emissiveIntensity: 0.2 })
      )
    );
    cap.position.y = 1.96;
    parts.push(cap);

    return { parts, pick, highlight, cap, spin: [dial] };
  }

  _buildStepup(def) {
    const parts = [...this._pad(2.2, 2.0)];
    const pick = [];
    const highlight = [];

    // phone
    const phone = cast(
      new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.35, 0.12), mat(COLORS.dark, { metalness: 0.5, roughness: 0.3 }))
    );
    phone.position.set(-0.35, 1.0, 0);
    parts.push(phone);
    pick.push(phone);

    const screen = cast(
      new THREE.Mesh(
        new THREE.PlaneGeometry(0.55, 1.05),
        mat(COLORS.teal, { emissive: COLORS.teal, emissiveIntensity: 0.45, roughness: 0.2 })
      )
    );
    screen.position.set(-0.35, 1.0, 0.07);
    parts.push(screen);
    highlight.push(screen.material);

    // WhatsApp-ish bubble
    const bubble = cast(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 14, 14),
        mat(COLORS.ok, { emissive: COLORS.ok, emissiveIntensity: 0.35 })
      )
    );
    bubble.position.set(-0.35, 1.85, 0.15);
    parts.push(bubble);

    // voice speaker
    const speaker = cast(
      new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.7, 16), mat(def.accent, { metalness: 0.4 }))
    );
    speaker.position.set(0.55, 0.7, 0);
    parts.push(speaker);
    pick.push(speaker);
    highlight.push(speaker.material);

    const cone = cast(
      new THREE.Mesh(
        new THREE.ConeGeometry(0.55, 0.45, 16),
        mat(COLORS.amber, { emissive: COLORS.amber, emissiveIntensity: 0.25, metalness: 0.3 })
      )
    );
    cone.position.set(0.55, 1.25, 0);
    parts.push(cone);

    // DTMF keys
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const key = cast(
          new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.18), mat(COLORS.metalHi, { metalness: 0.5 }))
        );
        key.position.set(0.25 + c * 0.25, 0.35, -0.35 + r * 0.3);
        parts.push(key);
      }
    }

    return { parts, pick, highlight, cap: bubble };
  }

  _buildEvidence(def) {
    const parts = [...this._pad(2.1, 2.0)];
    const pick = [];
    const highlight = [];

    // sealed pack stack
    const colors = [0x2a4a48, 0x355a58, 0x3a6a68];
    for (let i = 0; i < 3; i++) {
      const pack = cast(
        new THREE.Mesh(new THREE.BoxGeometry(1.3 - i * 0.08, 0.28, 1.0 - i * 0.05), mat(colors[i], { metalness: 0.25 }))
      );
      pack.position.y = 0.4 + i * 0.32;
      pack.rotation.y = (i - 1) * 0.08;
      parts.push(pack);
      pick.push(pack);
      highlight.push(pack.material);
    }

    // ribbon seal
    const seal = cast(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 1.1, 1.05),
        mat(COLORS.amber, { emissive: COLORS.amber, emissiveIntensity: 0.3 })
      )
    );
    seal.position.set(0, 0.85, 0);
    parts.push(seal);

    // verify stamp
    const stamp = cast(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.12, 20),
        mat(COLORS.teal, { emissive: COLORS.teal, emissiveIntensity: 0.4, metalness: 0.4 })
      )
    );
    stamp.position.y = 1.55;
    parts.push(stamp);

    const check = cast(
      new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 8, 16, Math.PI), mat(COLORS.ok, { emissive: COLORS.ok, emissiveIntensity: 0.5 }))
    );
    check.position.set(0, 1.7, 0.2);
    check.rotation.x = -0.4;
    parts.push(check);

    return { parts, pick, highlight, cap: stamp };
  }

  _buildClock(def) {
    const parts = [...this._pad(1.9, 1.9)];
    const pick = [];
    const highlight = [];

    const face = cast(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.75, 0.8, 0.25, 32),
        mat(COLORS.metalHi, { metalness: 0.5, roughness: 0.35 })
      )
    );
    face.position.y = 1.0;
    parts.push(face);
    pick.push(face);

    const dial = cast(
      new THREE.Mesh(
        new THREE.CircleGeometry(0.65, 32),
        mat(0xd8ebe2, { roughness: 0.6, metalness: 0.1, emissive: COLORS.teal, emissiveIntensity: 0.08 })
      )
    );
    dial.rotation.x = -Math.PI / 2;
    dial.position.y = 1.14;
    parts.push(dial);
    highlight.push(dial.material);

    const handH = cast(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.35, 0.04), mat(COLORS.dark)));
    handH.position.set(0, 1.18, 0.12);
    handH.rotation.x = 0.3;
    parts.push(handH);

    const handM = cast(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.48, 0.04),
        mat(COLORS.teal, { emissive: COLORS.teal, emissiveIntensity: 0.4 })
      )
    );
    handM.position.set(0.1, 1.18, 0.05);
    handM.rotation.z = -0.6;
    parts.push(handM);
    this._spinParts.push(handM);

    // freeze badge
    const freeze = cast(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.22, 0.2),
        mat(COLORS.amber, { emissive: COLORS.amber, emissiveIntensity: 0.35 })
      )
    );
    freeze.position.y = 0.35;
    parts.push(freeze);

    return { parts, pick, highlight, cap: face, spin: [handM] };
  }

  _buildChaos(def) {
    const parts = [...this._pad(2.0, 2.0)];
    const pick = [];
    const highlight = [];
    const bodyMat = mat(def.accent, { metalness: 0.35, roughness: 0.45 });
    highlight.push(bodyMat);

    const body = cast(new THREE.Mesh(new THREE.DodecahedronGeometry(0.7, 0), bodyMat));
    body.position.y = 1.0;
    parts.push(body);
    pick.push(body);
    this._spinParts.push(body);

    // lightning spikes
    for (let i = 0; i < 5; i++) {
      const spike = cast(
        new THREE.Mesh(
          new THREE.ConeGeometry(0.12, 0.7, 5),
          mat(COLORS.amber, { emissive: COLORS.amber, emissiveIntensity: 0.35 })
        )
      );
      const a = (i / 5) * Math.PI * 2;
      spike.position.set(Math.cos(a) * 0.55, 1.35, Math.sin(a) * 0.55);
      spike.rotation.z = Math.cos(a) * 0.6;
      spike.rotation.x = Math.sin(a) * 0.6;
      parts.push(spike);
    }

    const warn = cast(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 12, 12),
        mat(COLORS.rose, { emissive: COLORS.rose, emissiveIntensity: 0.7 })
      )
    );
    warn.position.y = 1.85;
    parts.push(warn);

    return { parts, pick, highlight, cap: warn, spin: [body] };
  }

  _buildKeys(def) {
    const parts = [...this._pad(1.9, 1.9)];
    const pick = [];
    const highlight = [];

    // padlock body
    const lock = cast(
      new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.85, 0.55), mat(def.accent, { metalness: 0.55, roughness: 0.35 }))
    );
    lock.position.y = 0.85;
    parts.push(lock);
    pick.push(lock);
    highlight.push(lock.material);

    const shackle = cast(
      new THREE.Mesh(
        new THREE.TorusGeometry(0.35, 0.08, 8, 20, Math.PI),
        mat(COLORS.steel, { metalness: 0.8, roughness: 0.25 })
      )
    );
    shackle.position.y = 1.4;
    shackle.rotation.z = Math.PI;
    parts.push(shackle);

    // key
    const keyShaft = cast(
      new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 10), mat(COLORS.amber, { metalness: 0.7 }))
    );
    keyShaft.rotation.z = Math.PI / 2;
    keyShaft.position.set(0.55, 0.55, 0.45);
    parts.push(keyShaft);

    const keyHead = cast(
      new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.06, 8, 16),
        mat(COLORS.amber, { emissive: COLORS.amber, emissiveIntensity: 0.25, metalness: 0.6 })
      )
    );
    keyHead.position.set(1.05, 0.55, 0.45);
    parts.push(keyHead);

    // bnd_test_ LED
    const ok = cast(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 12, 12),
        mat(COLORS.ok, { emissive: COLORS.ok, emissiveIntensity: 0.7 })
      )
    );
    ok.position.set(-0.2, 0.95, 0.32);
    parts.push(ok);

    const bad = cast(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 12, 12),
        mat(COLORS.rose, { emissive: COLORS.rose, emissiveIntensity: 0.25 })
      )
    );
    bad.position.set(0.2, 0.95, 0.32);
    parts.push(bad);

    const gate = cast(
      new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.12, 0.2),
        mat(COLORS.teal, { emissive: COLORS.teal, emissiveIntensity: 0.25 })
      )
    );
    gate.position.y = 1.85;
    parts.push(gate);

    return { parts, pick, highlight, cap: gate };
  }

  _makeLink(a, b, ha, hb) {
    const start = new THREE.Vector3(a[0], ha * 0.55, a[2]);
    const end = new THREE.Vector3(b[0], hb * 0.55, b[2]);
    const mid = start.clone().lerp(end, 0.5);
    mid.y += 1.5;
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 48, 0.04, 8, false),
      mat(COLORS.teal, {
        emissive: COLORS.teal,
        emissiveIntensity: 0.2,
        transparent: true,
        opacity: 0.45,
        roughness: 0.3,
        metalness: 0.45,
      })
    );
    return { line: tube, curve, mat: tube.material };
  }

  _resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w < 2 || h < 2) return;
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
      for (const part of this._spinParts) {
        part.rotation.y += dt * 0.6;
      }
      for (const node of Object.values(this.nodes)) {
        if (node.pulse > 0) {
          node.pulse = Math.max(0, node.pulse - dt);
          const k = Math.sin(t * 10) * 0.5 + 0.5;
          node.light.intensity = 0.4 + k * 1.8;
          node.group.position.y = Math.sin(t * 6) * 0.04;
        } else if (node.id !== this.activeId) {
          node.light.intensity = THREE.MathUtils.lerp(node.light.intensity, 0.05, 0.08);
          node.group.position.y = THREE.MathUtils.lerp(node.group.position.y, 0, 0.1);
        }
      }
      // idle engine core glow breathe
      const eng = this.nodes.api;
      if (eng && eng.id !== this.activeId) {
        eng.light.intensity = 0.15 + Math.sin(t * 1.5) * 0.08;
      }
      if (this.packet.visible) {
        this.packet.rotation.y += dt * 2;
        this.packetLight.intensity = 1.2 + Math.sin(t * 8) * 0.5;
      }
    }

    if (this.packetTween) {
      this.packetTween.u += dt / this.packetTween.dur;
      const u = Math.min(1, this.packetTween.u);
      this.packet.position.copy(this.packetTween.curve.getPoint(u));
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
    const meshes = Object.values(this.nodes).flatMap((n) => n.pick);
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
    this.camera.position.set(10.2, 7.6, 12.4);
    this.controls.target.set(0.2, 1.15, 0.4);
    this.controls.update();
  }

  clearActive() {
    this.activeId = null;
    for (const node of Object.values(this.nodes)) {
      for (const m of node.highlight) {
        m.emissiveIntensity = Math.min(m.emissiveIntensity, 0.35);
      }
      if (node.cap?.material?.emissive) {
        node.cap.material.color.setHex(COLORS.teal);
        node.cap.material.emissive.setHex(COLORS.teal);
        node.cap.material.emissiveIntensity = 0.25;
      }
      node.labelEl.classList.remove("hot", "warn", "bad");
      node.pulse = 0;
      node.light.intensity = 0.05;
      node.light.color.setHex(COLORS.teal);
      node.group.position.y = 0;
    }
    for (const link of this.links) {
      link.mat.opacity = 0.45;
      link.mat.color.setHex(COLORS.teal);
      if (link.mat.emissive) {
        link.mat.emissive.setHex(COLORS.teal);
        link.mat.emissiveIntensity = 0.2;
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

    for (const m of node.highlight) {
      m.emissive = new THREE.Color(color);
      m.emissiveIntensity = 0.55;
    }
    if (node.cap?.material) {
      node.cap.material.color.setHex(color);
      if (node.cap.material.emissive) {
        node.cap.material.emissive.setHex(color);
        node.cap.material.emissiveIntensity = 0.9;
      }
    }
    node.light.color.setHex(color);
    node.light.intensity = 1.8;
    node.pulse = 1.4;
    node.labelEl.classList.add(
      mood === "deny" || mood === "error" ? "bad" : mood === "step_up" || mood === "chaos" ? "warn" : "hot"
    );

    for (let i = 0; i < LINKS.length; i++) {
      const [a, b] = LINKS[i];
      if (a === id || b === id) {
        this.links[i].mat.opacity = 0.95;
        this.links[i].mat.color.setHex(color);
        if (this.links[i].mat.emissive) {
          this.links[i].mat.emissive.setHex(color);
          this.links[i].mat.emissiveIntensity = 0.8;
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
      if (!this.nodes[fromId] || !this.nodes[toId]) {
        resolve();
        return;
      }
      const start = new THREE.Vector3(
        NODES[fromId].pos[0],
        NODES[fromId].height * 0.55,
        NODES[fromId].pos[2]
      );
      const end = new THREE.Vector3(NODES[toId].pos[0], NODES[toId].height * 0.55, NODES[toId].pos[2]);
      const mid = start.clone().lerp(end, 0.5);
      mid.y += 1.7;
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
