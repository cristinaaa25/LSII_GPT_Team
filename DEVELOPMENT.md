# Development guide

How to set up, run, test and build ProTube locally. For the assignment rules see [README.md](./README.md), and for
the MVP spec see [REQUIREMENT.md](./REQUIREMENT.md).

## Repository layout

| Folder                   | What it is                                                                 |
|--------------------------|----------------------------------------------------------------------------|
| `backend/`               | Spring Boot 3.3 REST API (Java 21, Maven). Serves `/api/**` and `/media/**` |
| `frontend/`              | React 19 + TypeScript SPA (Vite)                                           |
| `tooling/videoGrabber/`  | Python script that downloads sample videos into the video store folder     |
| `resources/`             | Images for the docs and `video_list.txt` (input for the video grabber)     |
| `.run/`                  | Shared IntelliJ IDEA run configurations                                    |
| `prompts/`               | Approved AI prompts (see the "Usage of AI" section of the README)          |

## Prerequisites

* **Java 21** (JDK; CI uses Amazon Corretto 21).
* **Maven 3.9+**. The Maven wrapper (`mvnw`) is **not** committed; either use your local `mvn`, or generate the
  wrapper once inside `backend/` with `mvn -N wrapper:wrapper` (CI does the equivalent). The commands below use
  `mvn`; swap in `./mvnw` if you generated it.
* **Node.js 22** and npm (CI uses Node 22; the production Maven build downloads Node v22.12.0 on its own).
* **Python 3, `yt-dlp` and `ffmpeg`** — only if you need to generate the sample videos.

## 1. Generate the video store

The backend reads videos from a *store* folder: one `.mp4` / `.webp` / `.json` triple per video, produced by the
video grabber. Do this once before running the backend.

```bash
cd tooling/videoGrabber
pip install -r dependencies.txt
python3 main.py --store=/absolute/path/to/videos --id=10 --videos=../../resources/video_list.txt
```

* `--id` is your group id (used to pick the set of videos).
* `--recreate` wipes and regenerates an existing store folder (without it, the script exits if the folder exists).
* Use `python` instead of `python3` on Windows if that's how Python is installed.

## 2. Environment variables

