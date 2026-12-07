import { bootScene, getScene } from "./scene3d.js";

const LAYERS = ["L1 Identity", "L2 Intent", "L3 Hard $", "L4 Soft $", "L5 Drift", "L6 Risk"];

const scenarios = [
  {
    id: "JRN-01",
    title: "Happy grocery payment",
    summary: "Scripted agent pays BigBasket within intent. Engine ALLOW. Fake PSP counts one create_payment.",
    expected: "ALLOW",
    gate: "SANDBOX",
    layers: { fire: [], hard: [], on: ["L1 Identity", "L2 Intent", "L3 Hard $", "L4 Soft $"] },
    steps: [
      { node: "clock", tag: "clock", msg: "Freeze clock → 2026-12-06T18:00:00+05:30", from: null },
      { node: "keys", tag: "keys", msg: "Accept bnd_test_… · reject any bnd_live_ (IDN-08)", from: "clock" },
      { node: "agent", tag: "agent", msg: "tools/call initiate_payment amount=76400 payee=bigbasket_rzp_mid", from: "keys" },
      { node: "proxy", tag: "proxy", msg: "MCP proxy holds call · forwards to Bound /v1/check", from: "agent" },
      { node: "api", tag: "engine", msg: "Layered decide: intent valid · amount under cap · payee match", from: "proxy" },
      { node: "api", tag: "allow", msg: "Verdict ALLOW · environment=sandbox", from: null },
      { node: "psp", tag: "psp", msg: "Fake Razorpay create_payment · count=1 · no live rail", from: "api" },
      { node: "evidence", tag: "evidence", msg: "Evidence pack sealed · gate ceiling SANDBOX (not FULL)", from: "psp" },
    ],
    psp: 1,
    verdict: "ALLOW",
  },
  {
    id: "BND-01",
    title: "Amount drift → STEP_UP",
    summary: "Amount at cap but far from expected. L3 R08 passes; L5 R08s fires AMOUNT_DRIFT.",
    expected: "STEP_UP · AMOUNT_DRIFT",
    gate: "SANDBOX",
    layers: { fire: ["L5 Drift"], hard: [], on: ["L1 Identity", "L2 Intent", "L3 Hard $"] },
    steps: [
      { node: "agent", tag: "agent", msg: "Payment at cap, far from expected amount", from: null },
      { node: "proxy", tag: "proxy", msg: "Proxy forwards check · holds payout until resolve", from: "agent" },
      { node: "api", tag: "engine", msg: "L3 R08: under hard cap → pass", from: "proxy" },
      { node: "api", tag: "step_up", msg: "L5 R08s: AMOUNT_DRIFT → STEP_UP", from: null },
      { node: "stepup", tag: "step_up", msg: "WhatsApp / voice cue: approve | deny | timeout", from: "api" },
      { node: "stepup", tag: "step_up", msg: "Simulator replies approve · signed callback", from: null },
      { node: "psp", tag: "psp", msg: "After confirm, fake PSP may dispatch · still sandbox", from: "stepup" },
      { node: "evidence", tag: "evidence", msg: "Step-up transcript in evidence · environment=sandbox", from: "psp" },
    ],
    psp: 1,
    verdict: "STEP_UP",
  },
  {
    id: "BND-02",
    title: "Over cap → DENY",
    summary: "Cap plus ₹0.01. Hard money layer denies AMOUNT_OVER_CAP. Zero PSP dispatch.",
    expected: "DENY · AMOUNT_OVER_CAP",
    gate: "SANDBOX",
    layers: { fire: [], hard: ["L3 Hard $"], on: ["L1 Identity", "L2 Intent"] },
    steps: [
      { node: "agent", tag: "agent", msg: "initiate_payment amount = cap + ₹0.01", from: null },
      { node: "proxy", tag: "proxy", msg: "Proxy → /v1/check", from: "agent" },
      { node: "api", tag: "deny", msg: "L3 R08 hard deny · AMOUNT_OVER_CAP", from: "proxy" },
      { node: "proxy", tag: "deny", msg: "Fail-closed: tool call blocked · no upstream payout", from: "api" },
      { node: "psp", tag: "psp", msg: "Fake PSP create_payment count stays 0", from: null },
      { node: "evidence", tag: "evidence", msg: "DENY recorded · gate still SANDBOX max", from: "proxy" },
    ],
    psp: 0,
    verdict: "DENY",
  },
  {
    id: "CON-01",
    title: "20-way concurrency race",
    summary: "Twenty parallel calls on a one-use intent. Exactly one ALLOW; nineteen INTENT_CONSUMED.",
    expected: "ALLOW×1 · DENY×19",
    gate: "SANDBOX",
    layers: { fire: [], hard: ["L2 Intent"], on: ["L1 Identity", "L3 Hard $"] },
    steps: [
      { node: "clock", tag: "clock", msg: "Shared freeze · barrier harness ready", from: null },
      { node: "agent", tag: "agent", msg: "Spawn 20 parallel tools/call · barrier=true", from: "clock" },
      { node: "proxy", tag: "proxy", msg: "Proxy fans out checks to API", from: "agent" },
      { node: "api", tag: "engine", msg: "Postgres CAS on intent use · one winner", from: "proxy" },
      { node: "api", tag: "allow", msg: "1× ALLOW · 19× DENY INTENT_CONSUMED", from: null },
      { node: "psp", tag: "psp", msg: "assert_psp_count create_payment == 1", from: "api" },
      { node: "evidence", tag: "evidence", msg: "Concurrency goldens stay byte-stable under seed 42", from: "psp" },
    ],
    psp: 1,
    verdict: "ALLOW / DENY",
  },
  {
    id: "CHAOS-DB",
    title: "DB down · fail-closed",
    summary: "Fault injector drops Postgres. Engine cannot decide safely. Zero PSP dispatch.",
    expected: "fail-closed · 0 dispatch",
    gate: "SANDBOX",
    layers: { fire: [], hard: ["L1 Identity"], on: [] },
    steps: [
      { node: "chaos", tag: "chaos", msg: "Toxiproxy: pg down · named kill point armed", from: null },
      { node: "agent", tag: "agent", msg: "Normal initiate_payment attempt", from: "chaos" },
      { node: "proxy", tag: "proxy", msg: "Proxy still reaches API health edge", from: "agent" },
      { node: "api", tag: "error", msg: "Decide path unavailable · fail closed", from: "proxy" },
      { node: "psp", tag: "psp", msg: "create_payment never called · count=0", from: null },
      { node: "evidence", tag: "evidence", msg: "Degradation mode logged · nightly chaos suite", from: "api" },
    ],
    psp: 0,
    verdict: "FAIL-CLOSED",
  },
  {
    id: "IDN-08",
    title: "Live key rejected",
    summary: "Sandbox key gate rejects bnd_live_ and raises an alert. No scenario proceeds.",
    expected: "reject + alert",
    gate: "SANDBOX",
    layers: { fire: [], hard: ["L1 Identity"], on: [] },
    steps: [
      { node: "keys", tag: "keys", msg: "Presented key prefix bnd_live_", from: null },
      { node: "keys", tag: "error", msg: "IDN-08: live key rejected in sandbox build", from: null },
      { node: "api", tag: "deny", msg: "Request never enters decide()", from: "keys" },
      { node: "psp", tag: "psp", msg: "No PSP traffic · isolation holds", from: null },
      { node: "evidence", tag: "evidence", msg: "Alert + audit row · production symbols absent", from: "api" },
    ],
    psp: 0,
    verdict: "REJECTED",
  },
];

