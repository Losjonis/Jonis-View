// Picture options: fit/fill/4:3, crisp scaling, always on top, mini window, persistence.
const { _electron: electron } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path');
(async () => {
  await fs.mkdir('test-results', { recursive: true });
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'jonis-view-'));
  const launch = () => electron.launch({ args: ['.', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--user-data-dir=${userData}`], env: { ...process.env, JONIS_TEST_LOCALE: 'es-ES', JONIS_CAPTURE_DIR: userData } });
  let app = await launch();
  const win = fn => app.evaluate(({ BrowserWindow }, f) => { const w = BrowserWindow.getAllWindows()[0]; return eval(f)(w); }, String(fn));
  try {
    let page = await app.firstWindow(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.locator('#startup').waitFor({ state: 'detached' });
    await page.locator('#connect').click();
    await page.waitForFunction(() => document.getElementById('video').videoWidth > 0 && !document.getElementById('connect').disabled);
    const box = () => page.locator('#video').evaluate(v => { const r = v.getBoundingClientRect(); return { ratio: r.width / r.height, fit: getComputedStyle(v).objectFit, rendering: getComputedStyle(v).imageRendering }; });

    // Menu opens above the footer, keyboard closes it.
    await page.locator('#fit').click();
    assert.equal(await page.locator('#view-menu').isVisible(), true);
    await page.screenshot({ path: 'test-results/view-menu.png' });
    await page.keyboard.press('Escape');
    await page.locator('#view-menu').waitFor({ state: 'hidden', timeout: 2000 });
    assert.equal(await page.evaluate(() => document.body.classList.contains('fullscreen')), false);

    await page.locator('#fit').click(); await page.locator('[data-fit="4:3"]').click();
    let b = await box(); assert.ok(Math.abs(b.ratio - 4 / 3) < 0.01, `4:3 box (${b.ratio})`); assert.equal(b.fit, 'fill');
    assert.equal(await page.locator('#fit').textContent(), '4:3');
    await page.locator('#fit').click(); await page.locator('[data-fit=cover]').click();
    assert.equal((await box()).fit, 'cover');
    await page.locator('#fit').click(); await page.locator('#crisp').click();
    assert.equal((await box()).rendering, 'pixelated');
    await page.locator('#pin').click();
    assert.equal(await win(w => w.isAlwaysOnTop()), true);
    await page.keyboard.press('Escape');

    // Mini window: small, 16:9, on top, no toolbar; restores exactly.
    const before = await win(w => w.getBounds());
    await page.locator('#pin').evaluate(() => {}); // keep pin on
    await page.locator('#fit').click(); await page.locator('#mini').click();
    await page.waitForFunction(() => document.body.classList.contains('mini'));
    await page.waitForTimeout(300);
    const content = await win(w => w.getContentSize());
    assert.ok(content[0] <= 500 && content[1] <= 290, `mini size ${content}`);
    assert.equal(await page.locator('header').isHidden(), true);
    assert.equal(await win(w => w.isAlwaysOnTop()), true);
    await page.locator('#stage').hover();
    await page.screenshot({ path: 'test-results/view-mini.png' });
    await page.locator('#mini-exit').click();
    await page.waitForFunction(() => !document.body.classList.contains('mini'));
    assert.deepEqual(await win(w => w.getBounds()), before, 'bounds restored');
    assert.equal(await win(w => w.isAlwaysOnTop()), true, 'pin kept after mini');
    assert.deepEqual(errors, []);
    await app.close();

    app = await launch(); page = await app.firstWindow();
    await page.locator('#startup').waitFor({ state: 'detached' });
    assert.equal(await page.locator('#fit').textContent(), 'Rellenar');
    assert.equal(await page.locator('#video').evaluate(v => getComputedStyle(v).imageRendering), 'pixelated');
    await page.waitForTimeout(300);
    assert.equal(await win(w => w.isAlwaysOnTop()), true, 'pin remembered');
    assert.equal(await page.evaluate(() => document.body.classList.contains('mini')), false, 'mini not remembered');
    console.log('PASS: menu + keyboard, 4:3 box, fill, crisp scaling, always on top, mini window size/toolbar/restore, persistence.');
  } finally { await app.close().catch(() => {}); }
})().catch(error => { console.error(error); process.exitCode = 1; });
