# ── Stage: Rust builder (PyO3 native extension) ──────
FROM rust:1.100-slim-bookworm AS rust-builder

WORKDIR /build

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3-dev \
    python3-pip \
    && rm -rf /var/lib/apt/lists/*

# Cache layer: Cargo dependency metadata
COPY rust_ext/Cargo.toml rust_ext/Cargo.lock* ./rust_ext/
COPY rust_ext/pyproject.toml ./rust_ext/
RUN mkdir -p rust_ext/src && touch rust_ext/src/lib.rs && \
    pip install maturin --no-cache-dir --break-system-packages && cd rust_ext && cargo fetch

# Build layer: actual source + compilation
COPY rust_ext/src ./rust_ext/src
RUN cd rust_ext && maturin build --release --out /build/wheels

# ── Target: production ───────────────────────────────────
FROM python:3.15-slim AS production

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

# Mitigación para "Illegal Instruction" (SIGILL / status -4) en hardware antiguo
ENV OPENBLAS_CORETYPE=GENERIC
ENV NPY_DISABLE_CPU_FEATURES="AVX512F AVX512_SKX AVX2 AVX F16C FMA3 SSE42 SSE41 SSE4A"
ENV PIP_NO_CACHE_DIR=1

# Instalamos dependencias de compilación adicionales para hardware antiguo
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
    gcc \
    g++ \
    make \
    cmake \
    autoconf \
    automake \
    libtool \
    pkg-config \
    curl \
    ca-certificates \
    zlib1g-dev \
    libjpeg-dev \
    libfreetype6-dev \
    libwebp-dev \
    libtiff5-dev \
    libffi-dev \
    libssl-dev \
    libpq-dev \
    postgresql-client \
    libpango-1.0-0 \
    libpangoft2-1.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Instalar dependencias Python
COPY requirements.txt .
RUN pip install --upgrade pip
RUN pip install -r requirements.txt

# Instalar extensión nativa Rust (PyO3)
COPY --from=rust-builder /build/wheels/*.whl /tmp/
RUN pip install /tmp/*.whl --no-cache-dir && rm /tmp/*.whl

# Crear usuario no root
RUN groupadd -g 1000 django && \
    useradd -u 1000 -g django -s /bin/bash -m django

# Copiar el resto del código
COPY . .
# media/ debe existir en la imagen: un volumen vacío hereda de aquí su dueño.
RUN mkdir -p /app/media && chown -R django:django /app

COPY entrypoint.sh /entrypoint.sh
RUN sed -i 's/\r$//' /entrypoint.sh && chmod 755 /entrypoint.sh

USER django

EXPOSE 8100

ENTRYPOINT ["/entrypoint.sh"]
CMD ["sh", "-c", "daphne -b 0.0.0.0 -p ${PORT:-8100} config.asgi:application"]

# ── Target: development ──────────────────────────────────
FROM python:3.15-slim AS development

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
# Mitigación para "Illegal Instruction" (SIGILL / status -4) en hardware antiguo
ENV OPENBLAS_CORETYPE=GENERIC
ENV NPY_DISABLE_CPU_FEATURES="AVX512F AVX512_SKX AVX2 AVX F16C FMA3 SSE42 SSE41 SSE4A"
ENV PIP_NO_CACHE_DIR=1

# Repetimos dependencias en el stage de desarrollo
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
    gcc \
    g++ \
    make \
    cmake \
    autoconf \
    automake \
    libtool \
    pkg-config \
    curl \
    ca-certificates \
    zlib1g-dev \
    libjpeg-dev \
    libfreetype6-dev \
    libwebp-dev \
    libtiff5-dev \
    libffi-dev \
    libssl-dev \
    libpq-dev \
    postgresql-client \
    libpango-1.0-0 \
    libpangoft2-1.0-0 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --upgrade pip
RUN pip install -r requirements.txt

# Instalar extensión nativa Rust (PyO3)
COPY --from=rust-builder /build/wheels/*.whl /tmp/
RUN pip install /tmp/*.whl --no-cache-dir && rm /tmp/*.whl

# Crear usuario no root en stage de desarrollo
RUN groupadd -g 1000 django && \
    useradd -u 1000 -g django -s /bin/bash -m django

# Copiar el resto del código
COPY . .
RUN chown -R django:django /app

COPY entrypoint.sh /entrypoint.sh
RUN sed -i 's/\r$//' /entrypoint.sh && chmod +x /entrypoint.sh

EXPOSE 8100

# USER django  # Comentado para evitar conflictos de permisos con volúmenes locales

ENTRYPOINT ["/entrypoint.sh"]
CMD ["sh", "-c", "daphne -b 0.0.0.0 -p ${PORT:-8100} config.asgi:application"]
