---
id: 0258
title: La ficha de un documento ofrece Imprimir y Descargar PDF, sin vista previa
status: Accepted
date: 2026-12-28
author: core-team
---

# 0258 — Fichas sin vista previa del PDF

**Enmienda:** ADR-0169 §7 (acciones de salida de la ficha).

## Contexto

El menú de cada ficha ofrecía Vista previa, Descargar PDF e Imprimir. La vista previa abría un modal con el PDF y los otros dos botones repetidos, y el diálogo de impresión del navegador normalmente ya muestra el documento. Era también la única de las tres que indicaba que el PDF se estaba generando.

## Decisión

- El grupo de salida del menú queda en **Imprimir · Descargar PDF**, en ese orden, en todas las fichas.
- `useDocumentOutput` muestra «Generando PDF…» mientras pide el archivo, y lo cierra al terminar o fallar.
- Se eliminan `DocumentPreviewModal`, `DocumentOutput.preview` / `previewState` y `DocumentOutputActions.onPreview`.
- La vista previa de Empresa → Documentos se mantiene: muestra la plantilla antes de guardarla.

## Consecuencias

- Para ver el PDF sin imprimirlo hay que descargarlo o abrir el diálogo de impresión.

## Alternativas consideradas

- Quitar solo la opción del menú: rechazada; dejaba el modal y su estado sin uso.
- Dejar solo «Imprimir» y guardar como PDF desde el diálogo: rechazada; son más pasos y se pierde el nombre de archivo del documento.
