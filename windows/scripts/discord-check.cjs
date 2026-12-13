// Discord presence end to end against a simulated Discord IPC pipe: handshake, Jonis View mode,
// capture state, game mode ("Playing <game>"), clearing on disable, layout, persistence.
const { _electron: electron } = require('@playwright/test');
const assert = require('node:assert/strict');
const net = require('node:net'), fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path');
const base = `\\\\?\\pipe\\jonis-discord-test-${process.pid}`;
const frames = [];
let handshake, handshakes = 0;
const server = net.createServer(socket => {
  let buffer = Buffer.alloc(0);
  socket.on('data', chunk => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 8) {
      const op = buffer.readInt32LE(0), length = buffer.readInt32LE(4);
      if (buffer.length < 8 + length) break;
      const data = JSON.parse(buffer.subarray(8, 8 + length).toString()); buffer = buffer.subarray(8 + length);
      if (op === 0) { handshake = data; handshakes++; const body = Buffer.from(JSON.stringify({ cmd: 'DISPATCH', evt: 'READY', data: { v: 1 } })); const head = Buffer.alloc(8); head.writeInt32LE(1, 0); head.writeInt32LE(body.length, 4); socket.write(Buffer.concat([head, body])); }
      else if (op === 1 && data.cmd === 'SET_ACTIVITY') frames.push(data.args.activity ?? null);
    }
  });
  socket.on('error', () => {});
});
const until = async (fn, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = fn(); if (v) return v; await new Promise(r => setTimeout(r, 100)); } throw Error('timeout: ' + fn); };
(async () => {
  await new Promise(resolve => server.listen(`${base}-0`, resolve));
  await fs.mkdir('test-results', { recursive: true });
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'jonis-discord-'));
  const launch = () => electron.launch({ args: ['.', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--user-data-dir=${userData}`], env: { ...process.env, JONIS_TEST_LOCALE: 'es-ES', JONIS_DISCORD_PIPE: base, JONIS_DISCORD_CLIENT_ID: '1234567890' } });
  let app = await launch();
  try {
    let page = await app.firstWindow(); page.setDefaultTimeout(15000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.locator('#startup').waitFor({ state: 'detached' });
    await page.waitForFunction(() => document.getElementById('camera').value);
    await page.waitForTimeout(2500);
    assert.equal(handshake, undefined, 'nothing reaches Discord while presence is off');

    await page.locator('#presence').click();
    assert.equal(await page.locator('#presence-dialog').evaluate(d => d.open), true);
    await page.locator('#presence-enabled').check();
    await until(() => handshake);
    assert.equal(handshake.client_id, '1234567890');
    let a = await until(() => frames.at(-1));
    assert.equal(a.details, 'fake_device_0'); assert.equal(a.state, 'Sin señal'); assert.equal(a.status_display_type, undefined);
    await page.waitForFunction(() => document.getElementById('presence-status').textContent === 'Conectado a Discord');
    assert.equal(await page.locator('#presence-preview-title').textContent(), 'Jugando Jonis View');
    await page.screenshot({ path: 'test-results/discord-app.png' });

    // Shortcuts stay off while the dialog is open; Esc closes it.
    await page.keyboard.press('f');
    assert.equal(await page.evaluate(() => document.body.classList.contains('fullscreen')), false);
    await page.keyboard.press('Escape');
    await page.locator('#connect').click();
    a = await until(() => frames.at(-1)?.state === 'Señal conectada' && frames.at(-1));
    assert.ok(a.timestamps.start > 0, 'elapsed time while capturing');

    // Game mode.
    await page.locator('#presence').click();
    await page.locator('.segmented label', { hasText: 'Juego' }).click();
    await page.locator('#presence-console').selectOption('PlayStation 5');
    await page.locator('#presence-title').fill('Gran Turismo 7');
    a = await until(() => frames.at(-1)?.details === 'Gran Turismo 7' && frames.at(-1));
    assert.equal(a.state, 'en PlayStation 5'); assert.equal(a.status_display_type, 2);
    assert.equal(await page.locator('#presence-preview-title').textContent(), 'Jugando Gran Turismo 7');
    assert.equal(await page.locator('#presence-console option').count() >= 40, true, 'full console list');
    await page.screenshot({ path: 'test-results/discord-game.png' });

    // Refresh reconnects and sends the same activity again.
    const before = handshakes, sentBefore = frames.length;
    await page.locator('#presence-refresh').click();
    assert.equal(await page.locator('#presence-refresh').isDisabled(), true, 'short cooldown');
    await until(() => handshakes > before && frames.length > sentBefore && frames.at(-1)?.details === 'Gran Turismo 7');
    await page.waitForFunction(() => document.getElementById('presence-status').textContent === 'Conectado a Discord');
    await page.waitForFunction(() => !document.getElementById('presence-refresh').disabled, null, { timeout: 6000 });

    // Recent games: committed names become chips that restore game and console.
    await page.locator('#presence-title').press('Enter');
    await page.locator('#presence-console').selectOption('Nintendo Switch 2');
    await page.locator('#presence-title').fill('Mario Kart World');
    await page.locator('#presence-title').press('Enter');
    assert.deepEqual(await page.locator('.chip-pick').allTextContents(), ['Mario Kart World', 'Gran Turismo 7']);
    await page.locator('.chip-pick', { hasText: 'Gran Turismo 7' }).click();
    assert.equal(await page.locator('#presence-title').inputValue(), 'Gran Turismo 7');
    assert.equal(await page.locator('#presence-console').inputValue(), 'PlayStation 5');
    assert.deepEqual(await page.locator('.chip-pick').allTextContents(), ['Gran Turismo 7', 'Mario Kart World']);
    await until(() => frames.at(-1)?.details === 'Gran Turismo 7' && frames.at(-1)?.state === 'en PlayStation 5');

    // No signal: back to "Jugando Jonis View"; the game returns with the signal.
    await page.keyboard.press('Escape');
    await page.locator('#connect').click();
    a = await until(() => frames.at(-1)?.state === 'Sin señal' && frames.at(-1));
    assert.equal(a.details, 'fake_device_0'); assert.equal(a.status_display_type, undefined);
    await page.locator('#presence').click();
    assert.equal(await page.locator('#presence-hint').isVisible(), true);
    assert.equal(await page.locator('#presence-preview-title').textContent(), 'Jugando Jonis View');
    await page.keyboard.press('Escape');
    await page.locator('#connect').click();
    a = await until(() => frames.at(-1)?.details === 'Gran Turismo 7' && frames.at(-1));
    assert.equal(a.status_display_type, 2);
    await page.locator('#presence').click();
    assert.equal(await page.locator('#presence-hint').isHidden(), true);

    // Small window: dialog fits without scrolling.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(680, 440));
    await page.waitForFunction(() => innerHeight <= 440); await page.waitForTimeout(300);
    const fit = await page.locator('#presence-dialog').evaluate(d => [d.scrollHeight, d.clientHeight, innerHeight, ...[...d.children].map(c => c.id || c.className).slice(0, 0)]);
    assert.ok(fit[0] <= fit[1] + 1, 'dialog fits at 680×440: ' + fit);
    await page.screenshot({ path: 'test-results/discord-small.png' });

    // Turning it off clears the activity.
    const count = frames.length;
    await page.locator('#presence-enabled').uncheck();
    await until(() => frames.length > count && frames.at(-1) === null);
    assert.deepEqual(errors, []);
    await page.locator('#presence-enabled').check();
    await until(() => frames.at(-1)?.details === 'Gran Turismo 7');
    await app.close();

    // Choices are remembered.
    app = await launch(); page = await app.firstWindow();
    await page.locator('#startup').waitFor({ state: 'detached' });
    assert.equal(await page.locator('#presence-enabled').isChecked(), true);
    assert.equal(await page.locator('#presence-title').inputValue(), 'Gran Turismo 7');
    assert.equal(await page.locator('#presence-console').inputValue(), 'PlayStation 5');
    await page.locator('#presence').click();
    await page.locator('.chip-pick', { hasText: 'Mario Kart World' }).click();
    assert.equal(await page.locator('#presence-console').inputValue(), 'Nintendo Switch 2');
    console.log('PASS: off by default, handshake, Jonis View mode with device/signal/elapsed, game mode "Jugando Gran Turismo 7" on PlayStation 5, refresh reconnect, recent games, back to Jonis View without signal, shortcuts blocked in dialog, small-window layout, clear on disable, persistence.');
  } finally { await app.close().catch(() => {}); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; server.close(); });
