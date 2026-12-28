/* Capture shares existing media tracks; playback volume does not change recorded audio. */
window.Clips = (() => {
  const t = window.I18n.t;
  const $ = id => document.getElementById(id);
  const video = $('video'), audio = $('audio');
  const api = (action,...args) => window.desktop.capture(action,...args);
  let manual, replay, working=false, closing=false, elapsed=0, messageTimer;
  const exports = new Set();
  const gpu=$('gpu-export');
  try {gpu.checked=localStorage.getItem('jonis-gpu-export')==='true';}catch{}
  async function gpuStatus() {
    if(!gpu.checked){$('gpu-status').textContent=t("Desactivado · exportación con CPU");return;}
    $('gpu-status').textContent=t("Comprobando GPU…");
    try{const info=await api('gpu-info');if(gpu.checked)$('gpu-status').textContent=info.available?t(info.name):t("No disponible · se usará CPU");}catch{if(gpu.checked)$('gpu-status').textContent=t("No disponible · se usará CPU");}
  }
  gpu.onchange=()=>{try{localStorage.setItem('jonis-gpu-export',String(gpu.checked));}catch{}gpuStatus();};
  gpuStatus();
  window.desktop.onExportStatus(name=>message(t('Guardando clip…')+' · '+t(name)));
  function message(text) { clearTimeout(messageTimer); $('capture-message').textContent=text; $('capture-message').hidden=!text; if(text.startsWith(t("Guardado:"))) messageTimer=setTimeout(()=>message(''),6000); }
  let held=0, retryAt=0;
  try { const length=localStorage.getItem('jonis-replay'); if(['15','30','60'].includes(length)) $('replay-length').value=length; } catch {}
  async function startReplay() { try { replay=await create('replay'); } catch(error) { retryAt=Date.now()+10000; throw error; } }
  // Recording runs next to the live picture, all the time when replay is on. The GPU encoder does it almost
  // for free; VP8 in software costs about a CPU core at 1080p and is only the fallback.
  let hardwareFailed=false;
  async function recorderFormat(track) {
    const {width=1920,height=1080,frameRate=60}=track.getSettings(), h264='video/x-matroska;codecs=avc1.64002a,opus';
    if(!hardwareFailed && MediaRecorder.isTypeSupported(h264)) {
      try { if((await VideoEncoder.isConfigSupported({codec:'avc1.640033',width,height,framerate:Math.round(frameRate)||60,bitrate:12000000,hardwareAcceleration:'prefer-hardware'})).supported) return {mimeType:h264,hardware:true}; } catch {}
    }
    const mimeType=['video/webm;codecs=vp8,opus','video/webm'].find(type=>MediaRecorder.isTypeSupported(type));
    return mimeType && {mimeType,hardware:false};
  }
  function trackExport(promise) { exports.add(promise); promise.finally(()=>exports.delete(promise)).catch(()=>{}); return promise; }
  function ready() { return video.srcObject?.active && video.videoWidth > 0; }
  function update() {
    for(const button of document.querySelectorAll('[data-clip]')) {
      const action=button.dataset.clip;
      button.disabled=working || closing || (action==='replay' ? !replay : !ready());
      if(action==='record') { button.classList.toggle('recording',Boolean(manual)); button.setAttribute('aria-label',manual?t("Detener clip"):t("Grabar clip")); button.title=manual?t("Detener clip · R"):t("Grabar clip · R"); window.ButtonIcons.set(button,manual?'stop':'record'); }
    }
    // A replay whose encoder stopped by itself is useless: drop it and let it start again.
    if(replay && replay.recorder.state==='inactive' && !working && !held) { const dead=replay; replay=null; retryAt=Date.now()+2000; dead.end(false).catch(()=>{}); }
    $('replay-length').disabled=working || closing;
    // The chosen replay length is a preference: it restarts by itself whenever there is a signal.
    if(!replay && !working && !closing && !held && ready() && !$('connect').disabled && Number($('replay-length').value) && Date.now()>=retryAt) action(startReplay);
    $('record-time').hidden=!manual;
    if(manual) { const secs=Math.floor((Date.now()-elapsed)/1000); $('record-time').textContent=`● ${Math.floor(secs/60)}:${String(secs%60).padStart(2,'0')}`; }
    // Replay indicator: icon + "Repetición activa" in the window; just the icon in fullscreen and the mini
    // window (CSS hides the text visually there, screen readers still read it).
    const state=$('replay-state'); state.hidden=!replay;
    if(!state.dataset.icon){window.ButtonIcons.set(state,'replay',"Repetición activa");state.title=t("Repetición activa");}
  }
  async function create(mode) {
    if(!ready()) throw Error(t("Conecta primero la capturadora."));
    const tracks=[...video.srcObject.getVideoTracks(),...(audio.srcObject?.getAudioTracks() || [])];
    const chosen=await recorderFormat(tracks[0]);
    if(!chosen) throw Error(t("Este equipo no dispone de un codificador compatible."));
    const recorder=new MediaRecorder(new MediaStream(tracks),{mimeType:chosen.mimeType,videoBitsPerSecond:chosen.hardware && mode==='manual'?20000000:12000000,audioBitsPerSecond:192000,videoKeyFrameIntervalDuration:2000});
    const id=await api('begin',mode); let queue=Promise.resolve(),failure;
    recorder.ondataavailable=event=> { if(event.data.size) queue=queue.then(async()=>api('chunk',id,await event.data.arrayBuffer())).catch(error=>{failure=error; if(recorder.state!=='inactive') recorder.stop(); message(t("No se pudo escribir la captura. Revisa el espacio disponible."));}); };
    recorder.onerror=event=>{ if(chosen.hardware)hardwareFailed=true; failure=event.error || Error(t("Error del codificador")); message(failure.message); };
    const stopped=new Promise(resolve=>recorder.onstop=resolve);
    try { recorder.start(500); } catch(error) { await api('finish',id,false).catch(()=>{}); throw error; }
    return {recorder, stopped, async end(save,seconds) { if(recorder.state!=='inactive')recorder.stop(); await stopped; await queue; const file=await api('finish',id,save && !failure,seconds,$('gpu-export').checked); if(failure)throw failure; return file; }};
  }
  async function exportClip(session,seconds) {
    message(t("Guardando clip…"));
    try { const file=await trackExport(session.end(true,seconds)); message(t('Guardado:')+' '+file.split(/[\\/]/).pop()); }
    catch(error) { message(t('No se pudo guardar el clip:')+' '+error.message); }
  }
  async function record() {
    if(manual) { const session=manual; manual=null; update(); await exportClip(session); }
    else { manual=await create('manual'); elapsed=Date.now(); message(''); update(); }
  }
  async function snapshot() {
    if(!ready())throw Error(t("Conecta primero la capturadora."));
    const canvas=document.createElement('canvas'); canvas.width=video.videoWidth;canvas.height=video.videoHeight;canvas.getContext('2d').drawImage(video,0,0);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob)throw Error(t("No se pudo capturar la imagen."));
    const file=await api('image',await blob.arrayBuffer());message(t('Guardado:')+' '+file.split(/[\\/]/).pop());
  }
  async function saveReplay() {
    if(!replay)return;
    const session=replay;replay=null;
    // Finalize the old stream before creating its successor; encoding/export can continue separately.
    // The export is not awaited: buttons and disconnecting stay available meanwhile.
    exportClip(session,Number($('replay-length').value));
    await session.stopped;
    await startReplay();update();
  }
  // hold=true keeps the replay from restarting until resume(), e.g. while the audio input changes.
  async function stopAll(hold=false) {
    held++;
    try {
      while(working) await new Promise(resolve=>setTimeout(resolve,50));
      const a=manual,b=replay;manual=replay=null;update();
      // Only the recorder has to finish here; converting a long clip continues in the background.
      if(a)exportClip(a);
      await Promise.allSettled([a?.stopped,b?b.end(false):null]);
    } finally { if(!hold) held--; }
  }
  function resume() { held=Math.max(0,held-1); }
  async function action(fn) { if(working || closing)return;working=true;update();try{await fn();}catch(error){message(error.message);}finally{working=false;update();} }
  for(const button of document.querySelectorAll('[data-clip]'))button.onclick=()=>action({image:snapshot,record,replay:saveReplay}[button.dataset.clip]);
  $('replay-length').onchange=()=>action(async()=>{try{localStorage.setItem('jonis-replay',$('replay-length').value);}catch{}retryAt=0;if(replay){const old=replay;replay=null;await old.end(false);}if(Number($('replay-length').value)&&ready())await startReplay();update();});
  $('capture-folder').onclick=()=>action(async()=>{ $('capture-folder').title=await api('choose'); });
  $('open-captures').onclick=()=>action(()=>api('open'));
  document.addEventListener('keydown',event=>{if(event.repeat||event.ctrlKey||event.altKey||event.metaKey||event.target.matches('input,select,textarea')||document.querySelector('dialog[open]'))return;const fn={p:snapshot,r:record,b:saveReplay}[(event.code?.startsWith('Key') ? event.code.slice(3).toLowerCase() : event.key.toLowerCase())];if(fn){event.preventDefault();action(fn);}});
  window.desktop.onCaptureClose(async()=>{if(closing)return;closing=true;while(working)await new Promise(r=>setTimeout(r,100));await stopAll();await Promise.allSettled([...exports]);await api('closed');});
  setInterval(update,250);api('folder').then(folder=>$('capture-folder').title=folder).catch(error=>message(error.message));update();
  return {stopAll,resume};
})();
