const test = require('node:test'), assert = require('node:assert/strict');
const { buildActivity } = require('../electron/discord.cjs');
test('disabled presence sends nothing', () => { assert.equal(buildActivity({ enabled: false, details: 'x' }), null); });
test('Jonis View mode keeps the app name and shows the capture device', () => {
  const a = buildActivity({ enabled: true, mode: 'app', details: 'UGREEN 25773', state: 'Señal conectada', since: 1700000000000 });
  assert.equal(a.type, 0); assert.equal(a.details, 'UGREEN 25773'); assert.equal(a.state, 'Señal conectada');
  assert.equal(a.status_display_type, undefined); assert.deepEqual(a.timestamps, { start: 1700000000000 });
  assert.equal(a.assets.large_image, 'jonis_view');
});
test('game mode shows "Playing <game>" through the details field', () => {
  const a = buildActivity({ enabled: true, mode: 'game', details: 'Mario Kart World', state: 'en Nintendo Switch 2', since: 0 });
  assert.equal(a.status_display_type, 2); assert.equal(a.details, 'Mario Kart World'); assert.equal(a.timestamps, undefined);
});
test('texts respect Discord limits', () => {
  const a = buildActivity({ enabled: true, mode: 'game', details: 'X', state: 'y'.repeat(300) });
  assert.equal(a.details.length, 2); assert.equal(a.state.length, 128);
});
