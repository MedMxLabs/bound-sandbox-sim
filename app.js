import { bootScene, getScene } from "./scene3d.js";

const LAYERS = ["L1 Identity", "L2 Intent", "L3 Hard $", "L4 Soft $", "L5 Drift", "L6 Risk"];

const scenarios = [
  {
    id: "JRN-01",
    title: "Happy path payment",
    blurb: "Agent pays within intent → ALLOW",
    summary: "Scripted agent pays BigBasket within the signed intent. Engine returns ALLOW. Fake PSP records one create_payment.",
    expected: "ALLOW",
    gate: "SANDBOX",
    layers: { fire: [], hard: [], on: ["L1 Identity", "L2 Intent", "L3 Hard $", "L4 Soft $"] },
    steps: [
      { node: "clock", tag: "clock", msg: "Freeze clock for deterministic goldens", from: null },
      { node: "keys", tag: "keys", msg: "Accept bnd_test_ key · reject bnd_live_", from: "clock" },
      { node: "agent", tag: "agent", msg: "tools/call initiate_payment ₹764", from: "keys" },
      { node: "proxy", tag: "proxy", msg: "MCP proxy holds call · forwards /v1/check", from: "agent" },
      { node: "api", tag: "engine", msg: "Layered decide: intent, amount, payee match", from: "proxy" },
      { node: "api", tag: "allow", msg: "Verdict ALLOW · environment=sandbox", from: null },
      { node: "psp", tag: "psp", msg: "Fake Razorpay create_payment · count=1", from: "api" },
      { node: "evidence", tag: "evidence", msg: "Evidence sealed · gate ceiling SANDBOX", from: "psp" },
    ],
    psp: 1,
    verdict: "ALLOW",
  },
  {
    id: "BND-01",
    title: "Amount drift",
    blurb: "Far from expected → STEP_UP",
    summary: "Amount sits at cap but far from expected. Soft drift layer asks a human via WhatsApp / voice.",
    expected: "STEP_UP",
    gate: "SANDBOX",
    layers: { fire: ["L5 Drift"], hard: [], on: ["L1 Identity", "L2 Intent", "L3 Hard $"] },
    steps: [
      { node: "agent", tag: "agent", msg: "Payment at cap, far from expected", from: null },
      { node: "proxy", tag: "proxy", msg: "Proxy holds payout until resolve", from: "agent" },
      { node: "api", tag: "engine", msg: "Hard cap passes · soft drift fires", from: "proxy" },
      { node: "api", tag: "step_up", msg: "AMOUNT_DRIFT → STEP_UP", from: null },
      { node: "stepup", tag: "step_up", msg: "WhatsApp / voice step-up cue", from: "api" },
      { node: "stepup", tag: "step_up", msg: "Human approves · signed callback", from: null },
      { node: "psp", tag: "psp", msg: "After confirm, fake PSP may dispatch", from: "stepup" },
      { node: "evidence", tag: "evidence", msg: "Step-up transcript in evidence pack", from: "psp" },
    ],
    psp: 1,
    verdict: "STEP_UP",
  },
  {
    id: "BND-02",
    title: "Over hard cap",
    blurb: "₹0.01 over → DENY",
    summary: "Cap plus ₹0.01. Hard money layer denies. Zero PSP dispatch. Fail closed.",
    expected: "DENY",
    gate: "SANDBOX",
    layers: { fire: [], hard: ["L3 Hard $"], on: ["L1 Identity", "L2 Intent"] },
    steps: [
      { node: "agent", tag: "agent", msg: "initiate_payment = cap + ₹0.01", from: null },
      { node: "proxy", tag: "proxy", msg: "Proxy → Bound /v1/check", from: "agent" },
      { node: "api", tag: "deny", msg: "Hard deny · AMOUNT_OVER_CAP", from: "proxy" },
      { node: "proxy", tag: "deny", msg: "Tool call blocked · no upstream payout", from: "api" },
      { node: "psp", tag: "psp", msg: "Fake PSP count stays 0", from: null },
      { node: "evidence", tag: "evidence", msg: "DENY recorded in sandbox evidence", from: "proxy" },
    ],
    psp: 0,
    verdict: "DENY",
  },
  {
    id: "CON-01",
    title: "Concurrency race",
    blurb: "20 calls · 1 ALLOW only",
    summary: "Twenty parallel calls on a one-use intent. Exactly one ALLOW; nineteen INTENT_CONSUMED.",
    expected: "ALLOW ×1 / DENY ×19",
    gate: "SANDBOX",
    layers: { fire: [], hard: ["L2 Intent"], on: ["L1 Identity", "L3 Hard $"] },
    steps: [
      { node: "clock", tag: "clock", msg: "Shared freeze · barrier ready", from: null },
      { node: "agent", tag: "agent", msg: "Spawn 20 parallel tools/call", from: "clock" },
      { node: "proxy", tag: "proxy", msg: "Proxy fans out checks", from: "agent" },
      { node: "api", tag: "engine", msg: "CAS on intent use · one winner", from: "proxy" },
      { node: "api", tag: "allow", msg: "1× ALLOW · 19× INTENT_CONSUMED", from: null },
      { node: "psp", tag: "psp", msg: "create_payment count == 1", from: "api" },
      { node: "evidence", tag: "evidence", msg: "Concurrency goldens under seed 42", from: "psp" },
    ],
    psp: 1,
    verdict: "ALLOW / DENY",
  },
  {
    id: "CHAOS-DB",
    title: "Database down",
    blurb: "Fail-closed · 0 dispatch",
    summary: "Fault injector drops Postgres. Bound cannot decide safely, so nothing reaches the PSP.",
    expected: "FAIL-CLOSED",
    gate: "SANDBOX",
    layers: { fire: [], hard: ["L1 Identity"], on: [] },
    steps: [
      { node: "chaos", tag: "chaos", msg: "Toxiproxy: Postgres down", from: null },
      { node: "agent", tag: "agent", msg: "Normal payment attempt", from: "chaos" },
      { node: "proxy", tag: "proxy", msg: "Proxy reaches API edge", from: "agent" },
      { node: "api", tag: "error", msg: "Decide unavailable · fail closed", from: "proxy" },
      { node: "psp", tag: "psp", msg: "create_payment never called", from: null },
      { node: "evidence", tag: "evidence", msg: "Degradation logged for chaos suite", from: "api" },
    ],
    psp: 0,
    verdict: "FAIL-CLOSED",
  },
  {
    id: "IDN-08",
    title: "Live key blocked",
    blurb: "bnd_live_ rejected",
    summary: "Sandbox key gate rejects production keys and alerts. Isolation holds.",
    expected: "REJECTED",
    gate: "SANDBOX",
    layers: { fire: [], hard: ["L1 Identity"], on: [] },
    steps: [
      { node: "keys", tag: "keys", msg: "Presented key prefix bnd_live_", from: null },
      { node: "keys", tag: "error", msg: "IDN-08: live key rejected", from: null },
      { node: "api", tag: "deny", msg: "Request never enters decide()", from: "keys" },
      { node: "psp", tag: "psp", msg: "No PSP traffic", from: null },
      { node: "evidence", tag: "evidence", msg: "Alert + audit row recorded", from: "api" },
    ],
    psp: 0,
    verdict: "REJECTED",
  },
];

