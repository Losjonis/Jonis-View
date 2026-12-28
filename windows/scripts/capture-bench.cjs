// Measures real capture smoothness with a physical device: node scripts/capture-bench.cjs "UGREEN" [case ...]
// Case syntax: profile[+low][+replay], e.g. 1080p60+low+replay+full+d1 (fullscreen on display 1). Muted, separate profile, saves no picture.
const { _electron: electron } = require('@playwright/test');
const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path');
const [device = 'UGREEN', ...list] = process.argv.slice(2);
const cases = list.length ? list : ['auto', '1080p60', '1080p60+low', '1080p60+low+replay'];
const SECONDS = Number(process.env.BENCH_SECONDS || 6);
(async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'jonis-bench-'));
  const app = await electron.launch({ args: ['.', `--user-data-dir=${dir}`], env: { ...process.env, JONIS_TEST_LOCALE: 'es-ES', JONIS_CAPTURE_DIR: dir } });
  try {
    const page = await app.firstWindow(); page.on('pageerror', e => console.log('PAGE ERROR', e.message));
    await page.locator('#startup').waitFor({ state: 'detached' });
    for (const name of cases) {
      const [profile, ...flags] = name.split('+');
      await page.evaluate(({ profile, flags, device }) => {
        const pick = id => { const s = document.getElementById(id), o = [...s.options].find(o => o.text.includes(device)); if (o) { s.value = o.value; s.dispatchEvent(new Event('change')); } return o?.text; };
        if (!pick('camera')) throw Error('device not found: ' + device); pick('audio-input');
        document.getElementById('volume').value = 0; document.getElementById('volume').dispatchEvent(new Event('input'));
        document.getElementById('profile').value = profile;
        const low = document.getElementById('low-latency'); if (low.checked !== flags.includes('low')) { low.checked = !low.checked; low.dispatchEvent(new Event('change')); }
        const r = document.getElementById('replay-length'); r.value = flags.includes('replay') ? '30' : '0'; r.dispatchEvent(new Event('change'));
      }, { profile, flags, device });
      const display = flags.find(f => /^d\d$/.test(f));
      await app.evaluate(({ BrowserWindow, screen }, { index, full }) => { const w = BrowserWindow.getAllWindows()[0], b = screen.getAllDisplays()[index]?.workArea; if (b) w.setBounds({ x: b.x + 20, y: b.y + 20, width: Math.min(1000, b.width - 40), height: Math.min(700, b.height - 40) }); w.setFullScreen(full); }, { index: display ? Number(display[1]) : 0, full: flags.includes('full') });
      await page.waitForTimeout(700);
      const t0 = Date.now();
      await page.locator('#connect').evaluate(b => b.click());
      await page.waitForFunction(() => !document.getElementById('connect').disabled && (document.getElementById('video').videoWidth > 0 || !document.getElementById('notice').hidden), null, { timeout: 20000 });
      const opened = Date.now() - t0;
      const problem = await page.locator('#notice').evaluate(n => n.hidden ? '' : n.textContent);
      await page.waitForTimeout(2000);
      await app.evaluate(({ app }) => app.getAppMetrics());
      const m = await page.evaluate(seconds => new Promise(resolve => {
        const video = document.getElementById('video'), track = video.srcObject?.getVideoTracks()[0]; if (!track) return resolve(null);
        const s0 = track.stats?.toJSON?.() ?? {}, times = []; let first, last, long = 0;
        const po = new PerformanceObserver(l => { long += l.getEntries().reduce((a, e) => a + e.duration, 0); }); po.observe({ entryTypes: ['longtask'] });
        const start = performance.now();
        const step = (now, meta) => { first ??= meta.presentedFrames; last = meta.presentedFrames; times.push(now); if (now - start < seconds * 1000) video.requestVideoFrameCallback(step); else end(); };
        const end = () => { po.disconnect(); const s1 = track.stats?.toJSON?.() ?? {}, g = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b), span = (times.at(-1) - times[0]) / 1000, q = track.getSettings();
          resolve({ mode: `${q.width}x${q.height}@${Math.round(q.frameRate)}`, callbacks: +((times.length - 1) / span).toFixed(1), presented: +((last - first) / span).toFixed(1), delivered: +((s1.deliveredFrames - s0.deliveredFrames) / span).toFixed(1), discarded: s1.discardedFrames - s0.discardedFrames, medianGap: +g[g.length >> 1]?.toFixed(1), p99Gap: +g[Math.floor(g.length * .99)]?.toFixed(1), maxGap: +g.at(-1)?.toFixed(1), longTasks: Math.round(long), latency: Playback.latency().video, audio: Playback.latency().audio, replay: !document.getElementById('replay-state').hidden }); };
        video.requestVideoFrameCallback(step); setTimeout(() => resolve({ error: 'no frames', settings: track.getSettings(), muted: track.muted }), seconds * 1000 + 4000);
      }), SECONDS);
      const cpu = await app.evaluate(({ app }) => Object.fromEntries(app.getAppMetrics().map(p => [p.name || p.serviceName || p.type, Math.round(p.cpu.percentCPUUsage * 10) / 10])));
      console.log(name.padEnd(24), JSON.stringify({ opened, ...m, cpu, ...(problem ? { problem } : {}) }));
      if (await page.evaluate(() => Boolean(document.getElementById('video').srcObject))) await page.locator('#connect').evaluate(b => b.click());
      await page.waitForFunction(() => !document.getElementById('video').srcObject);
      await page.waitForTimeout(400);
    }
  } finally { await app.close().catch(() => {}); await fs.rm(dir, { recursive: true, force: true }).catch(() => {}); }
})().catch(error => { console.error(error); process.exitCode = 1; });
