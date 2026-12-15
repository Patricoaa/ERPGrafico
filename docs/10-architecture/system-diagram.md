---
layer: 10-architecture
doc: system-diagram
status: active
owner: core-team
last_review: 2026-11-06
---

# System Diagram

> **Topology (entorno de desarrollo):** single-node on the dev server (`pato@192.168.1.86`, Docker
> Compose) — see [remote-dev-server.md](../30-playbooks/remote-dev-server.md). **No existe entorno de
> producción todavía.** No hay load balancer, ni réplicas de DB, ni clusters. Escalar verticalmente
> (más RAM/CPU/disco) antes de considerar multi-nodo — ver §"Deployment units".
>
> El diagrama siguiente describe la topología de ejecución del **entorno dev**; aplica igual a la
> futura topología de producción, aún no desplegada.

## Runtime topology

```
┌─────────┐
│ Browser │
└────┬────┘
     │ HTTPS
┌────▼──────────────────────┐
│ Nginx :80                 │ reverse proxy
└──┬────────────────┬───────┘
   │                │
   │ / *            │ /api/* + /admin/*
┌──▼─────────┐  ┌───▼──────────┐
│ Next.js    │  │ Django :8100 │ DRF + JWT
│ :3000      │  │              │
│ (App       │  │ • sales      │
│  Router)   │  │ • purchasing │
└────────────┘  │ • production │
                │ • ... 13 apps│
                └──┬───┬───┬───┘
                   │   │   │
        ┌──────────┘   │   └─────────┐
        │              │             │
   ┌────▼────┐   ┌─────▼───┐   ┌─────▼─────┐
   │Postgres │   │ Redis   │   │ R2/MinIO  │
   │(data)   │   │(cache + │   │(files,    │
   │         │   │ broker) │   │ PDFs)     │
   └─────────┘   └────┬────┘   └───────────┘
                     │
              ┌──────▼───────┐
              │ Celery       │
              │  worker      │
              │  beat (cron) │
              │  flower :5555│
              └──────────────┘
```

## Request lifecycle — typical API call

```
Browser
  → Next.js RSC or client fetch
  → axios (lib/api.ts) with JWT in Authorization header
  → Nginx /api/*
  → DRF view
    → permission check (JWT → User)
    → serializer validation
    → service layer (business logic)
    → ORM → PostgreSQL
    → response serialization
  ← JSON
← TanStack Query cache
← React component re-renders
```

## Async job lifecycle

```
DRF view enqueues: task.delay(args)
  → Redis (broker queue)
  → Celery worker picks up
  → executes task (may hit Postgres, R2/MinIO)
  → result → Redis (backend)
  → Flower displays status
```

## Deployment units

> **Estado:** planificado / entorno dev. Hoy todos los componentes corren como contenedores Docker en
> un único host (el dev server). **No hay producción desplegada.** La tabla describe la estrategia
> objetivo para cuando el proyecto pase a producción.

All components run as Docker containers on a single host. The actual scaling strategy is **vertical** (increase host resources) or **move individual services to the cloud** (R2 already in use for media) before considering any multi-node topology.

| Unit | Contenedor | Estrategia de escalado (v1) | Si presión sostenida |
|------|-----------|-----------------------------|----------------------|
| Next.js | Sí | Single instance | Subir RAM del host; los datos los pide el navegador (ADR-0223) |
| Django | Sí (Daphne, un solo proceso ASGI) | Separar la API en varios workers y dejar Daphne para WebSockets (pendiente de medir con carga) | Considerar Cloudflare en frente |
| Celery worker | Sí | Single contenedor con concurrencia configurable | Separar queues (sales / billing / heavy) |
| Celery beat | Sí | Singleton (no se replica por diseño) | — |
| Postgres | Sí | Single instance + tuning vía PgTune; revisar `CONN_MAX_AGE` bajo ASGI (la documentación de Django recomienda no usar conexiones persistentes ahí) | Migrar a managed (Supabase / Neon free tier) antes que replicación on-prem |
| Redis | Sí | Single instance, AOF persistence opcional | — |
| MinIO | Sí (local) | Single node; media de baja frecuencia delegada a Cloudflare R2 | R2 ya cubre HA de archivos críticos |

**What is NOT in scope for v1:** Postgres read replicas, Redis Sentinel/Cluster, Nginx load balancer, MinIO multi-node, autoscaling. See [observability.md#roadmap](../40-quality/observability.md#roadmap-cuando-deje-de-aplicar-pyme) for the conditions that trigger revisiting this.

## Trust boundaries

1. **Public internet → Nginx** — TLS termination, rate limit.
2. **Nginx → Django** — JWT required on `/api/*` except `/api/token/`.
3. **Django → Postgres** — connection pool, least-privilege user.
4. **Celery → same boundaries as Django** — shares credentials.