const els = {
  caseList: document.getElementById("caseList"),
  select: document.getElementById("scenarioSelect"),
  runBtn: document.getElementById("runBtn"),
  stepBtn: document.getElementById("stepBtn"),
  resetBtn: document.getElementById("resetBtn"),
  camBtn: document.getElementById("camBtn"),
  speed: document.getElementById("speedRange"),
  speedValue: document.getElementById("speedValue"),
  log: document.getElementById("eventLog"),
  logCount: document.getElementById("logCount"),
  briefText: document.getElementById("briefText"),
  caseId: document.getElementById("caseId"),
  expected: document.getElementById("expectedStat"),
  layers: document.getElementById("layers"),
  verdict: document.getElementById("verdictStat"),
  psp: document.getElementById("pspStat"),
  gate: document.getElementById("gateStat"),
};

const state = {
  scenarioId: scenarios[0].id,
  stepIndex: -1,
  running: false,
  abort: false,
  lastNode: null,
};

function scene() {
  return getScene();
}

function currentScenario() {
  return scenarios.find((s) => s.id === state.scenarioId) || scenarios[0];
}

function setRunning(v) {
  state.running = v;
  els.runBtn.disabled = v;
  els.stepBtn.disabled = v;
  els.caseList.querySelectorAll(".case").forEach((b) => {
    b.disabled = v;
  });
}

function syncSpeed() {
  if (els.speedValue) els.speedValue.textContent = `${Number(els.speed.value).toFixed(1)}×`;
}

function verdictClass(v) {
  if (!v || v === "Ready" || v === "—") return "";
  if (v.includes("DENY") || v === "REJECTED" || v === "FAIL-CLOSED") return "deny";
  if (v.includes("STEP")) return "step_up";
  return "allow";
}

