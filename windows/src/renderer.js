const t = window.I18n.t;
const $ = id => document.getElementById(id);
const camera = $('camera'), input = $('audio-input'), output = $('audio-output'), video = $('video'), audio = $('audio');
let stream, audioStream, busy = false, full = false, idleTimer, generation = 0;
let saved = {};
try { saved = JSON.parse(localStorage.getItem('jonis-settings') || '{}'); } catch {}
$('profile').value = saved.profile || 'auto';
if (!$('profile').value) $('profile').value = 'auto';
$('volume').value = saved.volume ?? 75;
Playback.setVolume(Number($('volume').value) / 100);
$('low-latency').checked = Boolean(saved.lowLatency);
$('audio-delay').value = saved.audioDelay ?? 0;
$('audio-delay-label').value = `${$('audio-delay').value} ms`;
$('audio-delay-row').hidden = !$('low-latency').checked;
Playback.setDelay(Number($('audio-delay').value));
Playback.setLowLatency($('low-latency').checked);
let format = '';
// What the user picked, kept even while that device is unplugged (the lists then show another one).
const chosen = { camera: saved.camera || '', input: saved.input || '', output: saved.output || '' };
let retry = null; // automatic reconnection in progress
$('volume-label').value = `${$('volume').value}%`;
$('fullscreen-volume').value = $('volume').value;
$('fullscreen-volume-label').value = $('volume-label').value;
function save() {
  saved = { ...chosen, profile: $('profile').value, volume: $('volume').value, lowLatency: $('low-latency').checked, audioDelay: $('audio-delay').value };
  localStorage.setItem('jonis-settings', JSON.stringify(saved));
}
function notice(message = '') { $('notice').textContent = message; $('notice').hidden = !message; }
function populate(select, devices, preferred, placeholder) {
  select.replaceChildren();
  if (placeholder) select.add(new Option(placeholder, ''));
  devices.forEach((device, i) => select.add(new Option(device.label || t('Dispositivo {number}', {number:i+1}), device.deviceId)));
  if ([...select.options].some(o => o.value === preferred)) select.value = preferred;
}
async function refresh() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const cameras = devices.filter(d => d.kind === 'videoinput');
    populate(camera, cameras, Capture.preferredCamera(cameras, chosen.camera || camera.value), cameras.length ? null : t("No hay capturadoras disponibles"));
    populate(input, devices.filter(d => d.kind === 'audioinput'), chosen.input, t("Sin audio"));
    populate(output, devices.filter(d => d.kind === 'audiooutput'), chosen.output, t("Salida predeterminada"));
    $('connect').disabled = busy || (!camera.value && !retry);
  } catch (error) { notice(Capture.errorMessage(error)); }
}
function stopAudio() { Playback.detachAudio(); audio.srcObject = null; audioStream?.getTracks().forEach(t => t.stop()); audioStream = null; }
async function stop(clearNotice = true) {
  await window.Clips?.stopAll();
  generation++;
  stream?.getTracks().forEach(t => t.stop()); stream = null;
  stopAudio(); Playback.videoStopped(); video.srcObject = null; format = '';
  $('empty').hidden = false;
  $('status').textContent = t("Desconectado");
  $('status-dot').classList.remove('live');
  $('actual').textContent = '';
  $('stream-info').textContent = t("Vista de capturadora");
  $('connect').textContent = t("Conectar");
  $('connect').classList.remove('connected');
  window.desktop?.awake(false);
  if (clearNotice) notice();
}
async function routeAudio() { await Playback.setSink(output.value); }
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function openCamera(id) {
  const constraints = Capture.constraints(id, $('profile').value);
  try { return await navigator.mediaDevices.getUserMedia(constraints); }
  catch (error) {
    // The driver may need a moment to release the card after a disconnection or a format change.
    if (!['NotReadableError', 'AbortError'].includes(error.name)) throw error;
    await wait(700); return navigator.mediaDevices.getUserMedia(constraints);
  }
}
// play() only settles with the first frame: without a limit, a card that sends nothing blocks the app.
async function firstFrame() {
  let timer;
  const playing = video.play(); playing.catch(() => {});
  try { await Promise.race([playing, new Promise((_, reject) => { timer = setTimeout(() => reject(Object.assign(Error('no frames'), { name: 'NoSignalError' })), 6000); })]); }
  finally { clearTimeout(timer); }
}
/* Recovery: when the card is unplugged or stops sending frames, reopen it by itself. */
function paintRetry() {
  $('status').textContent = t("Reconectando…"); $('connect').textContent = t("Cancelar"); $('connect').disabled = false;
}
function cancelRetry() {
  if (!retry) return;
  clearTimeout(retry.timer); retry = null;
  $('status').textContent = t("Desconectado"); $('connect').textContent = t("Conectar"); $('connect').disabled = busy || !camera.value; notice();
}
async function recover(message) {
  if (retry) return;
  const current = retry = { tries: 0, timer: 0 };
  await stop(false);
  if (retry !== current) return;
  notice(message); paintRetry(); scheduleRetry(500);
}
function scheduleRetry(ms) {
  const current = retry; clearTimeout(current.timer);
  current.timer = setTimeout(async () => {
    const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    if (retry !== current) return;
    if (!busy && devices.some(d => d.kind === 'videoinput' && d.deviceId === chosen.camera)) { await refresh(); if (retry === current) await connect(true); }
    if (retry !== current) return; // connected or cancelled
    paintRetry(); scheduleRetry(Math.min(1000 * 2 ** current.tries++, 10000));
  }, ms);
}
// Watchdog: frames are counted at the track, so a minimized or covered window is not mistaken for a stall.
let lastCount = -1, lastFrameAt = 0, lastTick = 0;
function watchFrames() {
  const now = performance.now(), slept = now - lastTick > 3500; lastTick = now;
  const track = stream?.getVideoTracks()[0], count = track?.stats?.deliveredFrames;
  if (!track || busy || count === undefined || count !== lastCount || slept) { lastCount = count ?? -1; lastFrameAt = now; return; }
  if (now - lastFrameAt > 4000) recover(t("La capturadora ha dejado de enviar imagen. Reconectando…"));
}
setInterval(watchFrames, 1000);
async function startAudio(token) {
  await window.Clips?.stopAll(true);
  try { await openAudio(token); } finally { window.Clips?.resume(); }
}
async function openAudio(token) {
  stopAudio();
  if (!input.value) return;
  try {
    const next = await navigator.mediaDevices.getUserMedia({ video: false, audio: { deviceId: { exact: input.value }, echoCancellation: false, noiseSuppression: false, autoGainControl: false, latency: { ideal: 0 } } });
    if (token !== generation) { next.getTracks().forEach(t => t.stop()); return; }
    audioStream = next;
    next.getAudioTracks()[0].onended = async () => { await window.Clips?.stopAll(); stopAudio(); notice(t("La entrada de audio se ha desconectado. Selecciona otra entrada o vuelve a conectar.")); };
    audio.srcObject = next;
    // A missing output (unplugged headphones, closed mixer) must not leave the game without sound.
    try { await routeAudio(); } catch { await Playback.setSink(''); }
    await audio.play();
    await Playback.attachAudio();
  } catch (error) { if (token === generation) { stopAudio(); notice(t('Vídeo activo, pero sin audio.')+' '+Capture.errorMessage(error)); } }
}
async function connect(auto = false) {
  if (busy) return;
  if (retry && !auto) { cancelRetry(); return; }
  if (stream) { await stop(); return; }
  if (!camera.value) { notice(t("Conecta una capturadora USB y actualiza los dispositivos.")); return; }
  busy = true; $('connect').disabled = true; camera.disabled = true; $('profile').disabled = true; input.disabled = true; $('refresh').disabled = true; $('connect').textContent = t("Conectando…"); if (!auto) notice();
  const token = ++generation;
  try {
    const next = await openCamera(camera.value);
    if (token !== generation) { next.getTracks().forEach(t => t.stop()); return; }
    stream = next; video.srcObject = next; await firstFrame(); Playback.videoStarted();
    retry = null; chosen.camera = camera.value; notice();
    const track = next.getVideoTracks()[0];
    track.onended = () => recover(t("La capturadora se ha desconectado. Se conectará sola cuando vuelva."));
    track.onmute = () => { $('status').textContent = t("Esperando señal del dispositivo"); };
    track.onunmute = () => { $('status').textContent = t("Señal conectada"); };
    $('empty').hidden = true; $('status').textContent = t("Señal conectada"); $('status-dot').classList.add('live');
    describe(track);
    $('stream-info').textContent = track.label || t("Capturadora USB");
    $('overlay-name').textContent = track.label || 'Jonis View';
    $('connect').textContent = t("Desconectar"); $('connect').classList.add('connected');
    window.desktop?.awake(true);
    await refresh(); await startAudio(token); save();
  } catch (error) { await stop(false); if (!retry) notice(Capture.errorMessage(error)); }
  finally { busy = false; $('connect').disabled = !camera.value && !retry; camera.disabled = false; $('profile').disabled = false; input.disabled = false; $('refresh').disabled = false; }
}
function describe(track) {
  const settings = track.getSettings();
  format = `${settings.width || '?'} × ${settings.height || '?'} · ${Math.round(settings.frameRate || 0)} FPS`;
  showLatency();
}
function showLatency() {
  if (!stream) return;
  const { video: ms, audio: sound } = Playback.latency();
  $('actual').textContent = ms === null ? format : `${format} · ${ms} ms`;
  $('actual').title = ms === null ? '' : sound === null ? t('Retardo de la app: imagen {video} ms', { video: ms }) : t('Retardo de la app: imagen {video} ms · audio {audio} ms', { video: ms, audio: sound });
}
setInterval(showLatency, 500);
async function fullscreen(value = !full) {
  if (window.desktop) { await window.desktop.fullscreen(value); }
  else if (value) { await document.documentElement.requestFullscreen(); setFull(true); }
  else { if (document.fullscreenElement) await document.exitFullscreen(); setFull(false); }
}
function setFull(value) { full = value; document.body.classList.toggle('fullscreen', full); activity(); }
function activity() { document.body.classList.remove('idle'); clearTimeout(idleTimer); if (full) idleTimer = setTimeout(() => { if (!document.querySelector('.overlay :focus-visible, .overlay:hover, .overlay :active')) document.body.classList.add('idle'); }, 2400); }
window.desktop?.onFullscreen(setFull);
document.addEventListener('fullscreenchange', () => { if (!window.desktop) setFull(Boolean(document.fullscreenElement)); });
$('connect').onclick = () => connect();
$('refresh').onclick = refresh;
$('fullscreen').onclick = () => fullscreen();
$('exit-fullscreen').onclick = () => fullscreen(false);
$('stage').ondblclick = event => { if (!event.target.closest('button,input,.overlay')) fullscreen(); };
$('overlay').addEventListener('pointerleave', activity);
$('overlay').addEventListener('focusin', activity);
$('overlay').addEventListener('focusout', activity);
document.addEventListener('mousemove', activity);
document.addEventListener('keydown', event => {
  activity();
  if (event.key === 'Escape' && full) { fullscreen(false); return; }
  if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.target.matches('select,input,textarea') || document.querySelector('dialog[open]')) return;
  if ((event.code?.startsWith('Key') ? event.code.slice(3).toLowerCase() : event.key.toLowerCase()) === 'f') fullscreen();
  if ((event.code?.startsWith('Key') ? event.code.slice(3).toLowerCase() : event.key.toLowerCase()) === 'm') toggleMute();
});
function toggleMute() {
  Playback.setMuted(!Playback.muted);
  const muted = Playback.muted;
  for (const id of ['mute', 'fullscreen-mute']) {
    window.ButtonIcons.set($(id),muted ? 'muted' : 'volume');
    $(id).setAttribute('aria-label', muted ? t("Activar sonido") : t("Silenciar"));
    $(id).setAttribute('aria-pressed', String(muted));
    $(id).title = muted ? t("Activar sonido") : t("Silenciar");
  }
  activity();
}
$('mute').onclick = toggleMute;
$('fullscreen-mute').onclick = toggleMute;
for (const id of ['volume', 'fullscreen-volume']) $(id).oninput = event => {
  const value = event.target.value;
  Playback.setVolume(Number(value) / 100);
  if (Number(value) > 0 && Playback.muted) toggleMute();
  for (const control of ['volume', 'fullscreen-volume']) { $(control).value = value; $(`${control}-label`).value = `${value}%`; }
  save(); activity();
};
for (const select of [camera, $('profile')]) select.onchange = async () => { chosen.camera = camera.value; const active = Boolean(stream || retry); cancelRetry(); await stop(); save(); if (active) connect(); };
input.onchange = async () => { chosen.input = input.value; save(); if (stream) { const token = ++generation; notice(); await startAudio(token); } };
output.onchange = async () => { chosen.output = output.value; save(); try { await routeAudio(); } catch { notice(t("No se pudo cambiar la salida de audio. Selecciona una salida disponible.")); } };
$('low-latency').onchange = async () => {
  const on = $('low-latency').checked;
  $('audio-delay-row').hidden = !on; save();
  try { await Playback.setLowLatency(on); } catch (error) { notice(t("No se pudo aplicar la baja latencia.") + ' ' + (error.message || '')); }
};
$('audio-delay').oninput = () => { Playback.setDelay(Number($('audio-delay').value)); $('audio-delay-label').value = `${$('audio-delay').value} ms`; save(); };
$('help').onclick = () => $('help-dialog').showModal();
function settings(open) { const panel=$('settings-panel'); if(!open && panel.contains(document.activeElement)) $('settings').focus(); panel.inert=!open; panel.hidden = !open; $('settings').setAttribute('aria-expanded', String(open)); }
$('settings').onclick = () => settings($('settings-panel').hidden);
$('close-settings').onclick = () => settings(false);
$('close-help').onclick = () => $('help-dialog').close();
navigator.mediaDevices.addEventListener('devicechange', async () => { await refresh(); if (retry && !busy) { retry.tries = 0; scheduleRetry(400); } });
window.addEventListener('beforeunload', () => { stream?.getTracks().forEach(t => t.stop()); stopAudio(); });
window.JonisReady = refresh().finally(() => performance.mark('jonis-devices')); // the startup intro waits for this first device scan
