# Bound Sandbox Simulation

Interactive static demo of how Bound's testing sandbox works:

agent simulator → packaged MCP proxy → Bound API / layered engine → step-up simulator → fake Razorpay PSP, plus controllable clock, fault injection, and key gate honesty rules.

Live on GitHub Pages after deploy. No backend. No secrets. Not a real harness run.

## Local

Open `index.html` in a browser, or:

```bash
npx --yes serve .
```

## Scenarios

- **JRN-01** happy path ALLOW
- **BND-01** amount drift → STEP_UP
- **BND-02** over cap → DENY (0 PSP)
- **CON-01** 20-way concurrency race
- **CHAOS-DB** Postgres down fail-closed
- **IDN-08** `bnd_live_` rejected

## Relation to the real harness

The executable module lives in `bound-sandbox/` (`bound-sbx` CLI, catalogue, compose stack). This page is a teaching / demo model of that architecture.