function renderCases() {
  els.caseList.innerHTML = scenarios
    .map(
      (s) => `
      <button type="button" class="case${s.id === state.scenarioId ? " active" : ""}" data-id="${s.id}" role="option" aria-selected="${s.id === state.scenarioId}">
        <strong>${s.id} · ${s.title}</strong>
        <span>${s.blurb}</span>
      </button>`
    )
    .join("");

  els.select.innerHTML = scenarios.map((s) => `<option value="${s.id}">${s.id}</option>`).join("");
  els.select.value = state.scenarioId;
}

function renderBrief(sc) {
  els.caseId.textContent = sc.id;
  els.expected.textContent = sc.expected;
  els.briefText.textContent = sc.summary;
  els.gate.textContent = sc.gate;
  els.layers.innerHTML = LAYERS.map((name) => {
    let cls = "layer-chip";
    if (sc.layers.hard.includes(name)) cls += " hard";
    else if (sc.layers.fire.includes(name)) cls += " fire";
    else if (sc.layers.on.includes(name)) cls += " on";
    return `<span class="${cls}">${name}</span>`;
  }).join("");
  els.verdict.textContent = "Ready";
  els.verdict.className = "verdict";
  els.psp.textContent = "0";
}

function appendLog(step, index) {
  const li = document.createElement("li");
  li.innerHTML = `
    <span class="t">#${String(index + 1).padStart(2, "0")}</span>
    <span class="tag ${step.tag}">${step.tag}</span>
    <span>${step.msg}</span>
  `;
  els.log.appendChild(li);
  els.log.scrollTop = els.log.scrollHeight;
  els.logCount.textContent = String(index + 1);
}

function resetLog() {
  els.log.innerHTML = "";
  els.logCount.textContent = "0";
  state.stepIndex = -1;
  state.lastNode = null;
  els.verdict.textContent = "Ready";
  els.verdict.className = "verdict";
  els.psp.textContent = "0";
  scene()?.clearActive();
}

async function playStep(step, index, sc) {
  const s = scene();
  const from = step.from || state.lastNode;
  if (s && from && from !== step.node) {
    await s.travelTo(from, step.node, 0.55 / (Number(els.speed.value) || 1));
  }
  s?.activate(step.node, step.tag);
  appendLog(step, index);
  state.lastNode = step.node;

  if (index === sc.steps.length - 1) {
    els.verdict.textContent = sc.verdict;
    els.verdict.className = `verdict ${verdictClass(sc.verdict)}`;
    els.psp.textContent = String(sc.psp);
    const denyish =
      sc.verdict.includes("DENY") || sc.verdict === "REJECTED" || sc.verdict === "FAIL-CLOSED";
    s?.flashVerdict(denyish ? sc.verdict : sc.verdict.includes("STEP") ? "STEP_UP" : "ALLOW");
  }
}

async function runScenario() {
  state.abort = false;
  resetLog();
  const sc = currentScenario();
  renderBrief(sc);
  setRunning(true);
  const speed = Number(els.speed.value) || 1;
  for (let i = 0; i < sc.steps.length; i++) {
    if (state.abort) break;
    state.stepIndex = i;
    await playStep(sc.steps[i], i, sc);
    await wait(Math.max(140, 480 / speed));
  }
  setRunning(false);
}

async function stepOnce() {
  if (state.running) return;
  const sc = currentScenario();
  if (state.stepIndex < 0) {
    resetLog();
    renderBrief(sc);
  }
  const next = state.stepIndex + 1;
  if (next >= sc.steps.length) return;
  state.stepIndex = next;
  await playStep(sc.steps[next], next, sc);
}

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function selectCase(id) {
  state.abort = true;
  setRunning(false);
  state.scenarioId = id;
  renderCases();
  resetLog();
  renderBrief(currentScenario());
}

bootScene();
renderCases();
renderBrief(currentScenario());
syncSpeed();

els.caseList.addEventListener("click", (e) => {
  const btn = e.target.closest(".case");
  if (!btn || state.running) return;
  selectCase(btn.dataset.id);
});

els.speed.addEventListener("input", syncSpeed);
els.runBtn.addEventListener("click", () => void runScenario());
els.stepBtn.addEventListener("click", () => void stepOnce());
els.resetBtn.addEventListener("click", () => {
  state.abort = true;
  setRunning(false);
  resetLog();
  renderBrief(currentScenario());
});
els.camBtn.addEventListener("click", () => scene()?.resetCamera());
