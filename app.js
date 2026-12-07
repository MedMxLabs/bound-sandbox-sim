(() => {
  "use strict";

  const LAYERS = ["L1 Identity", "L2 Intent", "L3 Hard $", "L4 Soft $", "L5 Drift", "L6 Risk"];

  const WIRE_MAP = {
    agent: "wire1",
    proxy: "wire2",
    api: "wire3",
    stepup: "wire4",
    psp: "wire5",
    evidence: "wire5",
  };

  const NODE_ORDER_HINT = {
    agent: { x: 140, y: 90 },
    proxy: { x: 380, y: 90 },
    api: { x: 700, y: 90 },
    stepup: { x: 380, y: 210 },
    psp: { x: 1060, y: 210 },
    evidence: { x: 1060, y: 300 },
    clock: { x: 140, y: 300 },
    chaos: { x: 380, y: 300 },
    keys: { x: 620, y: 300 },
  };

  const scenarios = [
    {
      id: "JRN-01",
      title: "Happy grocery payment",
      summary: "Scripted agent pays BigBasket within intent. Engine ALLOW. Fake PSP counts one create_payment.",
      expected: "ALLOW",
      gate: "SANDBOX",
      layers: { fire: [], hard: [], on: ["L1 Identity", "L2 Intent", "L3 Hard $", "L4 Soft $"] },
      steps: [
        { t: 0, node: "clock", tag: "clock", msg: "Freeze clock → 2026-12-06T18:00:00+05:30" },
        { t: 180, node: "keys", tag: "keys", msg: "Accept bnd_test_… · reject any bnd_live_ (IDN-08)" },
        { t: 360, node: "agent", tag: "agent", msg: "tools/call initiate_payment amount=76400 payee=bigbasket_rzp_mid" },
        { t: 620, node: "proxy", tag: "proxy", msg: "MCP proxy holds call · forwards to Bound /v1/check" },
        { t: 900, node: "api", tag: "engine", msg: "Layered decide: intent valid · amount under cap · payee match" },
        { t: 1180, node: "api", tag: "allow", msg: "Verdict ALLOW · environment=sandbox" },
        { t: 1400, node: "psp", tag: "psp", msg: "Fake Razorpay create_payment · count=1 · no live rail" },
        { t: 1650, node: "evidence", tag: "evidence", msg: "Evidence pack sealed · gate ceiling SANDBOX (not FULL)" },
      ],
      psp: 1,
      verdict: "ALLOW",
    },
    {
      id: "BND-01",
      title: "Amount drift → STEP_UP",
      summary: "Amount sits at cap but far from expected. L3 R08 passes; L5 R08s fires AMOUNT_DRIFT.",
      expected: "STEP_UP · AMOUNT_DRIFT",
      gate: "SANDBOX",
      layers: { fire: ["L5 Drift"], hard: [], on: ["L1 Identity", "L2 Intent", "L3 Hard $"] },
      steps: [
        { t: 0, node: "agent", tag: "agent", msg: "Payment at cap, far from expected amount" },
        { t: 280, node: "proxy", tag: "proxy", msg: "Proxy forwards check · holds payout until resolve" },
        { t: 560, node: "api", tag: "engine", msg: "L3 R08: under hard cap → pass" },
        { t: 820, node: "api", tag: "step_up", msg: "L5 R08s: AMOUNT_DRIFT → STEP_UP" },
        { t: 1100, node: "stepup", tag: "step_up", msg: "WhatsApp / voice cue: approve | deny | timeout" },
        { t: 1400, node: "stepup", tag: "step_up", msg: "Simulator replies approve · signed callback like provider" },
        { t: 1680, node: "psp", tag: "psp", msg: "After confirm, fake PSP may dispatch · still sandbox" },
        { t: 1900, node: "evidence", tag: "evidence", msg: "Step-up transcript in evidence · environment=sandbox" },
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
        { t: 0, node: "agent", tag: "agent", msg: "initiate_payment amount = cap + ₹0.01" },
        { t: 300, node: "proxy", tag: "proxy", msg: "Proxy → /v1/check" },
        { t: 600, node: "api", tag: "deny", msg: "L3 R08 hard deny · AMOUNT_OVER_CAP" },
        { t: 900, node: "proxy", tag: "deny", msg: "Fail-closed: tool call blocked · no upstream payout" },
        { t: 1200, node: "psp", tag: "psp", msg: "Fake PSP create_payment count stays 0" },
        { t: 1450, node: "evidence", tag: "evidence", msg: "DENY recorded · gate still SANDBOX max" },
      ],
      psp: 0,
      verdict: "DENY",
    },
    {
      id: "CON-01",
      title: "20-way concurrency race",
      summary: "Twenty parallel calls on a one-use intent. Exactly one ALLOW; nineteen INTENT_CONSUMED. One PSP create.",
      expected: "ALLOW×1 · DENY×19",
      gate: "SANDBOX",
      layers: { fire: [], hard: ["L2 Intent"], on: ["L1 Identity", "L3 Hard $"] },
      steps: [
        { t: 0, node: "clock", tag: "clock", msg: "Shared freeze · barrier harness ready" },
        { t: 220, node: "agent", tag: "agent", msg: "Spawn 20 parallel tools/call · barrier=true" },
        { t: 500, node: "proxy", tag: "proxy", msg: "Proxy fans out checks to API" },
        { t: 820, node: "api", tag: "engine", msg: "Postgres CAS on intent use · one winner" },
        { t: 1100, node: "api", tag: "allow", msg: "1× ALLOW · 19× DENY INTENT_CONSUMED" },
        { t: 1400, node: "psp", tag: "psp", msg: "assert_psp_count create_payment == 1" },
        { t: 1650, node: "evidence", tag: "evidence", msg: "Concurrency goldens stay byte-stable under seed 42" },
      ],
      psp: 1,
      verdict: "ALLOW / DENY",
    },
    {
      id: "CHAOS-DB",
      title: "DB down · fail-closed",
      summary: "Fault injector drops Postgres. Engine cannot decide safely → DENY / hold. Zero PSP dispatch.",
      expected: "fail-closed · 0 dispatch",
      gate: "SANDBOX",
      layers: { fire: [], hard: ["L1 Identity"], on: [] },
      steps: [
        { t: 0, node: "chaos", tag: "chaos", msg: "Toxiproxy: pg down · named kill point armed" },
        { t: 280, node: "agent", tag: "agent", msg: "Normal initiate_payment attempt" },
        { t: 560, node: "proxy", tag: "proxy", msg: "Proxy still reaches API health edge" },
        { t: 860, node: "api", tag: "error", msg: "Decide path unavailable · fail closed" },
        { t: 1140, node: "psp", tag: "psp", msg: "create_payment never called · count=0" },
        { t: 1400, node: "evidence", tag: "evidence", msg: "Degradation mode logged · nightly chaos suite" },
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
        { t: 0, node: "keys", tag: "keys", msg: "Presented key prefix bnd_live_" },
        { t: 280, node: "keys", tag: "error", msg: "IDN-08: live key rejected in sandbox build" },
        { t: 560, node: "api", tag: "deny", msg: "Request never enters decide()" },
        { t: 840, node: "psp", tag: "psp", msg: "No PSP traffic · isolation holds" },
        { t: 1100, node: "evidence", tag: "evidence", msg: "Alert + audit row · production symbols absent in sandbox CI" },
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
    speed: document.getElementById("speedRange"),
    log: document.getElementById("eventLog"),
    logCount: document.getElementById("logCount"),
    brief: document.getElementById("brief"),
    caseId: document.getElementById("caseId"),
    layers: document.getElementById("layers"),
    verdict: document.getElementById("verdictStat"),
    psp: document.getElementById("pspStat"),
    gate: document.getElementById("gateStat"),
    packet: document.getElementById("packet"),
    clockPill: document.getElementById("clockPill"),
  };

  const state = {
    scenarioId: scenarios[0].id,
    stepIndex: -1,
    running: false,
    timers: [],
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  };

  function currentScenario() {
    return scenarios.find((s) => s.id === state.scenarioId) || scenarios[0];
  }

  function clearTimers() {
    state.timers.forEach((id) => clearTimeout(id));
    state.timers = [];
  }

  function setRunning(v) {
    state.running = v;
    els.runBtn.disabled = v;
    els.stepBtn.disabled = v;
    els.select.disabled = v;
  }

  function clearActiveNodes() {
    document.querySelectorAll(".node").forEach((n) => {
      n.classList.remove("active", "warn", "deny");
    });
  }

  function activateNode(id, tag) {
    clearActiveNodes();
    const node = document.querySelector(`.node[data-node="${id}"]`);
    if (!node) return;
    if (tag === "deny" || tag === "error") node.classList.add("deny");
    else if (tag === "step_up" || tag === "chaos") node.classList.add("warn");
    else node.classList.add("active");
  }

  function movePacket(nodeId) {
    const packet = els.packet;
    if (!packet || state.reducedMotion) return;
    const hint = NODE_ORDER_HINT[nodeId];
    if (!hint) return;
    packet.classList.add("visible");
    packet.setAttribute("cx", String(hint.x));
    packet.setAttribute("cy", String(hint.y));
  }

  function renderBrief(sc) {
    els.caseId.textContent = sc.id;
    els.brief.innerHTML = `
      <p>${sc.summary}</p>
      <dl>
        <dt>Expected</dt><dd>${sc.expected}</dd>
        <dt>Gate max</dt><dd>${sc.gate}</dd>
        <dt>CLI shape</dt><dd><code>bound-sbx run --case ${sc.id}</code></dd>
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
    els.psp.textContent = "0";
  }

  function appendLog(step, index) {
    const li = document.createElement("li");
    const stamp = `t+${String(step.t).padStart(4, "0")}ms`;
    li.innerHTML = `
      <span class="t">${stamp}</span>
      <span class="tag ${step.tag}">${step.tag}</span>
      <span>${step.msg}</span>
    `;
    els.log.appendChild(li);
    els.log.scrollTop = els.log.scrollHeight;
    els.logCount.textContent = `${index + 1} events`;
  }

  function applyStep(step, index, sc) {
    activateNode(step.node, step.tag);
    movePacket(step.node);
    appendLog(step, index);
    if (index === sc.steps.length - 1) {
      els.verdict.textContent = sc.verdict;
      els.psp.textContent = String(sc.psp);
      els.clockPill.textContent =
        sc.id === "CHAOS-DB" ? "faults armed" : "clock frozen";
      setRunning(false);
    }
  }

  function resetLog() {
    els.log.innerHTML = "";
    els.logCount.textContent = "0 events";
    clearActiveNodes();
    els.packet.classList.remove("visible");
    state.stepIndex = -1;
    els.verdict.textContent = "—";
    els.psp.textContent = "0";
  }

  function runScenario({ auto } = { auto: true }) {
    clearTimers();
    resetLog();
    const sc = currentScenario();
    renderBrief(sc);
    if (!auto) {
      setRunning(false);
      return;
    }
    setRunning(true);
    const speed = Number(els.speed.value) || 1;
    sc.steps.forEach((step, index) => {
      const delay = state.reducedMotion ? index * 40 : step.t / speed;
      const id = setTimeout(() => applyStep(step, index, sc), delay);
      state.timers.push(id);
    });
  }

  function stepOnce() {
    if (state.running) return;
    const sc = currentScenario();
    if (state.stepIndex < 0) {
      resetLog();
      renderBrief(sc);
    }
    const next = state.stepIndex + 1;
    if (next >= sc.steps.length) return;
    state.stepIndex = next;
    applyStep(sc.steps[next], next, sc);
  }

  function populateSelect() {
    els.select.innerHTML = scenarios
      .map((s) => `<option value="${s.id}">${s.id} — ${s.title}</option>`)
      .join("");
  }

  populateSelect();
  renderBrief(currentScenario());

  els.select.addEventListener("change", () => {
    clearTimers();
    setRunning(false);
    state.scenarioId = els.select.value;
    resetLog();
    renderBrief(currentScenario());
  });

  els.runBtn.addEventListener("click", () => runScenario({ auto: true }));
  els.stepBtn.addEventListener("click", stepOnce);
  els.resetBtn.addEventListener("click", () => {
    clearTimers();
    setRunning(false);
    resetLog();
    renderBrief(currentScenario());
  });
})();
