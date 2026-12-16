# Jonis View

[Español más abajo](#jonis-view-español)

USB UVC capture viewer by Jonis Apps. Local video and audio with a dark pink interface.

## Downloads

Download packages from [Releases](https://github.com/Losjonis/Jonis-View/releases):

- [Windows 0.3.0 — portable EXE](https://github.com/Losjonis/Jonis-View/releases/tag/windows-v0.3.0)
- [macOS 0.1.2 — Intel and Apple Silicon DMG](https://github.com/Losjonis/Jonis-View/releases/tag/macos-v0.1.2)
- [Linux 0.1.2 — x64 AppImage](https://github.com/Losjonis/Jonis-View/releases/tag/linux-v0.1.2)

Official website: https://jonisapps.com.

| Directory | Version | Platform |
| --- | --- | --- |
| windows/ | 0.4.0 | Windows 10/11 x64 |
| macos/ | 0.1.2 | macOS Intel and Apple Silicon |
| linux/ | 0.1.2 | Linux x64 |

Windows 0.4.0 supports PNG screenshots, MP4 clips, recent-footage saving, optional GPU export, six languages, a low latency mode, picture options (4:3, sharp scaling, always on top, mini window) and optional Discord Rich Presence. Windows 0.4.0 is on its way to the Microsoft Store; the latest portable EXE on Releases is 0.3.0. The macOS and Linux 0.1.2 editions are viewers without these recording features.

## Build

Install Node.js 22 LTS and npm. In the appropriate platform directory:

```sh
npm ci
npm test
npm start
npm run dist
```

Build each edition on its native OS. See its README for platform requirements.

## Hardware and privacy

Requires a UVC capture device recognised by the OS. Resolution, frame rate, audio and latency depend on hardware and format. HDCP is not bypassed. Synthetic-device tests do not certify physical devices or every Linux distribution. Video and audio stay local: no accounts, ads, analytics or uploads. The optional Discord Rich Presence (Windows, off by default) shares the capture device or the game you type with the Discord app on your computer. Full details: [Privacy Policy](PRIVACY.md).

## Licence

Copyright (C) 2026 Jonis Apps. Original source and artwork are licensed under GNU GPL version 3 only (GPL-3.0-only), without warranty. See LICENSE. Dependencies retain their own licences; see THIRD_PARTY.md.

## Contributing

Include reproducible steps, OS and version in issues. Do not upload private footage, identity documents or credentials. Run tests for the affected platform. Contributions use GPL-3.0-only.

---

# Jonis View (Español)

Visor de capturadoras USB UVC de Jonis Apps. Vídeo y audio en local, con una interfaz en rosa oscuro.

## Descargas

Descarga los paquetes desde [Releases](https://github.com/Losjonis/Jonis-View/releases):

- [Windows 0.3.0 — EXE portable](https://github.com/Losjonis/Jonis-View/releases/tag/windows-v0.3.0)
- [macOS 0.1.2 — DMG para Intel y Apple Silicon](https://github.com/Losjonis/Jonis-View/releases/tag/macos-v0.1.2)
- [Linux 0.1.2 — AppImage x64](https://github.com/Losjonis/Jonis-View/releases/tag/linux-v0.1.2)

Web oficial: https://jonisapps.com.

| Carpeta | Versión | Plataforma |
| --- | --- | --- |
| windows/ | 0.4.0 | Windows 10/11 x64 |
| macos/ | 0.1.2 | macOS Intel y Apple Silicon |
| linux/ | 0.1.2 | Linux x64 |

Windows 0.4.0 permite capturas PNG, clips MP4, guardar lo último que ha pasado, exportación opcional por GPU, seis idiomas, un modo de baja latencia, opciones de imagen (4:3, escalado nítido, siempre encima, ventana mini) y presencia en Discord opcional. Windows 0.4.0 está en camino a Microsoft Store; el último EXE portable en Releases es el 0.3.0. Las ediciones 0.1.2 de macOS y Linux son visores sin estas funciones de grabación.

## Compilar

Instala Node.js 22 LTS y npm. En la carpeta de la plataforma:

```sh
npm ci
npm test
npm start
npm run dist
```

Compila cada edición en su propio sistema operativo. Consulta su README para los requisitos de cada plataforma.

## Hardware y privacidad

Necesita una capturadora UVC que reconozca el sistema operativo. La resolución, los fotogramas por segundo, el audio y la latencia dependen del hardware y del formato. No se elude HDCP. Las pruebas con dispositivos simulados no certifican capturadoras físicas ni todas las distribuciones de Linux. El vídeo y el audio se quedan en tu equipo: sin cuentas, anuncios, analítica ni subidas. La presencia en Discord opcional (Windows, desactivada por defecto) comparte la capturadora o el juego que escribas con la app de Discord de tu ordenador. Todos los detalles: [Política de privacidad](PRIVACY.md).

## Licencia

Copyright (C) 2026 Jonis Apps. El código original y los gráficos se publican bajo la GNU GPL versión 3 únicamente (GPL-3.0-only), sin garantía. Consulta LICENSE. Las dependencias conservan sus propias licencias; consulta THIRD_PARTY.md.

## Contribuir

En las incidencias, incluye pasos para reproducir el problema, el sistema operativo y su versión. No subas grabaciones privadas, documentos de identidad ni credenciales. Ejecuta las pruebas de la plataforma afectada. Las contribuciones se aceptan bajo GPL-3.0-only.
