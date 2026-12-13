// Low-latency mode check with the synthetic camera/microphone: canvas path, AudioContext path,
// mute/volume/delay, persistence, layout, and measured app delay in both modes.
const { _electron: electron } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path');
(async () => {
  await fs.mkdir('test-results', { recursive: true });
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'jonis-latency-'));
  const app = await electron.launch({ args: ['.', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--user-data-dir=${userData}`], env: { ...process.env, JONIS_TEST_LOCALE: 'es-ES', JONIS_CAPTURE_DIR: userData } });
  try {
    const page = await app.firstWindow(); page.setDefaultTimeout(15000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    const state = () => page.evaluate(() => Playback.state());
    const measure = async () => { await page.waitForTimeout(2500); return page.evaluate(() => Playback.latency().video); };
    await page.waitForFunction(() => document.getElementById('camera').value);

    // Normal mode baseline.
    await page.locator('#connect').click();
    await page.waitForFunction(() => document.getElementById('video').videoWidth > 0 && !document.getElementById('connect').disabled);
    const normal = await measure();
    assert.ok(normal !== null, 'normal mode reports a delay');
    assert.equal((await state()).canvas, false);

    // Enable low latency while connected, with audio.
    await page.locator('#settings').click();
    await page.locator('#audio-input').selectOption({ index: 1 });
    await page.waitForFunction(() => document.getElementById('audio').srcObject?.active);
    assert.equal(await page.locator('#audio-delay-row').isVisible(), false);
    await page.locator('#low-latency').check();
    await page.waitForFunction(() => Playback.state().canvas && Playback.state().context === 'running');
    assert.equal(await page.locator('#audio-delay-row').isVisible(), true);
    const low = await measure();
    assert.ok(low !== null, 'low latency reports a delay');
    const drawn = await page.locator('#screen').evaluate(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let lit = 0; for (let i = 0; i < d.length; i += 4000) lit += d[i] + d[i + 1] + d[i + 2] > 30; return { w: c.width, h: c.height, lit }; });
    assert.ok(drawn.w > 0 && drawn.lit > 0, 'canvas shows the picture');
    assert.match(await page.locator('#actual').textContent(), /FPS · \d+ ms$/);
    let s = await state();
    assert.equal(s.elementMuted, true, '<audio> silent: AudioContext plays');
    assert.equal(s.gain, 0.75);

    // Volume, mute, delay go through the AudioContext.
    await page.locator('#volume').fill('40');
    assert.ok(Math.abs((await state()).gain - 0.4) < 1e-6);
    await page.locator('#mute').click();
    s = await state(); assert.equal(s.gain, 0); assert.equal(s.muted, true);
    await page.locator('#mute').click();
    await page.locator('#audio-delay').fill('120');
    assert.ok(Math.abs((await state()).delay - 0.12) < 1e-6);
    assert.equal(await page.locator('#audio-delay-label').textContent(), '120 ms');

    // Layout with the extra controls at the smallest window size.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(680, 440));
    await page.waitForFunction(() => innerWidth <= 680 && innerHeight <= 440); await page.waitForTimeout(300);
    const clipped = await page.evaluate(() => ['profile', 'low-latency', 'audio-input', 'audio-output', 'audio-delay', 'replay-length', 'gpu-export', 'capture-folder', 'open-captures'].filter(id => { const r = document.getElementById(id).getBoundingClientRect(), p = document.getElementById('settings-panel').getBoundingClientRect(); return r.top < p.top || r.bottom > p.bottom || r.left < p.left || r.right > p.right; }));
    assert.deepEqual(clipped, [], 'settings fit at 680×440');
    await page.screenshot({ path: 'test-results/low-latency-680.png' });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1180, 760));

    // Fullscreen still shows the canvas; a snapshot still works.
    await page.locator('#fullscreen').click();
    await page.waitForFunction(() => document.body.classList.contains('fullscreen'));
    await page.screenshot({ path: 'test-results/low-latency-fullscreen.png' });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.body.classList.contains('fullscreen'));
    await page.locator('footer [data-clip=image]').click();
    await page.waitForFunction(() => document.getElementById('capture-message').textContent.includes('.png'));

    // Turning it off restores the normal path.
    await page.locator('#low-latency').uncheck();
    s = await state();
    assert.equal(s.canvas, false); assert.equal(s.context, null); assert.equal(s.elementMuted, false);

    // Persisted across reload, and Automatic asks for 60 fps.
    await page.locator('#low-latency').check();
    await page.reload();
    await page.waitForFunction(() => document.getElementById('camera').value);
    assert.equal(await page.locator('#low-latency').isChecked(), true);
    assert.equal(await page.locator('#audio-delay').inputValue(), '120');
    await page.locator('#connect').click();
    await page.waitForFunction(() => Playback.state().canvas);
    assert.deepEqual(await page.evaluate(() => document.getElementById('video').srcObject.getVideoTracks()[0].getConstraints().frameRate), 60); // the fake camera caps at 20 fps, so check the request
    assert.deepEqual(errors, []);
    console.log(`PASS: low latency canvas + AudioContext, volume/mute/delay, layout, fullscreen, snapshot, off/on, persistence. App delay: normal ${normal} ms → low latency ${low} ms (synthetic camera).`);
  } finally { await app.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
