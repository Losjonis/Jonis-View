// Discord Rich Presence over Discord's local IPC pipe (no network, no extra dependency).
// Frames: int32LE opcode, int32LE length, UTF-8 JSON. 0 handshake, 1 frame, 2 close, 3 ping, 4 pong.
const net = require('node:net');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

// Discord application of Jonis View (Developer Portal → Applications → Application ID).
// Its name is what Discord shows as "Playing <name>" in Jonis View mode; upload the
// "jonis_view" image under Rich Presence → Art Assets.
const CLIENT_ID = '1577372203941626088';
const LARGE_IMAGE = 'jonis_view';
const UPDATE_GAP = 4000; // Discord accepts ~5 activity updates per 20 s

function clean(text, max = 128) {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  return value.length === 1 ? value + '​' : value; // Discord needs at least 2 characters
}

// Builds the activity from what the window reports. `game` mode shows "Playing <details>".
function buildActivity(input) {
  if (!input?.enabled) return null;
  const details = clean(input.details), state = clean(input.state);
  const activity = { type: 0, assets: { large_image: LARGE_IMAGE, large_text: 'Jonis View' }, instance: false };
  if (details) activity.details = details;
  if (state) activity.state = state;
  if (input.mode === 'game' && details) activity.status_display_type = 2;
  if (Number.isFinite(input.since) && input.since > 0) activity.timestamps = { start: Math.floor(input.since) };
  return activity;
}

function pipePath(id, base) {
  if (base) return `${base}-${id}`;
  if (process.platform === 'win32') return `\\\\?\\pipe\\discord-ipc-${id}`;
  return path.join(process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || '/tmp', `discord-ipc-${id}`);
}

function encode(op, data) {
  const body = Buffer.from(JSON.stringify(data));
  const head = Buffer.alloc(8); head.writeInt32LE(op, 0); head.writeInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}

function createPresence({ clientId = CLIENT_ID, pipeBase, onStatus = () => {} } = {}) {
  let socket = null, ready = false, wanted = null, sent = 'null', enabled = false;
  let retry = null, timer = null, lastSend = 0, status = 'off';
  const report = value => { if (value !== status) { status = value; onStatus(value); } };

  function tryPipe(id) {
    return new Promise(resolve => {
      const s = net.connect(pipePath(id, pipeBase));
      s.once('connect', () => { s.removeAllListeners('error'); resolve(s); });
      s.once('error', () => resolve(null));
    });
  }
  let connecting = false;
  async function connect() {
    retry = null;
    if (!enabled || socket || connecting) return;
    if (!clientId) { report('unconfigured'); return; }
    report('connecting'); connecting = true;
    try {
      for (let id = 0; id < 10 && enabled && !socket; id++) {
        const s = await tryPipe(id);
        if (!s) continue;
        if (!enabled) { s.destroy(); return; }
        attach(s);
      }
    } finally { connecting = false; }
    if (!socket && enabled) { report('missing'); schedule(); }
  }
  function schedule() { if (enabled && !retry) retry = setTimeout(connect, 15000); }
  function attach(s) {
    socket = s; ready = false; sent = 'null';
    let buffer = Buffer.alloc(0);
    s.on('data', chunk => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 8) {
        const op = buffer.readInt32LE(0), length = buffer.readInt32LE(4);
        if (buffer.length < 8 + length) break;
        let data = {}; try { data = JSON.parse(buffer.subarray(8, 8 + length).toString()); } catch {}
        buffer = buffer.subarray(8 + length);
        if (op === 3) s.write(encode(4, data));
        else if (op === 2) s.destroy();
        else if (op === 1 && data.evt === 'READY') { ready = true; report('connected'); push(true); }
        else if (op === 1 && data.evt === 'ERROR') report('error');
      }
    });
    s.on('error', () => {});
    s.on('close', () => { if (socket === s) { socket = null; ready = false; report(enabled ? 'missing' : 'off'); schedule(); } });
    s.write(encode(0, { v: 1, client_id: clientId }));
  }
  function push(now = false) {
    clearTimeout(timer); timer = null;
    if (!socket || !ready) return;
    const json = JSON.stringify(wanted);
    if (json === sent) return;
    const wait = now ? 0 : Math.max(0, lastSend + UPDATE_GAP - Date.now());
    if (wait) { timer = setTimeout(() => push(true), wait); return; }
    lastSend = Date.now(); sent = json;
    socket.write(encode(1, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, ...(wanted ? { activity: wanted } : {}) }, nonce: randomUUID() }));
  }

  return {
    update(input) {
      const activity = buildActivity(input);
      if (!activity) {
        wanted = null; enabled = false;
        clearTimeout(retry); retry = null; clearTimeout(timer); timer = null;
        if (socket) { if (ready) socket.write(encode(1, { cmd: 'SET_ACTIVITY', args: { pid: process.pid }, nonce: randomUUID() })); socket.end(); socket = null; }
        report('off'); return;
      }
      wanted = activity;
      if (!enabled) { enabled = true; connect(); } else push();
    },
    // Reconnects to Discord and sends the current activity again (e.g. after Discord restarts or hides it).
    refresh() {
      if (!enabled) return;
      clearTimeout(retry); retry = null; clearTimeout(timer); timer = null;
      if (socket) { const old = socket; socket = null; ready = false; old.destroy(); }
      lastSend = 0;
      connect();
    },
    get status() { return status; },
    destroy() { this.update(null); }
  };
}

module.exports = { createPresence, buildActivity, CLIENT_ID };