const els = {
  select: document.getElementById("scenarioSelect"),
  runBtn: document.getElementById("runBtn"),
  stepBtn: document.getElementById("stepBtn"),
  resetBtn: document.getElementById("resetBtn"),
  camBtn: document.getElementById("camBtn"),
  speed: document.getElementById("speedRange"),
  log: document.getElementById("eventLog"),
  logCount: document.getElementById("logCount"),
  brief: document.getElementById("brief"),
  caseId: document.getElementById("caseId"),
  layers: document.getElementById("layers"),
  verdict: document.getElementById("verdictStat"),
  psp: document.getElementById("pspStat"),
  gate: document.getElementById("gateStat"),
  clockPill: document.getElementById("clockPill"),
  speedValue: document.getElementById("speedValue"),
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
  els.select.disabled = v;
}

function renderBrief(sc) {
  els.caseId.textContent = sc.id;
  els.brief.innerHTML = `
    <p>${sc.summary}</p>
    <dl>
      <dt>Expected</dt><dd>${sc.expected}</dd>
      <dt>Gate max</dt><dd>${sc.gate}</dd>
      <dt>CLI</dt><dd><code>bound-sbx run --case ${sc.id}</code></dd>
    </dl>
  `;
  els.layers.innerHTML = LAYERS.map((name) => {
    let cls = "layer-chip";
    if (sc.layers.hard.includes(name)) cls += " hard";
    else if (sc.layers.fire.includes(name)) cls += " fire";
    else if (sc.layers.on.includes(name)) cls += " on";
    return `<span class="${cls}">${name}</span>`;
  }).join("");
  els.gate.textContent = sc.gate;
  els.verdict.textContent = "—";
  els.verdict.style.color = "";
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
  els.logCount.textContent = `${index + 1} events`;
}

