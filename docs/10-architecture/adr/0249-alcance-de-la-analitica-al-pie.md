---
id: 0249
title: El alcance de la analítica va al pie y solo con filtros
status: Accepted
date: 2026-12-26
author: core-team
---

# 0249 — El alcance de la analítica va al pie y solo con filtros

Modifica la presentación del alcance en [ADR-0158](0158-barra-de-coleccion-unificada.md) §11.

## Contexto

El modal de analítica abría con una franja destacada: «Analizando con la vista Todas». Sin filtros no decía nada útil, y con la lista solo agrupada u ordenada decía «con los filtros de la lista» sin haber ninguno. Con filtros sí importa: evita leer un total parcial como si fuera el total.

## Decisión

1. **Sin filtros ni búsqueda, no se muestra nada.** Agrupar u ordenar no cambia las cifras y no cuenta como filtro.
2. **Con filtros, una línea discreta al pie del modal,** bajo el contenido y sin fondo ni borde: «Vista: X» mientras el estado coincide con la vista, o «Filtrado por:», más los chips de solo lectura.
3. **«Analizar sin filtros» se mantiene** en esa línea. Al usarlo dice «Sin filtros» y ofrece «Usar los filtros de la lista».
4. **Lo que se anuncia se cumple.** Las cifras aplican los mismos filtros que la lista. Un panel que siempre mide todo declara `<Collection.Analytics filtered={false}>` y no muestra la línea; hoy, Socios.

## Consecuencias

- Las métricas y los gráficos quedan primero. Quien filtró la lista tiene que mirar el pie para confirmar el alcance.
- Lo que no depende de la lista no se filtra: el cupo de una tarjeta es su estado actual y solo cambia con banco y tarjeta.

## Alternativas descartadas

- **Quitar el texto del todo:** un total filtrado se leería como el total.
- **Dejar la franja arriba con otro texto:** seguía compitiendo con las cifras.
