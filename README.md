[![Build and Deploy to GKE](https://github.com/AletheiaFact/aletheia/actions/workflows/gke.yml/badge.svg)](https://github.com/AletheiaFact/aletheia/actions/workflows/gke.yml)

<h1 align="center">Aletheia</h1>

<p align="center">Plataforma de análise de discursos de personalidades públicas e combate a Fake News.</p>

## Installation

- Fork this repo and clone it locally:

  ``` sh
  git clone https://github.com/AletheiaFact/aletheia
  cd aletheia
  ```

- Install the local CLI, then check it. The first run prints the install path and version; later runs print only the version. See the [CLI guide](docs/aletheia-cli.md) for flags and examples.

  ```sh
  ./aletheia
  aletheia
  ```

- Create your local config files and review them:

  ```sh
  cp config.example.yaml config.yaml
  cp config.seed.example.yaml config.seed.yaml
  cp migrate-mongo-config-example.ts migrate-mongo-config.ts
  ```

- Install and run. Everything runs in Docker, so Node and Yarn are not needed on your machine:

  ```sh
  aletheia install
  aletheia run
  ```

- Access <http://localhost:3000> in your browser. Code changes reload the app.

To run any other command in the app container:

```sh
docker compose run --rm app yarn migrate:status
```

If your user id (`id -u`) is not 1000, first set `DOCKER_USER=<uid>:<gid>` in `.env`. The `aletheia` command does this on its own.

#### Coming from an older setup?

Inside the container, `localhost` is the container itself. Update the addresses in your `config.yaml`, `config.seed.yaml` and `migrate-mongo-config.ts` to match the `env(...)` values in the example files. The same files then work in the container and on your machine.

### Run the app without the container

You need Node (see `.node-version`) and Yarn. Docker still runs the services. Run `aletheia install` once, as above. Then, instead of `aletheia run`:

```sh
aletheia up
yarn install
yarn dev
```

### Tools

The tools listen on this machine only. Start them with `COMPOSE_PROFILES=tools` in `.env`, then `aletheia up`. Add `,storybook` to include Storybook.

| Tool | Address | Profile |
| --- | --- | --- |
| Mailpit (emails sent by the stack) | <http://localhost:8025> | always on |
| mongo-express (MongoDB) | <http://localhost:8081> | `tools` |
| pgAdmin (Postgres) | <http://localhost:5050> | `tools` |
| Kratos Admin UI (users) | <http://localhost:4457> | `tools` |
| Storybook | <http://localhost:6006> | `storybook` |

The `tools` profile also starts the Postgres of the MongoDB to Postgres migration. pgAdmin already has it registered.

### Local domains with Traefik

Optional. If you run [Traefik](https://traefik.io) on your machine, the app and the tools can use HTTPS on `aletheia.local`. This repository does not start Traefik.

| Address | What it is |
| --- | --- |
| <https://aletheia.local> | App |
| <https://db.aletheia.local> | mongo-express |
| <https://pg.aletheia.local> | pgAdmin |
| <https://ory.aletheia.local> | Kratos Admin UI |
| <https://account.aletheia.local> | Ory account pages (recovery, settings) |
| <https://hydra.aletheia.local> | Hydra (OAuth of the MCP server, no page) |
| <https://mail.aletheia.local> | Mailpit |
| <https://s3.aletheia.local> | Uploaded files (no page) |
| <https://storybook.aletheia.local> | Storybook |

> None of the tools ask for a password, and Mailpit shows the password recovery codes. Traefik must listen on `127.0.0.1` only, as below. Otherwise anyone on your network can open the databases and take over the accounts. If you already have a Traefik, check its `ports` first.

#### 1. Create the certificate

In a folder outside this repository, with [mkcert](https://github.com/FiloSottile/mkcert):

```sh
mkcert -install
mkdir certs
mkcert -cert-file certs/local.pem -key-file certs/local-key.pem aletheia.local "*.aletheia.local"
```

If you already have a Traefik, add this certificate to it.

#### 2. Start Traefik

Skip this step if your Traefik has an entrypoint called `websecure` and uses a Docker network called `proxy`.

In the same folder, run `docker network create proxy` and create two files.

`compose.yaml`:

```yaml
services:
  traefik:
    image: traefik:v3
    restart: unless-stopped
    command:
      - --providers.docker.exposedByDefault=false
      - --providers.file.filename=/etc/traefik/tls.yaml
      - --entrypoints.websecure.address=:443
      # Node closes idle connections after 5 seconds. Close them first, or a
      # request may get "Bad Gateway".
      - --serversTransport.forwardingTimeouts.idleConnTimeout=4s
    ports:
      - "127.0.0.1:443:443"
    networks:
      - proxy
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro
      - ./certs:/certs:ro
      - ./tls.yaml:/etc/traefik/tls.yaml:ro
networks:
  proxy:
    external: true
```

`tls.yaml`:

```yaml
tls:
  certificates:
    - certFile: /certs/local.pem
      keyFile: /certs/local-key.pem
```

Then run `docker compose up -d` in that folder.

#### 3. Point the domains to your machine

Add this line to `/etc/hosts`:

```text
127.0.0.1  aletheia.local account.aletheia.local db.aletheia.local hydra.aletheia.local mail.aletheia.local ory.aletheia.local pg.aletheia.local s3.aletheia.local storybook.aletheia.local
```

#### 4. Turn it on

In `.env`:

```sh
COMPOSE_FILE=docker-compose.yaml:docker-compose.traefik.yaml
COMPOSE_PROFILES=tools
```

Then run `aletheia run` and open <https://aletheia.local>. Log in there, not on `localhost:3000`: Ory redirects to `aletheia.local` while this is on.

If you have a `docker-compose.override.yaml`, add it to the end of `COMPOSE_FILE`. Docker Compose stops loading it on its own once `COMPOSE_FILE` is set.

### FerretDB support

If you want to run FerretDB locally, use the following command:

```sh
docker compose up ferretdb postgres-documentdb
```

Then change the MongoDB connection string in your config.yaml with:

```yaml
   db:
     connection_uri: mongodb://ferretdb:ferretdb@localhost:27018
```

If the app runs in the container, use `ferretdb:27017` instead of `localhost:27018`.

### Configuration

#### Server

TBD

#### Platform

The Platform requires a configuration file that can be used to customize aspects of the site depending on your needs.

```
cp config/localConfig.example.ts config/localConfig.ts
```

## Development DB

- Run seeder:

  ``` sh
  aletheia seed
  ```

- Run the command below to update the users' affiliations:

  ``` sh
  ./node_modules/.bin/ts-node ./server/scripts/updateAllUsersAppAffiliation.ts
  ```

## Build to production

- The build step should be run as follow:

```
yarn build
```

## Configuring Ory

### Local environment

Execute the following command to start Ory Kratos using Docker Compose:

```sh
docker-compose up kratos kratos-migrate
```

To debug Ory, also start `kratos-selfservice-ui-node` (account pages) and `mailpit` (emails, <http://localhost:8025>).

#### 3. Verify the Ory Kratos Installation

After starting the service, you can verify that it's running by accessing the admin panel:

- Open your web browser and go to [http://localhost:4434/admin](http://localhost:4434/admin)
- You should see a `404 page not found` message, which indicates that the server is running but the requested endpoint does not exist.

#### 4. Configuration Setup

- Configuring YAML Files
Copy the Ory configurations from `config.example.yaml` to your `config.yaml` and `config.seed.yaml`:
- - Replace the values for `url`, `admin_url`, `admin_endpoint`, and `schema_id` with the appropriate values based on your setup in `config.example.yaml`.

- Configuring Environment Variables
Copy the Ory configurations from `.env.example` to your `.env` file:
- - Update the `NEXT_PUBLIC_ORY_SDK_URL` and `ORY_SDK_URL` variables as specified in the `.env.example` file.

#### 5. Seed the Database

Run the following command to seed the database with initial data:

```sh
aletheia seed
```

#### 6. Verify User Creation

Check if users were created successfully by accessing the identities page:

- Open [http://localhost:4434/admin/identities](http://localhost:4434/admin/identities) in your browser.

### Ory Cloud

#### Taking What You Need

- Create an account and a project on <https://console.ory.sh/login>.
- In Project settings, copy the SDK configuration URL and save it.
- On the same page, in API keys, create a new API key, copy it, and save it.
- Go to User Management in Identity Schema and click on Duplicate Identity Schema. Then, update the current schema to [IdentitySchema.JSON](https://github.com/AletheiaFact/aletheia/blob/stage/ory_config/identity.schema.json) and click Save after making the changes:
- Go to SDK Configuration url that you saved and add /schemas in the end of the url then copy the first id on the page and save it.
- If you want to check if it is the right id, at the same url paste after /schemas the /<schema_id> contaning the id that you just copied.

#### Making The Changes On Your Code

- First you gonna have to change the ``authentication_type:`` to ory on your config.yaml and config.seed.yaml.
- Now take SDK Configuration url and paste on ``url:`` in both pages config.yaml, config.seed.yaml and on ``ORY_SDK_URL=`` in your .env too.
- Now Paste the acess token that you saved on ``access_token:`` in your config.yaml and config.seed.yaml and on
``ORY_ACCESS_TOKEN=`` in your .env too.
- Do the same as above, but now with the Schema ID you saved, and paste it into ``schema_id`` and on ``ALETHEIA_SCHEMA_ID=`` in .env.

#### Setting up your own UI to make the right redirects

- Go to User Interface on Ory Console and rewrite these fields: Login UI with <http://localhost:3000/login> and Settings UI with <http://localhost:3000/profile>.

#### Enable your TOTP Authenticator App

- On ory console go into Two-Factor authentication section and enable TOTP Authenticator Apps, then save it.

## MongoDB Atlas Search

#### Creating indexes

- On mongoDB cloud go into Database > Your Cluster
- Once you select your cluster goes into the tab Search
- Here you can see all your created search indexes
- Click on CREATE INDEX button
- Select the Visual Editor configuration method and click in Next button
- Name your index, select the collection and click in Next button
- Create your own configurations by clicking on Refine Your Index
- Disable Dynamic Mapping and click in Add Field button in Fields Mapping
- Select your field name, disable dynamic mapping and click in Add Data Type button
- For personality search we select the name field
- For sentence search we select the content field
- For claim search we select the title and date field
- Select your data type and change the configs if you want to
- For claim title, personality name, and sentence content research, we select autocomplete data type, with 10 max grams and 3 min grams
- For claim date field, we select Date data type
- Add another data type if you want to click in the Add another data type icon
- Save your changes
- Review your new search index and click in Create Search Index button

#### Using Mongo DB Atlas

- Replace your ``connection_uri`` with your MongoDB atlas connection URI in config.yaml
- Bellow of ``connection_uri`` add ``atlas`` field with a true boolean

#### Feature Flag in Git Lab

- Create a GitLab account from the url: <https://gitlab.com> to be inserted into the project and have permission to access the closed tools
- Access Aletheia's GitLab account via the url: <https://gitlab.com/aletheiafact/aletheia>
- Click on the Deployments option
- Then click on the Feature Flag option
- Click on Configure, which is in front of the New Feature Flag button
- Appear the settings needed to be inserted into the .env e config.yaml
- The settings are the ``api url``, ``instance id`` and ``appName``
- The ``appName`` that should be inserted is: Local, you must pay attention to the capital letter which makes a difference here
- ``API URL``: URL where the client (application) connects to get a list of feature flags.
- ``Instance ID``: Unique token that authorizes the retrieval of the feature flags.
- ``Application name``: The name of the environment the application runs in (not the name of the application itself).
- Follow the example to put the variables in the right places.

#### Localstack (AWS)

```shell
docker-compose up -d localstack  # Run in detached mode
```

The `aletheia` bucket is created every time LocalStack starts.
