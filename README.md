# Bound Sandbox 3D Simulation

Interactive Three.js diorama of Bound's testing sandbox:

agent → MCP proxy → Bound engine → step-up / fake PSP → evidence

Drag to orbit, scroll to zoom, run scenarios and watch a glowing packet travel the stack.

Live: https://medmxlabs.github.io/bound-sandbox-sim/

## Local

Serve the folder (ES modules + import map need HTTP):

```bash
npx --yes serve .
```

## Stack

- Three.js r170 (CDN import map)
- OrbitControls + CSS2D labels
- Static only - GitHub Pages friendly

## Scenarios

JRN-01, BND-01, BND-02, CON-01, CHAOS-DB, IDN-08
