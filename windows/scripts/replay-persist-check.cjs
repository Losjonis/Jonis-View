// Replay is a saved preference: it survives restarts, starts by itself on connect and after an
// audio input change, and stays chosen after a disconnect.
const { _electron: electron } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path');
(async () => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'jonis-replay-'));
  const launch = () => electron.launch({ args: ['.', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--user-data-dir=${userData}`], env: { ...process.env, JONIS_TEST_LOCALE: 'es-ES', JONIS_CAPTURE_DIR: userData } });
  const active = page => page.waitForFunction(() => !document.getElementById('replay-state').hidden, null, { timeout: 15000 });
  let app = await launch();
  try {
    let page = await app.firstWindow(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.locator('#startup').waitFor({ state: 'detached' });
    await page.locator('#settings').click();
    await page.locator('#replay-length').selectOption('30'); // chosen before connecting
    await page.locator('#connect').click();
    await active(page);
    // Indicator: icon + text in the window, only the icon in fullscreen and in the mini window.
    const box = () => page.locator('#replay-state').evaluate(e => { const r = e.getBoundingClientRect(), s = e.querySelector('span').getBoundingClientRect(); return { w: r.width, text: s.width > 5, label: e.textContent }; });
    await page.keyboard.press('Escape'); await page.locator('#close-settings').click();
    let b = await box();
    assert.ok(b.text && b.label === 'Repetición activa' && b.w > 80, 'text in the window: ' + JSON.stringify(b));
    await page.screenshot({ path: 'test-results/replay-window.png' });
    await page.locator('#fit').click(); await page.locator('#mini').click();
    await page.waitForFunction(() => document.body.classList.contains('mini'));
    await page.waitForTimeout(400);
    b = await box();
    assert.ok(!b.text && b.w <= 31, 'icon only in mini: ' + JSON.stringify(b));
    await page.screenshot({ path: 'test-results/replay-mini.png' });
    await page.locator('#mini-exit').click({ force: true });
    await page.waitForFunction(() => !document.body.classList.contains('mini'));
    await page.locator('#fullscreen').click();
    await page.waitForFunction(() => document.body.classList.contains('fullscreen'));
    b = await box();
    assert.ok(!b.text && b.w <= 31, 'icon only in fullscreen: ' + JSON.stringify(b));
    await page.screenshot({ path: 'test-results/replay-icon.png' });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.body.classList.contains('fullscreen'));
    await page.locator('#settings').click();
    await page.locator('#audio-input').selectOption({ index: 1 });
    await page.waitForFunction(() => document.getElementById('audio').srcObject?.active);
    await active(page);
    await page.locator('#connect').click(); // disconnect
    await page.waitForFunction(() => !document.getElementById('video').srcObject);
    assert.equal(await page.locator('#replay-length').inputValue(), '30', 'choice kept after disconnect');
    assert.equal(await page.locator('#replay-state').evaluate(e => e.hidden), true);
    assert.deepEqual(errors, []);
    await app.close();

    app = await launch(); page = await app.firstWindow();
    await page.locator('#startup').waitFor({ state: 'detached' });
    assert.equal(await page.locator('#replay-length').inputValue(), '30', 'choice kept after restart');
    await page.locator('#connect').click();
    await active(page);
    await page.locator('#settings').click();
    await page.locator('#replay-length').selectOption('0');
    await page.waitForFunction(() => document.getElementById('replay-state').hidden);
    await app.close();
    app = await launch(); page = await app.firstWindow();
    await page.locator('#startup').waitFor({ state: 'detached' });
    assert.equal(await page.locator('#replay-length').inputValue(), '0', 'off stays off');
    console.log('PASS: replay choice survives restart and disconnect, starts by itself on connect and after an audio change, Off is remembered too.');
  } finally { await app.close().catch(() => {}); }
})().catch(error => { console.error(error); process.exitCode = 1; });