| Variable                           | Needed for              | Description                                                                                      |
|------------------------------------|-------------------------|--------------------------------------------------------------------------------------------------|
| `ENV_PROTUBE_STORE_DIR`            | always                  | Absolute path of the video store folder. **End it with a path separator** (`/` or `\`) — it is used as a `file:` prefix to serve `/media/**`. |
| `ENV_PROTUBE_GOOGLE_CLIENT_ID`     | Google login (optional) | Google OAuth client id. Defaults to a dummy value: the app starts, Google rejects the login      |
| `ENV_PROTUBE_GOOGLE_CLIENT_SECRET` | Google login (optional) | Google OAuth client secret. Same dummy default                                                   |
| `ENV_PROTUBE_FRONTEND_URL`         | optional (`dev` only)   | Where the backend sends the browser after Google login. Defaults to `http://localhost:5173`      |
| `ENV_PROTUBE_DB_USER`              | `dev` and `prod`        | PostgreSQL database user                                                                         |
| `ENV_PROTUBE_DB_PASS`              | `dev` and `prod`        | PostgreSQL database password                                                                     |
| `ENV_PROTUBE_DB`                   | `dev` and `prod`        | PostgreSQL database name (see [Using PostgreSQL](#using-postgresql))                              |
| `ENV_PROTUBE_DB_HOST`              | optional (`localhost`)  | PostgreSQL database host (defaults to `localhost`)                                               |

Never commit real secrets. Set them in your shell, your OS, or your (local, uncommitted) IDE run configuration.

```bash
# Linux / macOS
export ENV_PROTUBE_STORE_DIR=/home/me/protube/videos/
```

```powershell
# Windows PowerShell (current session)
$env:ENV_PROTUBE_STORE_DIR = "D:\code\videos\"
```

### Google login (optional)

"Continue with Google" on `/login` and `/register` works only with a real OAuth client; without one everything
else works and the button ends in a Google error page.

1. In Google Cloud Console → *APIs & Services* → *Credentials*, create an **OAuth client ID** of type
   *Web application* and add this **Authorized redirect URI** (the backend runs on 8080 in Docker and in dev):
   ```
   http://localhost:8080/login/oauth2/code/google
   ```
   No JavaScript origins are needed: the whole flow runs through the backend.
2. Put the id and secret **only** in your local `.env` (git-ignored) or your local run configuration, never in
   code, tests, prompts, docs or commits:
   ```
   ENV_PROTUBE_GOOGLE_CLIENT_ID=<your client id>
   ENV_PROTUBE_GOOGLE_CLIENT_SECRET=<your client secret>
   ```
3. Restart the backend (`docker compose up -d` recreates the container with the new values).

Flow: `/oauth2/authorization/google` (backend) → Google → `/login/oauth2/code/google` (backend) → the backend
finds the user by Google id or creates one without password, and redirects to the SPA route
`/auth/callback#token=<our JWT>`. A Google email that already belongs to a password account is **not** linked
(local emails are not verified): the user lands on `/login?error=google_email_exists`. Tests never contact Google.

## 3. Development mode

In development the backend and frontend run as two separate processes:

```
Browser ──► Vite dev server (http://localhost:5173) ──fetch──► Spring Boot (http://localhost:8080/api, /media)
```

### Backend

```bash
cd backend
mvn spring-boot:run
```

* Starts on **http://localhost:8080** with the `dev` profile (active by default through the Maven `dev` profile).
* `dev` persists data in PostgreSQL (start it with `docker compose up -d db`) and validates the schema against Flyway migrations (`ddl-auto=validate`). Initial test data loading is controlled by `pro_tube.load_initial_data`: when `true` (default in `dev`), every `<id>.json` in the store folder is imported on startup with its comments and a placeholder author per channel/commenter. The import is idempotent (videos already imported, matched by store id, are skipped). Unit/slice tests use an in-memory database with PostgreSQL compatibility mode.
* From IntelliJ you can instead use the shared **ProtubeBackApplication** run configuration (`.run/`) — edit its
  environment variables to point to your own store folder.
* CORS is open for `/api/**` and `/auth/**`, so the Vite dev server can call the API directly (`Authorization` and `Retry-After` headers are exposed).

### Login rate limiting

`POST /api/auth/login` limits failed login attempts with an in-memory store configured in `backend/src/main/resources/application.properties`:

* `pro_tube.auth.login-rate-limit.max-attempts` (default `5`): failures per account and client IP. The account is the
  user, so failures by username and by email share one counter (an unknown identifier is counted on its own).
  A successful login resets it.
* `pro_tube.auth.login-rate-limit.ip-max-attempts` (default `50`): failures per client IP across all accounts, so one
  IP cannot spray guesses over many usernames. A successful login does not reset it.
* `pro_tube.auth.login-rate-limit.window-minutes` (default `15`): fixed window for both limits.

Each attempt is reserved before the password is checked, so concurrent requests cannot go over the limits.

> **Per-instance limitation:** The rate-limit counters live in memory inside each backend JVM process (with no external cache or database). In a multi-instance deployment without sticky sessions, each instance tracks attempts independently.

### API documentation (Swagger UI)

SpringDoc exposes interactive API documentation reachable without login (both locally in dev and in Docker at port 8080):

* **Swagger UI:** [http://localhost:8080/swagger-ui.html](http://localhost:8080/swagger-ui.html)
* **OpenAPI specification:** [http://localhost:8080/v3/api-docs](http://localhost:8080/v3/api-docs)

To test authenticated endpoints in Swagger UI, click the **Authorize** button at the top right and enter the JWT bearer token returned by `POST /api/auth/login`.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

* Starts on **http://localhost:5173** with hot reload (or use the **frontend [DEV]** IntelliJ run configuration).
* API and media URLs come from `frontend/.env.development`:
  ```
  VITE_API_DOMAIN=http://localhost:8080
  VITE_MEDIA_DOMAIN=http://localhost:8080
  ```
  and are read through `src/utils/Env.ts` (`API_BASE_URL = ${VITE_API_DOMAIN}/api`,
  `MEDIA_BASE_URL = ${VITE_MEDIA_DOMAIN}/media`). To override locally without touching the committed file, create
  `frontend/.env.development.local`.

## 4. Tests, lint and formatting

### Backend

```bash
cd backend
mvn clean verify                          # build + all tests
mvn test -Dtest=ClassName                 # one test class
mvn test -Dtest=ClassName#methodName      # one test method
mvn clean verify                          # tests + JaCoCo report → target/site/jacoco/index.html
```

### Frontend

```bash
cd frontend
npm run test                              # Jest + Testing Library, coverage → coverage/
npx jest path/to/File.test.tsx            # a single test file
npm run lint                              # ESLint
npm run lint-fix                          # ESLint with autofix
npm run format                            # Prettier
```

The MVP requires **more than 50% coverage** on both apps.

### CI

`.github/workflows/main.yml` runs on every PR and push to `develop` and `main`:

1. **Frontend (`Frontend`):** `npm ci` → `npm run lint` → `npm run build` → `npm run test` (with npm caching and coverage thresholds; uploads `frontend-coverage-report`).
2. **Backend (`Backend`):** `mvn clean verify` (with Maven caching and JaCoCo coverage thresholds; uploads `backend-coverage-report`).
3. **Docker (`Docker Build`):** `docker compose config` → `docker compose build` (validates containerized delivery and multi-stage Docker build).
4. **E2E (`E2E Tests`):** runs E2E test suite (NFR-02) when configured.

Before opening a PR, run the same steps locally so the pipeline stays green.

## 5. Production mode

In production the frontend is bundled **inside** the backend jar and everything is served by Spring Boot from a
single origin (http://localhost:8080). The Maven `prod` profile:

1. Downloads Node/npm into `backend/target/`, runs `npm install` and `npm run build:prod` in `frontend/`.
2. Copies `frontend/dist/` into the jar's `static/` folder.
3. Activates the Spring `prod` profile (`pro_tube.load_initial_data=false`, `ddl-auto=update`).

`frontend/.env.production` leaves `VITE_API_DOMAIN`/`VITE_MEDIA_DOMAIN` empty, so the built SPA calls the API with
relative URLs (`/api`, `/media`) on the same host.

### Run directly with Maven

```bash
cd backend
mvn -Pprod spring-boot:run
```

(IntelliJ: the shared **Production** run configuration does the same.)

### Build and run the jar

```bash
cd backend
mvn -Pprod clean package
java -jar target/protube-back-0.0.1-SNAPSHOT.jar
```

(IntelliJ: the **Create jar** run configuration runs `package` with the `prod` profile.) Remember that
`ENV_PROTUBE_STORE_DIR`, `ENV_PROTUBE_DB_USER`, and `ENV_PROTUBE_DB_PASS` must be set in the environment where the jar
runs.

To only preview the production frontend bundle, without the backend: `cd frontend && npm run build:prod && npm run preview`.

### Run with Docker Compose (NFR-03)

Starts the entire application (PostgreSQL and Spring Boot with bundled frontend) with a single command from the repository root:

1. Copy the environment file template:
   ```bash
   cp .env.example .env
   ```
   Adjust any values in `.env` if needed (e.g. `ENV_PROTUBE_STORE_DIR` pointing to your local videos directory).

2. Build and start all services:
   ```bash
   docker compose up --build
   ```

* **`db` service:** Runs PostgreSQL 16 on port `5432` with data persisted in a named volume (`postgres_data`). Includes an automated healthcheck via `pg_isready`.
* **`app` service:** Multi-stage build (`backend/Dockerfile`) that compiles the Spring Boot backend and bundles the React frontend using Maven `-Pprod`, running on Java 21 JRE. Waits until `db` is healthy before starting. Maps port `8080` to the host and mounts the video store directory as a volume (`/videos/`). It sets `PRO_TUBE_LOAD_INITIAL_DATA: "true"`, which overrides `pro_tube.load_initial_data=false` from the `prod` profile, so the video store is imported on startup (idempotently) and the catalog is not empty.
* Open **http://localhost:8080** in your browser.
* To stop all containers: `docker compose down`.

### Using PostgreSQL

The `prod` profile targets PostgreSQL (NFR-01 in [REQUIREMENT.md](./REQUIREMENT.md)). When running with Docker Compose, this is set up automatically.

For running PostgreSQL separately outside Docker Compose:
1. Start a PostgreSQL server (e.g. `docker run -d --name protube-db -p 5432:5432 -e POSTGRES_USER=root -e POSTGRES_PASSWORD=pwd -e POSTGRES_DB=protube postgres:16`).
2. Ensure `ENV_PROTUBE_DB_HOST` (e.g. `localhost`), `ENV_PROTUBE_DB` (e.g. `protube`), `ENV_PROTUBE_DB_USER` (e.g. `root`), and `ENV_PROTUBE_DB_PASS` (e.g. `pwd`) are set in your environment.

Both `dev` and `prod` profiles persist data directly in PostgreSQL (NFR-01 in [REQUIREMENT.md](./REQUIREMENT.md)). The schema is automatically managed with Flyway migrations (`src/main/resources/db/migration`), and Hibernate validates the schema (`ddl-auto=validate`).

To run PostgreSQL locally:

1. Start the PostgreSQL container with Docker Compose:
   ```bash
   docker compose up -d db
   ```
2. Set the required database environment variables:
   * `ENV_PROTUBE_DB` (e.g. `protube`)
   * `ENV_PROTUBE_DB_USER` (e.g. `postgres`)
   * `ENV_PROTUBE_DB_PASS` (e.g. your database password)
   * `ENV_PROTUBE_DB_HOST` (optional, defaults to `localhost`)

## 6. Workflow reminders

* Git flow: `main` (released, tagged) and `develop` (integration) are protected by a ruleset. Work in
  `task/<ticket>-name` or `feature/<name>` branched from an updated `develop`, and open the PR **into `develop`**.
  Only `release/*` and `hotfix/*` PRs target `main`. Branch table: `AGENTS.md` → Conventions.
* A PR needs 1 approval on its latest push, all Copilot review comments resolved and green CI; merge with squash
  and delete the branch.
* Use [conventional commits](https://www.conventionalcommits.org/en/v1.0.0/#summary) and reference the task.
* If AI generated part of a change, mark it in the commit message and reference the prompt from `prompts/` that was
  used (see [prompts/README.md](./prompts/README.md)).
* Setting up the GitHub repository: [docs/GITHUB_SETUP.md](./docs/GITHUB_SETUP.md).

## Troubleshooting

* **`Could not resolve placeholder 'ENV_PROTUBE_STORE_DIR'`** (or `ENV_PROTUBE_DB_USER`, ...): the variable isn't
  set in the environment of the process running the app. IDEs usually need a restart to pick up new OS-level
  variables.
* **Videos list loads but thumbnails/videos 404**: check that `ENV_PROTUBE_STORE_DIR` ends with a path separator and
  points to the folder containing the `.mp4`/`.webp` files.
* **Frontend can't reach the API in dev**: make sure the backend is running on port 8080, or adjust
  `VITE_API_DOMAIN` in `.env.development.local`.
* **Port already in use**: change `server.port` (backend) or run `npm run dev -- --port 5174` (frontend).

## 7. AI configuration

The team's AI setup is shared and versioned (NFR-06). Change it only through a PR.

| File / folder                         | Read by                    | Purpose                                              |
|---------------------------------------|----------------------------|------------------------------------------------------|
| `AGENTS.md`                           | all tools                  | Single source of truth: commands, conventions, DoD   |
| `backend/AGENTS.md`, `frontend/AGENTS.md` | all tools (nested)     | Rules loaded only when working in that folder        |
| `CLAUDE.md` (root, backend, frontend) | Claude Code                | One line: `@AGENTS.md`                               |
| `.agents/skills/<name>/SKILL.md`      | Antigravity (source)       | Reusable task playbooks                              |
| `.claude/skills/<name>/SKILL.md`      | Claude Code                | Wrappers pointing to `.agents/skills/`               |
| `.claude/agents/reviewer.md`          | Claude Code                | Read-only reviewer subagent                          |
| `.claude/settings.json`               | Claude Code                | Shared permissions (personal ones: `settings.local.json`) |
| `.github/copilot-instructions.md`     | Copilot (PR review)        | Review criteria                                      |
| `prompts/`                            | humans + all tools         | Approved prompts (NFR-07)                            |

Available skills: `create-rest-endpoint`, `create-react-component`, `save-ai-prompt`, `review-changes`,
`pr-description`. To add a skill, create `.agents/skills/<name>/SKILL.md` and a matching wrapper in
`.claude/skills/<name>/SKILL.md` with the same `name` and `description`.
