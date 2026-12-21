# Made3D Studio — App Nativa de Android (Guía Técnica y Funcional)

- **Repositorio de la app nativa:** https://github.com/Entertainment-oi/Made-3D-App
- **Paquete Android (`packageId`):** `io.github.entertainmentoi.made3d.nativeapp`
- **Entorno de desarrollo Android:** CodeAssist
- **Web / estudio 3D:** `Made-3D-Correction` (`v0.2.0`, desplegada en GitHub Pages)

---

## 1. ¿Qué es Made3D Native?

**Made3D Native** es la **aplicación Android nativa** de **Made3D Studio**, cuyo código fuente vive en https://github.com/Entertainment-oi/Made-3D-App.

En lugar de abrir Chrome o depender de una TWA, la app ejecuta **todo el estudio 3D dentro de un `WebView` propio** en pantalla completa y le añade un **puente nativo de Android** (`window.Made3DNative` + `made3d_native_bridge.js`). De esta forma combina:

- **Toda la potencia del editor web:** modelado, esculpido, pintura UV/vértices, rigging/IK, animación, shaders por nodos, renderizado PBR/estilizado con WebGL2/WebGPU e importación/exportación (`GLB`, `glTF`, `OBJ/MTL`, `FBX`, `Prisma`, `ZIP`, `KTX2`, `Draco`).
- **Integración real con Android:** acceso a carpetas del teléfono (SAF), descargas directas, control nativo de orientación/pantalla completa, barras de progreso en bytes reales y sistema propio de actualizaciones.

*(Nota: en el repositorio web también existe `android-twa/` como configuración separada de TWA/Bubblewrap con otro ID de paquete `io.github.entertainmentoi.made3dstudio`, pero la APK nativa de CodeAssist es `io.github.entertainmentoi.made3d.nativeapp`.)*

---

## 2. ¿Cómo funciona por dentro?

La app trabaja en dos capas que se comunican entre sí:

### Capa nativa (Android / CodeAssist)
- **Host WebView:** Carga las páginas del estudio (`index.html`, `studio.html`, `settings.html`) y sus módulos/assets sin depender de la interfaz del navegador.
- **Control de orientación:** En un `WebView` estándar no existe `screen.orientation.lock()`. Por eso la app expone `window.Made3DNative.setOrientation(mode)` y es la propia `Activity` de Android quien bloquea o cambia entre horizontal y vertical.
- **Almacenamiento nativo (SAF) y Descargas:** Permite elegir una carpeta real del dispositivo para guardar proyectos, modelos y recursos, y guardar exportaciones directamente en *Descargas*.
- **Comprobador nativo de actualizaciones:** Revisa desde Android si hay una versión más nueva de la web publicada en GitHub, muestra el diálogo nativo *"¿Actualizar?"* y gestiona la descarga/reemplazo de archivos.

### Puente JavaScript (`window.Made3DNative` + `made3d_native_bridge.js`)
Es el canal que conecta la interfaz web con Android (el script del puente se sirve como `__made3d_native_bridge.js`):

