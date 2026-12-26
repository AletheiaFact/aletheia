# Development image for the `app` service in docker-compose.yaml. It has no
# source code: the repository is bind-mounted at /app. Production uses the
# Dockerfile at the repository root.
#
# Debian, not Alpine: node_modules lives in the bind mount and is shared with
# the host, so native packages must be the glibc builds.
FROM node:20.18.0-bookworm-slim AS development

# procps: `concurrently -k` (yarn dev) calls `ps` to stop its child processes.
# python3, make and g++: native packages without a prebuilt binary.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates g++ git make procps python3 \
    && rm -rf /var/lib/apt/lists/*

# Same version as "packageManager" in package.json. Readable by any user,
# because compose runs the container with the uid of the host user.
ENV COREPACK_HOME=/usr/local/share/corepack
RUN corepack enable \
    && corepack prepare yarn@3.6.3 --activate \
    && chmod -R a+rwX "$COREPACK_HOME"

# The host user may not exist in the image, so it has no home directory.
ENV HOME=/tmp

WORKDIR /app

CMD ["yarn", "dev"]
