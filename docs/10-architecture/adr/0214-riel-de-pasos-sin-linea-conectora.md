---
id: 0214
title: Riel de pasos sin línea conectora
status: Accepted
date: 2026-12-13
author: frontend-team
---

# 0214 — Riel de pasos sin línea conectora

**Enmienda:** [ADR-0096](0096-wizard-step-rail.md) y [ADR-0099](0099-work-order-rail-status-board.md) (la línea vertical entre nodos) y [component-modal.md](../../20-contracts/component-modal.md) (§`WizardStepsSidebar`).

## Contexto

`WizardStepsSidebar` dibujaba una línea vertical entre los nodos. La mayoría de sus consumidores ya la
apagaba con `showConnector={false}`.

## Decisión

Se quita la línea del componente y con ella la prop `showConnector`. La numeración, los estados de
cada nodo y el contador se mantienen; `progressPercent` sigue pintando la barra de la cabecera.