| Función / Hook | Qué hace |
| :--- | :--- |
| `Made3DNative.setOrientation(mode)` | Cambia/fija la orientación (`landscape`, `portrait`, `auto`) desde la `Activity` nativa y la persiste. |
| `Made3DNative.getOrientation()` | Devuelve la orientación persistida actual. |
| `Made3DNative.getWebVersion()` | Devuelve el identificador/versión de los archivos web que tiene instalados la APK (`current.json`). |
| `Made3DNative.getInfo()` | Devuelve JSON con `sdk`, `device`, versión del `WebView` y `webVersion`. |
| `Made3DNative.log(msg)` | Reenvía mensajes de depuración al `Logcat` nativo (tag `Made3D`, máx. 2000 caracteres). |
| `Made3DNative.checkForUpdates()` | Inicia la comprobación nativa de nuevas versiones en GitHub Pages (usado en *Ajustes → Información*). |
| `Made3DNative.beginSave(name, mime)` / `appendSave(id, base64)` / `endSave(id, ok)` | Escribe exportaciones por fragmentos directamente en *Descargas* mediante `DownloadSaver`. |
| `Made3DNative.pickFolder(token)` | Abre el selector SAF de Android y devuelve el resultado a `window.__made3dFolderResult(token, json\|null)`. |
| `Made3DNative.fsHasPermission` / `fsList` / `fsGetOrCreate` / `fsRemove` / `fsStat` / `fsRead` / `fsOpenWrite` / `fsWrite` / `fsCloseWrite` / `fsAbortWrite` | API de sistema de archivos sobre SAF (`FolderStore`) usada por el *handle* nativo vinculado. |
| `window.__made3dUpdateState(state)` | Permite que Android actualice el estado visual del botón: `checking`, `uptodate`, `available`, `offline`, `busy`, `updating`, `idle`. |
| `window.__made3dNativeProgress(info)` | Envía el progreso real en bytes (`kind`: `read`, `write`, `save`, `download`, `done`, `total`, `pct`) para mostrar el porcentaje exacto (1–100%), los MB y la velocidad al importar, exportar o sincronizar carpetas. |
| `window.__made3dRehydrateHandle(saved)` | Cuando la web lee de `IndexedDB` la carpeta vinculada (`__m3dNative`), el puente vuelve a adjuntar los métodos nativos al objeto (porque `IndexedDB` solo guarda datos, no funciones). |
| `Made3DNative.vaultSave(folder, file, data)` / `vaultLoad(folder, file)` | Guarda y carga el respaldo cifrado de perfiles (`Made3D No borrar` / `profile.m3dvault`) fuera de `localStorage` para conservar el progreso al reinstalar. |
| `Made3DNative.vaultHasAccess()` / `requestVaultAccess()` / `getVaultKey()` | Comprueba/solicita permiso para la bóveda nativa y provee una clave opcional del dispositivo para reforzar el cifrado `M3DV1`. |

---

## 3. Flujo de archivos y carpeta vinculada

1. El usuario vincula una carpeta del teléfono desde la app.
2. Android otorga permiso persistente mediante **SAF** (Storage Access Framework) y el puente crea un *handle* propio con `__m3dNative`.
3. `editor/deviceStorage.js` guarda los metadatos del *handle* en `IndexedDB`.
4. Al volver a abrir la app, `rehydrateSavedHandle()` reconstruye el acceso a la carpeta real.
5. Durante la lectura/escritura de modelos pesados (+60 MB), Android envía eventos a `__made3dNativeProgress` para que la barra de progreso muestre **bytes y velocidad reales** sin quedarse congelada en 100%.

---

## 4. ¿Cómo funcionan las actualizaciones?

En Made3D Native hay **dos tipos de actualizaciones** distintas:

### A. Actualizaciones de la web / del estudio *(sin recompilar la APK)*
Sirven para cambios en:
- Herramientas 3D, modos, UI, CSS, traducciones y temas.
- Correcciones de bugs en importadores, exportadores, serializador, rigging, pintura, shaders, etc.
- Icono dinámico dentro de la app y favicon.

**Cómo publicarlas:**
1. Actualiza los archivos del proyecto web y súbelos a la rama `main` de GitHub (eso **no** envía actualización todavía).
2. Cuando quieras lanzar la actualización a los usuarios, ejecuta **Actions → Deploy Made3D Studio to GitHub Pages → Run workflow** (en la rama `main`) o crea un tag/Release que empiece por `v` (ej. `v0.2.1`).
3. En la app nativa, entra a **Ajustes → Información → Buscar actualizaciones** (este bloque solo aparece dentro de la APK nativa, no en navegadores normales).
4. La app comprueba de forma nativa si hay una versión nueva comparando la versión local (`getWebVersion()`) con la publicada.
5. Si existe actualización, muestra el diálogo nativo ***"¿Actualizar?"***.
6. Al aceptar, descarga los archivos actualizados, actualiza el estado en pantalla (`updating`) y recarga el estudio con la nueva versión.

