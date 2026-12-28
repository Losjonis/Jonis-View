/* Playback path and latency meter.
   Normal mode: <video> and <audio> elements, composited by Chromium as usual.
   Low latency: every decoded frame is drawn to a desynchronized canvas (bypasses the compositor's
   vsync queue) and audio runs through an interactive AudioContext with an optional sync delay.
   The <video>/<audio> elements keep their streams so snapshots and clips work unchanged. */
window.Playback = (() => {
  const $ = id => document.getElementById(id);
  const video = $('video'), canvas = $('screen'), audio = $('audio');
  let low = false, frameHandle = null, ctx2d = null, samples = [];
  let audioCtx = null, delay = null, gain = null, graph = 0;
  let volume = 0.75, muted = false, sink = '', delayMs = 0;

  function sample(ms) {
    if (!Number.isFinite(ms) || ms < 0 || ms > 1000) return;
    samples.push(ms); if (samples.length > 60) samples.shift();
  }
  function onFrame(now, meta) {
    frameHandle = null;
    if (!video.srcObject) return;
    if (low) {
      if (canvas.width !== meta.width || canvas.height !== meta.height) { canvas.width = meta.width; canvas.height = meta.height; }
      ctx2d.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.hidden = false;
      if (meta.captureTime !== undefined) sample(performance.now() - meta.captureTime);
    } else if (meta.captureTime !== undefined) sample(meta.expectedDisplayTime - meta.captureTime);
    watch();
  }
  function watch() { if (frameHandle === null && video.srcObject && 'requestVideoFrameCallback' in video) frameHandle = video.requestVideoFrameCallback(onFrame); }
  function unwatch() { if (frameHandle !== null) video.cancelVideoFrameCallback(frameHandle); frameHandle = null; samples = []; canvas.hidden = true; }

  function applyAudio() {
    audio.volume = volume;
    audio.muted = low ? true : muted; // in low-latency mode the AudioContext is the only audible path
    if (gain) gain.gain.value = muted ? 0 : volume;
    if (delay) delay.delayTime.value = delayMs / 1000;
  }
  function teardown() { graph++; audioCtx?.close().catch(() => {}); audioCtx = delay = gain = null; applyAudio(); }
  async function build() {
    teardown();
    const stream = audio.srcObject, token = graph;
    if (!low || !stream?.getAudioTracks().length) return;
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    // Changing or losing the output device can suspend the context: keep the sound alive.
    ctx.onstatechange = () => { if (audioCtx === ctx && ctx.state !== 'running' && ctx.state !== 'closed') setTimeout(() => { if (audioCtx === ctx) ctx.resume().catch(() => {}); }, 250); };
    audioCtx = ctx; delay = ctx.createDelay(0.5); gain = ctx.createGain();
    ctx.createMediaStreamSource(stream).connect(delay).connect(gain).connect(ctx.destination);
    applyAudio();
    try {
      if (sink && ctx.setSinkId) await ctx.setSinkId(sink);
      await ctx.resume();
    } catch (error) { if (token === graph) { teardown(); throw error; } }
  }

  return {
    videoStarted() { samples = []; watch(); },
    videoStopped() { unwatch(); },
    attachAudio: build,
    detachAudio: teardown,
    async setLowLatency(value) {
      low = Boolean(value); samples = [];
      if (low && !ctx2d) ctx2d = canvas.getContext('2d', { alpha: false, desynchronized: true });
      if (!low) canvas.hidden = true;
      watch();
      await build();
    },
    setVolume(value) { volume = value; applyAudio(); },
    setMuted(value) { muted = Boolean(value); applyAudio(); },
    get muted() { return muted; },
    setDelay(ms) { delayMs = ms; applyAudio(); },
    async setSink(id) {
      sink = id || '';
      if (audio.setSinkId) await audio.setSinkId(sink);
      if (audioCtx?.setSinkId) await audioCtx.setSinkId(sink);
    },
    latency() {
      const video = samples.length >= 5 ? Math.round(samples.reduce((a, b) => a + b, 0) / samples.length) : null;
      const sound = audioCtx ? Math.round((audioCtx.baseLatency + (audioCtx.outputLatency || 0)) * 1000) : null;
      return { video, audio: sound };
    },
    state() { return { low, muted, volume, gain: gain?.gain.value ?? null, delay: delay?.delayTime.value ?? null, context: audioCtx?.state ?? null, canvas: !canvas.hidden, elementMuted: audio.muted }; }
  };
})();
