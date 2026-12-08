# Bound: 3D simulation

Live site: https://medmxlabs.github.io/bound-sandbox-sim/

A standalone interactive 3D simulation of how Bound (MedMx Labs) checks AI-agent payments against your signed intent.
It is separate from the MedMx website. Nothing here imports from or writes to any site folder.

## Open it locally
ES modules need a local web server, so opening the file straight from disk will not work.

    python3 -m http.server 8777      # or: sh tools/serve.sh
    # open http://localhost:8777/

Three.js is vendored in `vendor/`, so no npm install or internet connection is needed to run it.

## Scenes
- Decisions: Allow, Deny (R06 PAYEE_MISMATCH), Step-up · approve (R12 NEW_PAYEE), Step-up · timeout (becomes DENY STEPUP_TIMEOUT)
- Attacks: Payee swap (R06), Amount inflation (R08 + R14), Replay (R04 + R14, R15 step-up, so the outcome is DENY), Tampered intent (R03 INTENT_SIG_INVALID)
- Tour all: plays every scene in a loop

## Controls
Drag to orbit, scroll or pinch to zoom. Touching the view turns off the guided camera; press "Guided cam" to turn it back on.
Use ▶ / ❚❚ to play or pause, ↺ to replay, and ◀ R / R ▶ to step rule by rule. You can also scrub the timeline or click a rule in the trace.
Keyboard: Space to play or pause, ← → to step through rules.

## Files
- `index.html`, `src/` (main.js scene and timeline, models.js modelled objects, data.js rules and scenes, style.css)
- `assets/` (MedMx logo, Inter and JetBrains Mono fonts)
- `tools/shots.js` (headless screenshots), `tools/video.js` (frame capture encoded to mp4 with ffmpeg). Both need `npm i playwright-core` and Chrome.
- `screenshots/`, `video/`

The rules come from bound/engine/rules (R00–R17). Every rule runs, so the trace is complete. The outcome is DENY if any rule denies, else STEP_UP if any rule steps up, else ALLOW.