> **Nota para navegador / PWA:** Fuera de la APK, las actualizaciones web se refrescan mediante el *Service Worker* (`sw.js`) al incrementar el nombre de caché (`CACHE_NAME`).

> **Cómo funciona el actualizador nativo (`UpdateManager.kt` + `WebStore.kt`):**
> - Consulta `https://entertainment-oi.github.io/Made-3D-Correction/app-files.json` (generado por `scripts/make-app-manifest.mjs`), que incluye `id` y la lista de archivos con `path`, `sha256` y `size` (exige `index.html` y valida rutas seguras sin `..`).
> - Compara cada `sha256` y `size` contra el manifiesto local (`filesDir/web/current.json`): **reutiliza los archivos sin cambios** copiándolos desde `current/` y descarga solo los nuevos o modificados en paralelo (4 hilos) a `tmp/`.
> - Verifica el `SHA-256` y el tamaño de cada archivo descargado; si algo falla, borra `tmp/` sin tocar la versión instalada.
> - Si todo pasa, intercambia `current/` y `tmp/` de forma atómica (respaldando brevemente en `old/`), guarda el nuevo `current.json` y borra `old/` (eliminando así los archivos obsoletos).

---

### B. Actualizaciones nativas de la APK *(requieren recompilar en CodeAssist)*
Son necesarias **únicamente** cuando cambia algo propio de Android en https://github.com/Entertainment-oi/Made-3D-App:
- **Icono de la app en el launcher** (`res/drawable/ic_launcher_*.xml` y `res/mipmap-anydpi-v26/*.xml`).
- **`AndroidManifest.xml`** (nombre de la app, permisos, orientación, filtros o configuración del paquete).
- **Código nativo** (`MainActivity`, ajustes del `WebView`, funciones de `window.Made3DNative`, manejo de SAF/descargas o el propio actualizador).
- **`made3d_native_bridge.js`** si va empaquetado dentro de los assets de la APK.
- **`versionName` / `versionCode`** de la nueva Beta o release.

**Cómo publicarlas:**
1. Aplica los cambios correspondientes en el proyecto de **CodeAssist** (y súbelos al repo `Made-3D-App`).
2. Sube `versionCode` (y `versionName`, por ejemplo `Beta 2`).
3. Compila y **firma siempre con la misma keystore** y el mismo `packageId` (`io.github.entertainmentoi.made3d.nativeapp`).
   - Así los usuarios pueden **instalar encima** sin desinstalar y conservan sus datos y preferencias.
4. Comparte la nueva APK (por ejemplo, en Discord).

---

## 5. Resumen rápido: ¿qué debo actualizar?

| Si cambiaste… | ¿Subir a repo web (`main`)? | ¿Subir a `Made-3D-App` y recompilar APK? |
| :--- | :---: | :---: |
| Editor 3D, UI, temas, shaders, import/export, bugs JS | Sí | No |
| Icono dentro de la web/app o favicon | Sí | No |
| Icono de la pantalla de inicio de Android (launcher) | No (solo si también cambias PWA) | Sí |
| Permisos, SAF, orientación nativa o `MainActivity` | No | Sí |
| Contrato del puente (`Made3DNative` / `made3d_native_bridge.js`) | Sí (si cambia el lado web) | Sí |
| Nueva versión de la Beta en general (ej. Beta 2) | Sí (para que el web esté al día) | Sí |

---

## 6. Recomendaciones para los usuarios
- Mantener **siempre la misma carpeta vinculada** al probar o actualizar versiones para conservar proyectos y modelos.
- Si se borran los datos de la app o se reinstala desde cero, basta con volver a vincular la misma carpeta para recuperar los proyectos guardados.
- Si aparece algún error al importar/exportar o al actualizar, reportar la versión web visible en *Ajustes → Información* junto con una captura de pantalla.
