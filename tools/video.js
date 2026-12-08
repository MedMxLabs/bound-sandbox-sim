// Records frames of every scene (sped up) and encodes video/bound-3d-sim.mp4
// Env: W,H (default 1280x720), FPS, SPEED, SCENES, START (frame index to resume at), ENCODE_ONLY=1
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
(async () => {
  const FPS = +(process.env.FPS || 18), SPEED = +(process.env.SPEED || 2.4), W = +(process.env.W || 1280), H = +(process.env.H || 720);
  const scenes = (process.env.SCENES || 'allow,deny,stepup-approve,stepup-timeout,atk-payee,atk-amount,atk-replay,atk-tamper').split(',');
  const dir = '/tmp/b3d-frames'; const START = +(process.env.START || 0);
  if (!process.env.ENCODE_ONLY) {
    if (!START) { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir); } else { for (const f of fs.readdirSync(dir)) if (+f.slice(1, 6) >= START) fs.unlinkSync(path.join(dir, f)); }
    let n = START; const t0 = Date.now();
    for (const sc of scenes) {
      // fresh browser per scene keeps swiftshader memory flat
      const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
      const pg = await (await b.newContext({ viewport: { width: W, height: H } })).newPage();
      await pg.goto('http://localhost:8777/index.html', { waitUntil: 'load' });
      await pg.waitForFunction(() => window.__sim && window.__sim.ready, null, { timeout: 60000 });
      const total = await pg.evaluate(sc => { __sim.manual = true; __sim.setScene(sc); __sim.seek(0, 90); __sim.play(true); return __sim.total(); }, sc);
      const frames = Math.ceil(total / SPEED * FPS);
      for (let i = 0; i < frames; i++) {
        await pg.evaluate(dt => __sim.step(dt), SPEED / FPS);
        await pg.screenshot({ path: path.join(dir, `f${String(n++).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 88, timeout: 180000 });
      }
      await b.close();
      console.log('scene', sc, frames, 'frames, next index', n, Math.round((Date.now() - t0) / 1000) + 's');
    }
  }
  const out = path.join(__dirname, '..', 'video', 'bound-3d-sim.mp4');
  execSync(`ffmpeg -y -loglevel error -framerate ${FPS} -i ${dir}/f%05d.jpg -c:v libx264 -pix_fmt yuv420p -crf 20 -preset medium -movflags +faststart "${out}"`);
  console.log('wrote', out);
})();
