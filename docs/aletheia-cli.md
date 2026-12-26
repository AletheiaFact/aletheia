# `aletheia` CLI

This is the CLI script that helps users to self host aletheia on their infrastructure.

## Install (WIP)

```sh
# WIP
curl https://get.aletheiafact.org | sh
```

## Local Install

You just need to exec this one time, then `aletheia` bin become available globally:
```sh
./aletheia
```

## Usage

```sh
aletheia -v
# aletheia 1.2.1

aletheia install
```

The first run links the [script](../aletheia) in `~/.local/bin` (or `~/bin`) and prints its path and version. Later runs print only the version. If that directory is missing from `PATH`, the first run warns you.

Requires Bash, Docker Compose, `curl`, `jq`, and `lsof`. Node and Yarn run in the `app` container. Configure `.env`, `config.yaml`, `config.seed.yaml`, and `migrate-mongo-config.ts` for your environment. `--install` creates `.env` and `config/localConfig.ts` from their examples if missing.

## Commands and flags

| Command | Aliases | Action |
| --- | --- | --- |
| No arguments | | Print the version. |
| `--version` | `-v`, `version` | Print the version and exit. |
| `--install` | `-i`, `install` | Start and wait for services; build the app image; run `yarn install`, `yarn migrate`, and `yarn seed` in the app container. Seed failure is nonfatal. Does not start the app. |
| `--run` | `-r`, `-s`, `--start`, `run`, `start` | Start services, then run the app container (`yarn dev`) in the foreground. Ctrl-C stops only the app. Does not wait for readiness. |
| `--up` | `-u`, `up` | Start services and wait for MongoDB, Kratos, Hydra, and LocalStack. Does not start the app. |
| `--seed` | `seed` | Start and wait for services, then run `yarn seed` in the app container. |
| `--down` | `-d`, `--stop`, `down`, `stop` | Stop the app and all Compose services, a `yarn dev` started on the host, and whatever uses ports 3000/6006. Keep images and data. |
| `--force` | `-f`, `force`, `--fresh`, `fresh` | Reset local data before `install` or `seed` only. See [Reset](#reset). |
| `--quiet` | `-q`, `quiet`, `--silent`, `silent` | Hide successful Docker/Yarn output; show the last 40 lines on failure. With `run`, start the app in the background. |
| `--help` | `-h` | Print help and exit. |

## Combined examples

```sh
aletheia -i -f -r       # Reset, install, then run in foreground
aletheia -i -r -q       # Install, then run in background
aletheia --seed -f -q   # Reset, migrate, and seed quietly
aletheia -u -q          # Start services and wait quietly
aletheia -d -q          # Stop quietly
```

`install` can combine with `run` and `force`; `seed` can combine with `force`. `quiet` works with any command. `up`, `down`, and `seed` cannot combine with other commands. `force` without `install` or `seed` is rejected. Flags can appear in any order, except `--help` and `--version` exit immediately.

With a background run, follow the log with `docker compose logs -f app` and stop it with `aletheia down`.

## Containers

The `app` container mounts the repository at `/app` and writes files as your user. `node_modules` is shared with your machine, so lint, tests and `yarn dev` also work outside the container on Linux.

The CLI passes your user id to the container. To call `docker compose` directly with a user id other than 1000, set `DOCKER_USER=<uid>:<gid>` in `.env`.

Services in a Compose profile stay off by default. To include them in `up`, `run` and `install`, set `COMPOSE_PROFILES` in `.env`:

| Profile | Services |
| --- | --- |
| `ferretdb` | FerretDB and its Postgres |
| `consent` | Ory sample consent screen, on port 3001 |
| `tools` | mongo-express, pgAdmin, Kratos Admin UI and Postgres |
| `postgres` | Only the Postgres of the MongoDB to Postgres migration |
| `storybook` | Storybook, on port 6006 |

## Reset

Both `--install --force` and `--seed --force` clear local MongoDB, Postgres/DocumentDB, and LocalStack data, remove Compose volumes, then migrate and seed. Force install also removes `dist`, `.next`, and Compose images before reinstalling packages. Force seed stops dev watchers and does not reinstall packages or start the app. Check `DATA_PATH` and `DATA_DIR` (environment or `.env`) before resetting; local configuration files remain.
