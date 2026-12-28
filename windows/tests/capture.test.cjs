const { test } = require('node:test');
const assert = require('node:assert/strict');
const { constraints, preferredCamera, errorMessage } = require('../src/capture.js');
test('requests only the selected USB device, never a default microphone', () => {
  const request = constraints('usb-id', 'auto');
  assert.deepEqual(request.video.deviceId, { exact: 'usb-id' }); assert.equal(request.audio, false);
});
test('quality is preferred so unsupported formats can fall back', () => {
  assert.deepEqual(constraints('usb-id', '1080p60').video.frameRate, { ideal: 60 });
  assert.deepEqual(constraints('usb-id', 'invalid').video, { deviceId: { exact: 'usb-id' }, resizeMode: { ideal: 'none' } });
});
test('hardware and privacy failures have actionable Spanish messages', () => {
  assert.match(errorMessage({ name: 'NotReadableError' }), /Cierra OBS/);
  assert.match(errorMessage({ name: 'NotAllowedError' }), /Privacidad/);
  assert.match(errorMessage({ name: 'UnknownError' }), /vuelve a intentarlo/);
});
test('Automatic asks for 1080p60 instead of the browser default of 480p30', () => {
  const { width, height, frameRate } = constraints('usb-id', 'auto').video;
  assert.deepEqual([width, height, frameRate], [{ ideal: 1920 }, { ideal: 1080 }, { ideal: 60 }]);
  assert.deepEqual(constraints('usb-id', '1080p30').video.frameRate, { ideal: 30 });
});
test('the chosen card wins, and a capture card is offered before a webcam', () => {
  const webcam = { deviceId: 'w', label: 'HD Pro Webcam C920' }, card = { deviceId: 'c', label: 'UGREEN 25773' };
  assert.equal(preferredCamera([webcam, card], ''), 'c');
  assert.equal(preferredCamera([webcam, card], 'w'), 'w');
  assert.equal(preferredCamera([webcam], 'c'), 'w');
  assert.equal(preferredCamera([], 'c'), undefined);
});
