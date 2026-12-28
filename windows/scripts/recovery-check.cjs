// Capture failures: unplugged card, frozen picture, card without signal, another camera present, cancel.
const { _electron: electron } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path');
(async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'jonis-recovery-'));
  const app = await electron.launch({ args: ['.', '--use-fake-device-for-media-stream=device-count=2', '--use-fake-ui-for-media-stream', `--user-data-dir=${dir}`], env: { ...process.env, JONIS_TEST_LOCALE: 'es-ES', JONIS_CAPTURE_DIR: dir } });
  try {
    const page = await app.firstWindow(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.locator('#startup').waitFor({ state: 'detached' });
    const status = text => page.waitForFunction(text => document.getElementById('status').textContent === text, text, { timeout: 15000 });
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('jonis-settings')).camera);
    const id = await page.locator('#camera option').nth(1).getAttribute('value');
    await page.locator('#camera').selectOption(id);
    await page.locator('#connect').click(); await status('Señal conectada');
    const mark = () => page.evaluate(() => { window.before = document.getElementById('video').srcObject; });
    const reopened = () => page.waitForFunction(() => { const s = document.getElementById('video').srcObject; return s?.active && s !== window.before; }, null, { timeout: 15000 });

    // Minimized for longer than the watchdog limit: the stream must not be reopened.
    await mark();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize());
    await new Promise(r => setTimeout(r, 6500));
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].restore());
    assert.equal(await page.evaluate(() => document.getElementById('video').srcObject === window.before), true, 'minimizing is not a stall');

    // Frozen picture: the track stays live but no frame arrives.
    await page.evaluate(() => Object.defineProperty(document.getElementById('video').srcObject.getVideoTracks()[0], 'stats', { value: { deliveredFrames: 7 } }));
    await reopened(); await status('Señal conectada');
    assert.equal(await page.locator('#notice').isHidden(), true);

    // Unplugged: another camera remains, but the app waits for the chosen one and keeps it saved.
    await mark();
    await page.evaluate(id => {
      const media = navigator.mediaDevices; window.realEnumerate = media.enumerateDevices.bind(media);
      media.enumerateDevices = async () => (await window.realEnumerate()).filter(d => d.deviceId !== id);
      const track = document.getElementById('video').srcObject.getVideoTracks()[0]; track.stop(); track.dispatchEvent(new Event('ended'));
    }, id);
    await status('Reconectando…');
    await page.evaluate(() => navigator.mediaDevices.dispatchEvent(new Event('devicechange')));
    await page.locator('#volume').evaluate(v => { v.value = 40; v.dispatchEvent(new Event('input')); });
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => document.getElementById('video').srcObject), null, 'does not jump to another camera');
    assert.equal(await saved(), id, 'chosen card kept while unplugged');
    await page.evaluate(() => { navigator.mediaDevices.enumerateDevices = window.realEnumerate; navigator.mediaDevices.dispatchEvent(new Event('devicechange')); });
    await reopened(); await status('Señal conectada');
    assert.equal(await page.locator('#camera').inputValue(), id);

    // Cancel stops the retries.
    await page.evaluate(() => { navigator.mediaDevices.enumerateDevices = async () => []; const track = document.getElementById('video').srcObject.getVideoTracks()[0]; track.stop(); track.dispatchEvent(new Event('ended')); });
    await status('Reconectando…');
    assert.equal(await page.locator('#connect').textContent(), 'Cancelar');
    await page.locator('#connect').click(); await status('Desconectado');
    await page.evaluate(() => { navigator.mediaDevices.enumerateDevices = window.realEnumerate; navigator.mediaDevices.dispatchEvent(new Event('devicechange')); });
    await page.waitForTimeout(1200);
    assert.equal(await page.evaluate(() => document.getElementById('video').srcObject), null, 'cancelled');

    // A card that opens but sends nothing must not block the button.
    await page.evaluate(() => { const v = document.getElementById('video'); v.play = () => new Promise(() => {}); });
    await page.locator('#connect').click();
    await page.waitForFunction(() => /no envía imagen/.test(document.getElementById('notice').textContent), null, { timeout: 9000 });
    assert.equal(await page.locator('#connect').isEnabled(), true);
    await page.evaluate(() => { delete document.getElementById('video').play; });
    await page.locator('#connect').click(); await status('Señal conectada');
    assert.deepEqual(errors, []);
    console.log('PASS: minimized window, frozen picture, unplug and replug, chosen card kept, cancel, card without signal; no renderer errors.');
  } finally { await app.close().catch(() => {}); await fs.rm(dir, { recursive: true, force: true }).catch(() => {}); }
})().catch(error => { console.error(error); process.exitCode = 1; });
