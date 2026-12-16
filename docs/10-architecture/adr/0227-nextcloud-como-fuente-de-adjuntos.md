---
id: 0227
title: Nextcloud como fuente de adjuntos por referencia, con cuenta de servicio
status: Proposed
date: 2026-12-16
author: fullstack-team
---

# 0227 — Nextcloud como fuente de adjuntos

**Issues:** #767 (integración con Nextcloud, spike del 2026-12-16), #768 (consumidor único). **Relacionado:** ADR-0198 (integraciones), ADR-0226 (consumidor único de adjuntos).

## Contexto

El spike de #767 mostró que, desde el servidor del ERP, se puede listar carpetas por WebDAV, comprobar archivos y abrirlos por `/f/<fileid>`. También mostró que abrir directo en el cliente de escritorio (`nc://`) exige el usuario de Nextcloud de **cada persona**: con una cuenta de servicio, el enlace no lo reconoce el cliente de nadie.

## Decisión

1. **Una cuenta de servicio** de Nextcloud, con contraseña de aplicación. Se configura en Configuración global → Integraciones → Nextcloud (URL, usuario, contraseña, carpeta raíz). La contraseña se guarda cifrada (`core.crypto`), es de solo escritura y nunca sale por la API (patrón de ADR-0198).
2. **Solo lectura.** El ERP lista y comprueba; no sube, mueve ni borra archivos de Nextcloud ni crea enlaces compartidos.
3. **Referencia, no copia.** `Attachment.kind = NEXTCLOUD` guarda el `fileid` (`remote_file_id`) y la ruta del momento de adjuntar (`remote_path`). El `fileid` sobrevive a renombrar o mover. Al adjuntar, el servidor comprueba que el archivo existe y que el `fileid` coincide con la ruta; no se confía en lo que envía el navegador.
4. **Carpeta raíz.** El explorador no sale de la carpeta raíz configurada. Las rutas se normalizan y se rechaza `..`.
5. **Exploración abierta a cualquier usuario autenticado** (`status`, `browse`): quien adjunta no necesita ver la configuración. Configurar y probar exigen `core.change_nextcloudsettings`.
6. **Abrir el archivo:** `<dirección para abrir enlaces>/f/<fileid>`. Esa dirección (`public_url`) es la que usan las personas y su cliente de escritorio; si está vacía se usa la del servidor (`base_url`), con la que el ERP habla con Nextcloud. Así el enlace coincide con la sesión del navegador y no cae en el login. La persona ya conectada a su Nextcloud llega al archivo y puede usar «Abrir localmente». El `nc://` automático queda para una fase posterior con credenciales por usuario.
7. **Disponibilidad.** Nextcloud solo es alcanzable desde la red privada (Tailscale o LAN). Quien no esté en ella no puede abrir estos adjuntos; los archivos subidos y las referencias a entidades no se ven afectados.

## Requisitos de entorno

Nombre estable del servidor (MagicDNS) en `trusted_domains` y `overwritehost`/`overwriteprotocol`; HTTPS; el servidor del ERP dentro de la red privada con permiso hacia el puerto de Nextcloud.

## Consecuencias

- Tabla nueva `NextcloudSettings` (singleton) y campos `remote_file_id` y `remote_path` en `Attachment`; la restricción `attachment_kind_fields_consistent` suma la rama `NEXTCLOUD`.
- `core.services.attachments.attach` acepta `nextcloud_refs`. Los comentarios los reciben como `nextcloud_refs` (`"fileid:/ruta"`).
- El `fileid` no cambia al mover; si el archivo se borra en Nextcloud, el adjunto queda con su nombre y la ruta de respaldo, y al abrirlo Nextcloud mostrará que no existe.

## Alternativas descartadas

- **Credenciales por usuario desde el inicio (Login Flow v2):** habilita `nc://` directo, pero obliga a guardar una credencial por empleado. Se pospone hasta que se justifique.
- **Crear enlaces compartidos públicos:** escribe en el Nextcloud y deja archivos expuestos fuera del ERP.
