import type { NextConfig } from "next";
import { execSync } from "child_process";
import packageJson from "./package.json";

function getVersion(): string {
  // En dev (Docker, sin .git) evitamos el spawn de `git describe` en cada carga
  // de next.config — se lanza un shell que falla y sólo aporta latencia.
  if (process.env.NODE_ENV === "development") {
    return packageJson.version;
  }
  try {
    const tag = execSync("git describe --tags --abbrev=0", {
      encoding: "utf-8",
      cwd: process.cwd(),
    }).trim();
    return tag.replace(/^v/, "");
  } catch {
    return packageJson.version;
  }
}

// Git hash: Vercel inyecta VERCEL_GIT_COMMIT_SHA; en Docker se puede pasar GIT_HASH como ARG/ENV
const gitHash =
  (process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GIT_HASH ?? "unknown").slice(0, 7);

// Hostname del backend para next/image — se configura por entorno
// Se deriva de NEXT_PUBLIC_API_URL que debe setearse al construir el frontend
const backendHostname =
  process.env.NEXT_PUBLIC_API_URL
    ? new URL(process.env.NEXT_PUBLIC_API_URL).hostname
    : "erpgrafico-production.up.railway.app";

// Hostname del bucket R2 para imágenes de productos
const r2Hostname = process.env.AWS_S3_CUSTOM_DOMAIN ?? "pub-a723d7beee0f4252b2707f783af03a80.r2.dev";

// Dominio de media pública (p. ej. media.imprentapyp.com): cuelga del mismo dominio que la API (erp.imprentapyp.com).
// Se deriva de NEXT_PUBLIC_API_URL porque next/image fija sus hosts al construir y la imagen se construye en CI.
const apiHost = process.env.NEXT_PUBLIC_API_URL ? new URL(process.env.NEXT_PUBLIC_API_URL).hostname : "";
const apiLabels = apiHost.split(".");
const siblingDomain =
  apiLabels.length >= 3 && !/^\d+(\.\d+){3}$/.test(apiHost) ? apiLabels.slice(1).join(".") : null;

// Hostnames adicionales derivados de la API URL para entornos de desarrollo
// Si la API URL es http://dev.imprentapyp.com/api, el hostname es dev.imprentapyp.com
// Esto cubre tanto http como https para development environments
const devHostnames = process.env.NEXT_PUBLIC_API_URL
  ? [
      { protocol: "http" as const, hostname: apiHost },
      { protocol: "https" as const, hostname: apiHost },
    ]
  : [];

// Si el hostname comienza con "dev.", también permitimos el dominio padre
// ej: dev.imprentapyp.com -> **.imprentapyp.com para subdominios
const devSiblingDomain = apiHost.startsWith("dev.") ? apiHost.replace("dev.", "") : null;

const nextConfig: NextConfig = {
  // standalone solo para Docker/self-hosted — Vercel gestiona el output por su cuenta
  output: process.env.VERCEL ? undefined : "standalone",
  // ALLOWED_DEV_ORIGINS (coma): hosts extra para el servidor de desarrollo en Oracle (dev.<dominio>).
  allowedDevOrigins: [
    "192.168.1.86",
    "192.168.1.195",
    "localhost",
    "127.0.0.1",
    ...(process.env.ALLOWED_DEV_ORIGINS ?? "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  ],
  env: {
    NEXT_PUBLIC_APP_VERSION: getVersion(),
    NEXT_PUBLIC_GIT_HASH: gitHash,
    NEXT_PUBLIC_BUILD_DATE: new Date().toISOString(),
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    // Dev de Oracle (docker-compose.oracle-dev.yml) y staging (images.yml): con Access, el optimizador no
    // tiene sesión. En imágenes de Docker es un argumento de build, no una variable de runtime.
    unoptimized: process.env.NEXT_IMAGE_UNOPTIMIZED === "1",
    remotePatterns: [
      {
        protocol: "https",
        hostname: backendHostname,
      },
      {
        protocol: "http",
        hostname: "localhost",
      },
      {
        protocol: "http",
        hostname: "backend",
      },
      {
        protocol: "https",
        hostname: r2Hostname,
      },
      ...devHostnames,
      ...(siblingDomain ? [{ protocol: "https" as const, hostname: `**.${siblingDomain}` }] : []),
      ...(devSiblingDomain ? [{ protocol: "https" as const, hostname: `**.${devSiblingDomain}` }] : []),
    ],
  },
  experimental: {
    // Dev en discos lentos (VM de Oracle: ~66 MB/s, 2 vCPU): la caché persistente de Turbopack llega a
    // 3,5 GB y tras cada cambio escribe 10-13 s y compacta 10-33 s, compitiendo con la compilación.
    // NEXT_DEV_FS_CACHE=0 la apaga (solo en ese servidor, ver remote-dev-server.md §12). Por defecto sigue activa.
    turbopackFileSystemCacheForDev: process.env.NEXT_DEV_FS_CACHE !== "0",
    // Dev: reduce el grafo de módulos por ruta en Turbopack. El dev server remoto
    // (192.168.1.86) tiene techo de memoria — ver remote-dev-server.md §OOM.
    // (lucide-react y date-fns ya vienen en los defaults de Next.)
    optimizePackageImports: [
      "radix-ui",
      "@tanstack/react-table",
      "react-day-picker",
      "framer-motion",
      "@dnd-kit/core",
      "@dnd-kit/sortable",
      "@nivo/bar",
      "@nivo/line",
      "@nivo/pie",
      "@nivo/radar",
      "@nivo/funnel",
    ],
  },
  devIndicators: {
  },
};

// Sentry: solo se aplica si SENTRY_DSN + SENTRY_ORG + SENTRY_PROJECT están definidos.
// Sin esas vars (caso por defecto) el wrap es no-op y no requiere la dependencia.
async function applySentry(config: NextConfig): Promise<NextConfig> {
  if (
    process.env.NODE_ENV === "development" ||
    !process.env.SENTRY_DSN ||
    !process.env.SENTRY_ORG ||
    !process.env.SENTRY_PROJECT
  ) {
    return config;
  }
  try {
    const { withSentryConfig } = await import("@sentry/nextjs/config");
    return withSentryConfig(config, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      silent: true,
      widenClientFileUpload: true,
      bundleSizeOptimizations: { excludeDebugStatements: true },
    });
  } catch {
    return config;
  }
}

export default applySentry(nextConfig);

