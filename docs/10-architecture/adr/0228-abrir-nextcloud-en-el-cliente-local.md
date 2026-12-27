---
id: 0228
title: Abrir archivos de Nextcloud en el cliente de sync (nc://) con conexión única por persona
status: Proposed
date: 2026-12-16
author: fullstack-team
---

# 0228 — Abrir archivos de Nextcloud en el cliente local

**Issue:** #775. **Relacionado:** ADR-0226 (consumidor único de adjuntos), ADR-0227 (Nextcloud como fuente de adjuntos), ADR-0198 (integraciones).

## Contexto

Con ADR-0227 un adjunto de Nextcloud se abre en `<servidor>/f/<fileid>`: la persona llega a la web de Nextcloud y, si quiere editarlo en su equipo, usa «Abrir localmente» (un clic más, y un login si no tiene sesión en esa dirección). Se quiere abrirlo **directo en el cliente de sync** como primera opción, sin pedir un login por archivo.

El spike del 2026-12-16 (comentario en #775; Nextcloud 33.0.2, cliente de escritorio en Linux) comprobó:

- El enlace `nc://open/<usuario>@<servidor>/<ruta>?token=<token>` lo genera `POST /ocs/v2.php/apps/files/api/v1/openlocaleditor` (la ruta va en el cuerpo). El token dura 600 s y pertenece a la sesión que lo pidió.
- La ruta que guardamos es la de la cuenta de servicio. En la cuenta de cada persona el mismo archivo puede estar en otra carpeta. `GET /f/<fileid>` con las credenciales de la persona redirige a `dir=<carpeta del usuario>`, y listar esa carpeta por `fileid` da el nombre actual. `dav/meta/<fileid>` no existe.
- Con una carpeta **sincronizada localmente**, el cliente abrió el archivo. Con una **no sincronizada** mostró «could not validate the request» aun con token nuevo.
- Con un `nc://` generado por la cuenta de servicio, el cliente de ningún empleado lo reconoce.

## Decisión

1. **Conexión única por persona.** Perfil → «Conectar mi cuenta de Nextcloud» inicia el Login Flow v2; la persona lo autoriza en su navegador. El ERP guarda su usuario y su contraseña de aplicación **cifrados** (`core.crypto`, patrón de ADR-0198), una por persona. No depende de la sesión del ERP: se pierde solo si se revoca en Nextcloud o se pulsa «Desconectar». No toca las credenciales del cliente de sync.
2. **Un token por clic.** `POST …/open-local/` con el adjunto: el servidor resuelve la ruta del usuario (`/f/<fileid>` + listado por `fileid`), pide el token con las credenciales de esa persona y devuelve el `nc://` y el enlace web de respaldo. El token no se guarda.
3. **Dos acciones, siempre.** **Abrir localmente** (principal) y **Abrir en el navegador** (`/f/<fileid>`, siempre visible). El navegador no puede saber si el cliente está instalado ni si la carpeta está sincronizada: el `nc://` puede fallar con el aviso propio del cliente y el respaldo web debe quedar a un clic.
4. **Sin conexión o sin acceso, cae al web.** Persona no conectada, archivo no compartido con ella o credencial revocada: solo se ofrece «Abrir en el navegador», sin error bloqueante.
5. **Dirección para abrir enlaces.** El `nc://` y el enlace web usan la dirección que usan las personas y su cliente (hoy la LAN), distinta de la que usa el servidor del ERP (hoy la IP de Tailscale). Se agrega un campo «Dirección para abrir enlaces» a la configuración; el Login Flow y las llamadas del servidor siguen con la dirección del servidor.
6. **Cuenta normal, no administrador.** Cada persona conecta su cuenta. Una credencial de administrador queda fuera de lo permitido en producción.
7. **Fuera de alcance:** los adjuntos fiscales (permanecen en R2) y la cuenta de servicio, que sigue solo para explorar y adjuntar.

## Consecuencias

- Tabla nueva de credencial por usuario, endpoints de conexión (iniciar, consultar, desconectar) y de apertura, y un cliente de Nextcloud que actúa como la persona.
- El `nc://` solo funciona si la carpeta está sincronizada en ese equipo; es una limitación de Nextcloud, no del ERP.
- Una credencial más por empleado guardada en el ERP: cifrada, no sale por la API, revocable desde ambos lados, con auditoría de uso.
- **Sin verificar:** archivo no compartido con la persona (error esperado), la causa exacta del fallo con carpetas no sincronizadas (inferida), Windows y macOS.

## Alternativas descartadas

- **Seguir solo con `/f/<fileid>` y «Abrir localmente» en la web:** válida y es el estado actual; cuesta un clic más y depende de la sesión del navegador. Sigue disponible como «Abrir en el navegador».
- **`nc://` con la cuenta de servicio:** ningún cliente lo reconoce (el enlace lleva el usuario).
- **Pedir el token desde el navegador de la persona:** el origen del ERP no puede llamar a Nextcloud con su sesión (CORS y CSRF).
- **Misma ruta para todos con una carpeta compartida a un grupo:** no elimina la credencial por persona, que es lo caro.

## Plan

1. Este ADR. 2. Backend: credencial por usuario, Login Flow, apertura local, campo de dirección. 3. Frontend: perfil y botón de dos acciones en comentarios y pre-impresión. Verificar Windows/macOS y el caso no compartido antes de cerrar #775.
