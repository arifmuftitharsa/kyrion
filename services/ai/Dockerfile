# syntax=docker/dockerfile:1
# Dockerfile services/ai (asisten dan indexer). Satu image; paket dipilih lewat command.
# Image dasar: 3.14.11-slim-trixie, digest daftar manifest (amd64 dan arm64),
# diambil 2026-12-18 lewat `docker buildx imagetools inspect`.
# Basis glibc karena watchdog tidak punya wheel musllinux.
ARG PYTHON_IMAGE=python:3.14-slim-trixie@sha256:03d49e06b761277805c529646a538515c22d7b1e2240fc62b704b0e027a2ae2e

# Tahap build: venv tanpa pip; pip milik image dasar memasang ke venv itu.
FROM ${PYTHON_IMAGE} AS build
WORKDIR /build
COPY requirements.lock ./
RUN python -m venv --without-pip /opt/venv \
 && pip --python /opt/venv/bin/python install --require-hashes --only-binary=:all: --no-cache-dir -r requirements.lock

# Tahap runtime: tanpa pip, berjalan sebagai UID 10001.
FROM ${PYTHON_IMAGE} AS runtime
# Jalur ensurepip ditanyakan ke Python. /usr/local/bin/pip adalah symlink buatan image dasar
# yang tidak ikut terhapus oleh pip uninstall.
RUN groupadd --gid 10001 kyrion \
 && useradd --no-log-init --uid 10001 --gid 10001 --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin kyrion \
 && python -m pip uninstall --yes pip \
 && rm -f /usr/local/bin/pip \
 && ensurepip_dir="$(python -c 'import ensurepip, os; print(os.path.dirname(ensurepip.__file__))')" \
 && rm -rf "$ensurepip_dir"
WORKDIR /app
COPY --from=build /opt/venv /opt/venv
# --chmod: berkas tetap terbaca UID 10001 walau izin di mesin build ketat.
COPY --chmod=0755 kyrion_asisten/ ./kyrion_asisten/
COPY --chmod=0755 kyrion_indexer/ ./kyrion_indexer/
ENV PATH=/opt/venv/bin:${PATH} \
    PYTHONPATH=/app \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    HOME=/tmp
# Bytecode dibuat saat build karena rootfs hanya-baca saat jalan.
RUN python -m compileall -q /app
USER 10001:10001
EXPOSE 8000
ENTRYPOINT ["python", "-m"]
CMD ["kyrion_asisten"]
