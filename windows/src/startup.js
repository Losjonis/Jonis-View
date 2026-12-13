// Brand intro: Jonis Apps, then Jonis View, whose logo flies into its place in the toolbar while the
// interface fades in underneath. It only starts once the app has fully loaded (scripts, images, fonts
// and the first device scan), so it never stutters or plays over a half-built window.
(() => {
  const overlay = document.getElementById('startup');
  const scenes = [...overlay.querySelectorAll('.startup-scene')];
  const backdrop = overlay.querySelector('.startup-backdrop');
  const app = [...document.querySelectorAll('body > header, body > main, body > footer')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const delay = ms => new Promise(resolve => setTimeout(resolve, reduced ? Math.min(ms, 200) : ms));
  const block = event => event.stopImmediatePropagation(); // no F/M/P/R/B shortcuts behind the intro
  window.addEventListener('keydown', block, true);
  function show(id) { for (const scene of scenes) scene.hidden = scene.id !== id; }
  async function fly() {
    const logo = overlay.querySelector('#startup-product img'), name = overlay.querySelector('#startup-product .startup-name');
    const target = document.querySelector('.brand img');
    const from = logo.getBoundingClientRect(), to = target.getBoundingClientRect();
    if (!from.width || !to.width) return;
    const ease = 'cubic-bezier(.65,0,.25,1)', duration = 680;
    target.style.visibility = 'hidden'; // the flying logo stands in for it until it lands
    logo.style.transformOrigin = '0 0';
    const flight = logo.animate([
      { transform: 'none', filter: 'drop-shadow(0 12px 30px #bd60852b)' },
      { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width})`, filter: 'drop-shadow(0 0 0 #0000)' }
    ], { duration, easing: ease, fill: 'forwards' });
    name.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(6px) scale(.96)' }], { duration: 220, easing: 'ease-in', fill: 'forwards' });
    backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 520, delay: 120, easing: 'ease-out', fill: 'forwards' });
    for (const part of app) part.animate([{ opacity: 0, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 120, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'backwards' });
    await flight.finished;
    target.style.visibility = '';
  }
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
  async function loaded() {
    if (document.readyState !== 'complete') await new Promise(resolve => addEventListener('load', resolve, { once: true }));
    const images = [...overlay.querySelectorAll('img'), document.querySelector('.brand img')];
    await Promise.all([document.fonts?.ready, ...images.map(img => img.decode().catch(() => {}))]);
    await Promise.race([window.JonisReady?.catch(() => {}), wait(4000)]); // a stuck driver gets 4 s at most
    await frame(); await frame(); // the first full frame is on screen before anything moves
  }
  async function play() {
    try {
      await loaded();
      performance.mark('jonis-intro-start');
      show('startup-brand'); await delay(1050);
      show('startup-product'); await delay(1100);
      if (!reduced) await fly();
    } finally {
      document.querySelector('.brand img').style.visibility = '';
      overlay.remove();
      for (const part of app) part.inert = false;
      window.removeEventListener('keydown', block, true);
    }
  }
  play();
})();
