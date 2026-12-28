(function (root) {
  const t = text => root.I18n?.t(text) ?? text;
  // Automatic must ask for something: without a size Chromium opens the card at 640x480 or similar, 30 fps.
  // These are ideals, so a card that cannot do 1080p60 opens its closest format.
  const profiles = { auto: { width: 1920, height: 1080, frameRate: 60 }, '1080p60': { width: 1920, height: 1080, frameRate: 60 }, '1080p30': { width: 1920, height: 1080, frameRate: 30 }, '720p60': { width: 1280, height: 720, frameRate: 60 }, '1440p60': { width: 2560, height: 1440, frameRate: 60 }, '1440p30': { width: 2560, height: 1440, frameRate: 30 }, '2160p30': { width: 3840, height: 2160, frameRate: 30 } };
  function constraints(deviceId, profile) {
    // resizeMode none: only native formats, never a picture rescaled or decimated by the browser.
    const video = { deviceId: { exact: deviceId }, resizeMode: { ideal: 'none' } };
    for (const [key, value] of Object.entries(profiles[profile] || {})) video[key] = { ideal: value };
    return { video, audio: false };
  }
  // Which camera to offer: the user's choice while it is plugged in, otherwise a capture card before a webcam.
  function preferredCamera(cameras, chosen) {
    if (cameras.some(c => c.deviceId === chosen)) return chosen;
    return (cameras.find(c => /captur|hdmi|ugreen|elgato|cam link|game capture|avermedia|live gamer|magewell|usb3?\.?0? video/i.test(c.label)) || cameras[0])?.deviceId;
  }
  function errorMessage(error) {
    return ({ NoSignalError: t("La capturadora no envía imagen. Comprueba que la consola está encendida y el cable HDMI."), NotAllowedError: t("Windows ha bloqueado el acceso. Activa el acceso a la cámara y al micrófono para aplicaciones de escritorio en Configuración > Privacidad y seguridad."), NotFoundError: t("No se encuentra el dispositivo. Comprueba la conexión USB y actualiza la lista."), NotReadableError: t("No se puede abrir el dispositivo. Cierra OBS, Cámara u otra aplicación que lo esté utilizando."), OverconstrainedError: t("El dispositivo no admite esta configuración. Prueba el modo Automático."), AbortError: t("La conexión se interrumpió. Vuelve a conectar la capturadora.") })[error.name] || t("No se ha podido iniciar la captura. Comprueba el dispositivo y vuelve a intentarlo.");
  }
  const api = { constraints, preferredCamera, errorMessage };
  if (typeof module !== 'undefined') module.exports = api; else root.Capture = api;
})(globalThis);
