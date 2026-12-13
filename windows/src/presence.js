/* Discord Rich Presence settings. Off by default; nothing is sent to Discord until enabled.
   "Jonis View" mode: capture device and signal state. "Game" mode: Discord shows "Playing <game>". */
window.Presence = (() => {
  const t = window.I18n.t;
  const $ = id => document.getElementById(id);
  const KEY = 'jonis-presence';
  const OTHER = 'other', PC = 'pc';
  // Consoles and devices with a video output a USB capture card can record.
  const groups = [
    ['Nintendo', ['Nintendo Switch 2', 'Nintendo Switch', 'Wii U', 'Wii', 'GameCube', 'Nintendo 64', 'Super Nintendo', 'NES']],
    ['PlayStation', ['PlayStation 5 Pro', 'PlayStation 5', 'PlayStation 4 Pro', 'PlayStation 4', 'PlayStation 3', 'PlayStation 2', 'PlayStation', 'PSP', 'PlayStation TV']],
    ['Xbox', ['Xbox Series X', 'Xbox Series S', 'Xbox One X', 'Xbox One S', 'Xbox One', 'Xbox 360', 'Xbox']],
    ['Sega', ['Dreamcast', 'Sega Saturn', 'Mega Drive / Genesis', 'Master System']],
    [t('PC y portátiles'), ['Steam Deck', 'ROG Ally', 'Legion Go', 'MSI Claw', PC]],
    [t('Retro y otras'), ['Analogue Pocket', 'Analogue 3D', 'Evercade', 'Neo Geo', 'PC Engine / TurboGrafx-16', 'Atari 2600', OTHER]]
  ];
  const name = value => value === PC ? t('Ordenador') : value === OTHER ? t('Otra consola') : value;
  const select = $('presence-console');
  for (const [label, items] of groups) {
    const group = document.createElement('optgroup'); group.label = label;
    for (const item of items) group.append(new Option(name(item), item));
    select.append(group);
  }
  $('presence-title').placeholder = t('Nombre del juego');

  let settings = { enabled: false, mode: 'app', console: 'Nintendo Switch 2', game: '', recent: [] };
  try { settings = { ...settings, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
  const known = value => [...select.options].some(o => o.value === value);
  if (!known(settings.console)) settings.console = 'Nintendo Switch 2';
  if (!Array.isArray(settings.recent)) settings.recent = [];
  settings.recent = settings.recent.filter(r => typeof r?.game === 'string' && r.game.trim() && known(r.console)).slice(0, 8);
  let liveSince = 0, gameSince = Date.now(), status = 'off';

  function save() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {} }
  function snapshot() {
    const camera = $('camera'), live = $('status-dot').classList.contains('live');
    if (live && !liveSince) liveSince = Date.now();
    if (!live) liveSince = 0;
    // Game mode only while there is a signal: with the console off, Discord goes back to Jonis View.
    if (settings.mode === 'app' || !live) {
      const device = camera.value ? camera.selectedOptions[0]?.text : '';
      return { mode: 'app', waiting: settings.mode === 'game', details: device || t('Sin capturadora'), state: live ? t('Señal conectada') : t('Sin señal'), since: liveSince };
    }
    const game = settings.game.trim(), platform = name(settings.console);
    return { mode: 'game', waiting: false, details: game || platform, state: game ? t('en {console}', { console: platform }) : '', since: Math.max(gameSince, liveSince) };
  }
  const messages = { off: 'Desactivada', connecting: 'Conectando con Discord…', missing: 'Abre Discord para mostrar la presencia', connected: 'Conectado a Discord', unconfigured: 'Presencia no disponible en esta versión', error: 'Discord no aceptó la presencia' };
  function showStatus(value) {
    status = value || 'off';
    $('presence-status').textContent = t(messages[status] || messages.off);
    $('presence-status').dataset.state = status;
  }
  let cooling = false;
  function render(view) {
    $('presence-refresh').disabled = !settings.enabled || cooling;
    $('presence').classList.toggle('on', settings.enabled);
    $('presence').setAttribute('aria-pressed', String(settings.enabled));
    $('presence-game-fields').hidden = settings.mode !== 'game';
    const preview = $('presence-preview');
    preview.classList.toggle('off', !settings.enabled);
    const game = view.mode === 'game';
    $('presence-preview-title').textContent = t('Jugando {game}', { game: game ? view.details : 'Jonis View' });
    $('presence-preview-details').textContent = game ? view.state || 'Jonis View' : view.details;
    $('presence-preview-state').textContent = game ? (view.state ? 'Jonis View' : '') : view.state;
    $('presence-hint').hidden = !view.waiting;
  }
  async function sync() {
    const view = snapshot();
    render(view);
    try { showStatus(await window.desktop.presence({ enabled: settings.enabled, mode: view.mode, details: view.details, state: view.state, since: view.since })); } catch { showStatus('error'); }
  }

  // Recent games: the last 8 distinct names, each with the console it was played on.
  function remember() {
    const game = settings.game.trim();
    if (!game) return;
    settings.recent = [{ game, console: settings.console }, ...settings.recent.filter(r => r.game.toLowerCase() !== game.toLowerCase())].slice(0, 8);
    save(); renderRecent();
  }
  function renderRecent() {
    const list = $('presence-recent');
    list.replaceChildren(...settings.recent.map(entry => {
      const chip = document.createElement('span'); chip.className = 'chip';
      const pick = document.createElement('button'); pick.type = 'button'; pick.className = 'chip-pick'; pick.textContent = entry.game; pick.title = name(entry.console);
      pick.onclick = () => { settings.game = entry.game; settings.console = entry.console; $('presence-title').value = entry.game; select.value = entry.console; gameSince = Date.now(); remember(); sync(); };
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'chip-remove'; remove.textContent = '×'; remove.setAttribute('aria-label', t('Quitar {game}', { game: entry.game }));
      remove.onclick = () => { settings.recent = settings.recent.filter(r => r !== entry); save(); renderRecent(); };
      chip.append(pick, remove); return chip;
    }));
    list.hidden = !settings.recent.length;
  }
  renderRecent();

  $('presence-enabled').checked = settings.enabled;
  for (const radio of document.querySelectorAll('[name=presence-mode]')) radio.checked = radio.value === settings.mode;
  select.value = settings.console;
  $('presence-title').value = settings.game;

  $('presence-enabled').onchange = () => { settings.enabled = $('presence-enabled').checked; save(); sync(); };
  for (const radio of document.querySelectorAll('[name=presence-mode]')) radio.onchange = () => { settings.mode = radio.value; gameSince = Date.now(); save(); sync(); };
  select.onchange = () => { settings.console = select.value; gameSince = Date.now(); save(); sync(); };
  $('presence-title').oninput = () => { settings.game = $('presence-title').value.slice(0, 100); save(); sync(); };
  $('presence-title').onchange = () => { gameSince = Date.now(); remember(); sync(); };
  $('presence-title').onkeydown = event => { if (event.key === 'Enter') $('presence-title').blur(); };
  $('presence-dialog').addEventListener('close', remember);
  $('presence-refresh').onclick = async () => {
    cooling = true; $('presence-refresh').disabled = true;
    $('presence-refresh').classList.add('spinning');
    try { showStatus(await window.desktop.presenceRefresh()); } catch { showStatus('error'); }
    await sync();
    setTimeout(() => { cooling = false; $('presence-refresh').classList.remove('spinning'); render(snapshot()); }, 3000);
  };
  $('presence').onclick = () => $('presence-dialog').showModal();
  $('close-presence').onclick = () => $('presence-dialog').close();
  window.desktop.onPresenceStatus(showStatus);
  setInterval(sync, 2000);
  sync();
  return { sync, get status() { return status; } };
})();