function resetLog() {
  els.log.innerHTML = "";
  els.logCount.textContent = "0 events";
  state.stepIndex = -1;
  state.lastNode = null;
  els.verdict.textContent = "—";
  els.verdict.style.color = "";
  els.psp.textContent = "0";
  scene()?.clearActive();
}

async function playStep(step, index, sc) {
  const s = scene();
  const from = step.from || state.lastNode;
  if (s && from && from !== step.node) {
    const speed = Number(els.speed.value) || 1;
    await s.travelTo(from, step.node, 0.55 / speed);
  }
  s?.activate(step.node, step.tag);
  appendLog(step, index);
  state.lastNode = step.node;

  if (index === sc.steps.length - 1) {
    els.verdict.textContent = sc.verdict;
    els.psp.textContent = String(sc.psp);
    const denyish =
      sc.verdict.includes("DENY") || sc.verdict === "REJECTED" || sc.verdict === "FAIL-CLOSED";
    els.verdict.style.color = denyish
      ? "var(--bad)"
      : sc.verdict.includes("STEP")
        ? "var(--warn)"
        : "var(--ok)";
    els.clockPill.textContent = sc.id === "CHAOS-DB" ? "faults armed" : "clock frozen";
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
    await wait(Math.max(120, 420 / speed));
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

function populateSelect() {
  els.select.innerHTML = scenarios
    .map((s) => `<option value="${s.id}">${s.id} — ${s.title}</option>`)
    .join("");
}

function syncSpeedLabel() {
  if (els.speedValue) els.speedValue.textContent = `${Number(els.speed.value).toFixed(1)}×`;
}

bootScene();
populateSelect();
renderBrief(currentScenario());
syncSpeedLabel();

els.speed.addEventListener("input", syncSpeedLabel);

els.select.addEventListener("change", () => {
  state.abort = true;
  setRunning(false);
  state.scenarioId = els.select.value;
  resetLog();
  renderBrief(currentScenario());
});

els.runBtn.addEventListener("click", () => {
  void runScenario();
});
els.stepBtn.addEventListener("click", () => {
  void stepOnce();
});
els.resetBtn.addEventListener("click", () => {
  state.abort = true;
  setRunning(false);
  resetLog();
  renderBrief(currentScenario());
});
els.camBtn.addEventListener("click", () => scene()?.resetCamera());
