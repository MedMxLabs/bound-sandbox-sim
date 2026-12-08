// Usage: node tools/shots.js [m]   -> screenshots into screenshots/
const { chromium } = require('playwright-core');
const path = require('path');
(async () => {
  const mobile = process.argv[2] === 'm';
  const only = (process.env.ONLY || '').split(',').filter(Boolean);
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
  const ctx = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: +(process.env.W || 1440), height: +(process.env.H || 900) } });
  const pg = await ctx.newPage(); const errs = [];
  pg.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await pg.goto('http://localhost:8777/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__sim && window.__sim.ready, null, { timeout: 60000 });
  await pg.evaluate(() => { __sim.manual = true; });
  // [name, scene, segment, fraction | station]
  const plan = mobile ? [
    ['m-01-overview', 'allow', 'intro', 0.05], ['m-02-interior', 'allow', 'rules', 5], ['m-03-attack-stopped', 'atk-payee', 'rules', 7], ['m-04-interior-r00-r17', 'deny', 'assemble', 0.85], ['m-05-stepup', 'stepup-approve', 'ask', 0.5], ['m-06-attack', 'atk-payee', 'attack', 0.7],
  ] : [
    ['01-overview', 'allow', 'intro', 0.02], ['02-intent-agent', 'allow', 'intro', 0.95],
    ['03-attack-payee-hit', 'atk-payee', 'attack', 0.7], ['04-attack-payee-stopped', 'atk-payee', 'rules', 6.75],
    ['05-attack-amount', 'atk-amount', 'rules', 8.8], ['06-attack-replay', 'atk-replay', 'assemble', 0.9], ['07-attack-tamper', 'atk-tamper', 'attack', 0.45], ['07b-attack-tamper-stopped', 'atk-tamper', 'block', 0.3],
    ['08-interior-rules', 'allow', 'rules', 5], ['09-interior-r00-r17', 'deny', 'assemble', 0.85], ['10-allow-settle', 'allow', 'settle', 0.95], ['11-allow-evidence', 'allow', 'evidence', 0.75],
    ['12-deny-r06', 'deny', 'block', 0.5], ['13-deny-evidence', 'deny', 'evidence', 0.8],
    ['14-stepup-hold', 'stepup-approve', 'ask', 0.5], ['15-stepup-approved', 'stepup-approve', 'approved', 0.6], ['16-stepup-timeout', 'stepup-timeout', 'timeout', 0.8], ['17-allow-interior-all', 'allow', 'assemble', 0.9],
  ];
  for (const [name, sc, seg, f] of plan) {
    if (only.length && !only.some(o => name.startsWith(o))) continue;
    const t0 = Date.now();
    await pg.evaluate(([sc, seg, f]) => { __sim.setScene(sc); const s = __sim.segs().find(x => x.name === seg); const t = seg === 'rules' ? __sim.stationTime(0) - 0.5 * (__sim.stationTime(1) - __sim.stationTime(0)) + f * (__sim.stationTime(1) - __sim.stationTime(0)) : s.t0 + (s.t1 - s.t0) * f; __sim.seek(t, 150); }, [sc, seg, f]);
    const out = path.join(process.env.OUT || path.join(__dirname, '..', 'screenshots'), name + '.png');
    await pg.screenshot({ path: out });
    console.log('shot', name, Date.now() - t0, 'ms');
  }
  console.log('ERRORS', JSON.stringify(errs.slice(0, 20), null, 1));
  await b.close();
})();
