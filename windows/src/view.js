/* Picture options menu (footer): fit / fill / forced 4:3, crisp scaling for retro consoles,
   always on top and a compact mini window. Choices persist, except the mini window itself. */
window.View = (() => {
  const t = window.I18n.t;
  const $ = id => document.getElementById(id);
  const KEY = 'jonis-view';
  const surfaces = [$('video'), $('screen')], button = $('fit'), menu = $('view-menu');
  const labels = { contain: 'Ajustar', cover: 'Rellenar', '4:3': '4:3' };
  let settings = { fit: 'contain', crisp: false, pin: false }, mini = false;
  try { settings = { ...settings, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
  if (!labels[settings.fit]) settings.fit = 'contain';
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {} };

  function apply() {
    for (const el of surfaces) {
      el.classList.toggle('fill', settings.fit === 'cover');
      el.classList.toggle('ratio-43', settings.fit === '4:3');
      el.classList.toggle('crisp', settings.crisp);
    }
    button.textContent = t(labels[settings.fit]);
    for (const item of menu.querySelectorAll('[data-fit]')) item.setAttribute('aria-checked', String(item.dataset.fit === settings.fit));
    $('crisp').setAttribute('aria-checked', String(settings.crisp));
    $('pin').setAttribute('aria-checked', String(settings.pin));
    document.body.classList.toggle('mini', mini);
  }
  function open(value) {
    menu.hidden = !value; button.setAttribute('aria-expanded', String(value));
    if (value) menu.querySelector('[aria-checked=true]')?.focus();
  }
  async function setMini(value) {
    open(false);
    mini = Boolean(await window.desktop.mini(Boolean(value)));
    apply();
  }

  button.onclick = () => open(menu.hidden);
  for (const item of menu.querySelectorAll('[data-fit]')) item.onclick = () => { settings.fit = item.dataset.fit; save(); apply(); open(false); button.focus(); };
  $('crisp').onclick = () => { settings.crisp = !settings.crisp; save(); apply(); };
  $('pin').onclick = async () => { settings.pin = Boolean(await window.desktop.pin(!settings.pin)); save(); apply(); };
  $('mini').onclick = () => setMini(true);
  $('mini-exit').onclick = () => setMini(false);
  document.addEventListener('pointerdown', event => { if (!menu.hidden && !event.target.closest('#view-menu, #fit')) open(false); });
  // Esc closes the menu wherever the focus is, before any other Esc handling (e.g. leaving fullscreen).
  window.addEventListener('keydown', event => { if (event.key === 'Escape' && !menu.hidden) { event.stopImmediatePropagation(); open(false); button.focus(); } }, true);
  menu.addEventListener('keydown', event => {
    const items = [...menu.querySelectorAll('[role^=menuitem]')], index = items.indexOf(document.activeElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus(); }
  });
  window.desktop.onMini(value => { mini = value; apply(); });

  apply();
  if (settings.pin) window.desktop.pin(true);
  return { get mini() { return mini; }, setMini };
})();
