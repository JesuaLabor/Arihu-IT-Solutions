# Build plan: tasks, shared contracts, standards

Inputs: `docs/requirements.md` (AC IDs), `docs/api.md` (the contract, authoritative), `docs/adr/0001-stack.md`.
Three devs build in parallel without seeing each other's work. Everything you need from another role is pinned below. If you need to change a pin or the API contract, stop and ask the coordinator; do not diverge silently.

## 1. File ownership (no two roles write the same file)

| Path | Owner |
|---|---|
| `backend/**`, except the rows below | backend-dev |
| `backend/Dockerfile`, `backend/entrypoint.sh`, `backend/.dockerignore` | devops |
| `backend/*/migrations/**`, plus `Meta.constraints` / `Meta.indexes` in `leads/models.py` and `bookings/models.py` | dba, **after** backend-dev hands off (backend-dev creates `0001_initial` first) |
| `backend/bookings/management/**` (`seed_availability`), `backend/bookings/tests/test_seed_availability.py` | dba |
| `frontend/**`, except the rows below | frontend-dev |
| `frontend/Dockerfile`, `frontend/nginx.conf`, `frontend/.dockerignore` | devops |
| `docker-compose.yml`, `.env.example`, `.gitignore` (the only one: no `frontend/.gitignore` or `backend/.gitignore`), `.github/**` | devops |
| `frontend/e2e/**` other than `smoke.spec.ts` | test-engineer (later) |
| `README.md` | tech-writer (later). Nobody edits it now; put setup notes in your handoff |
| `docs/**` | architect / tech-lead. Request changes through the coordinator |

## 2. Shared contracts (pinned)

**Versions:** Python 3.13 (`python:3.13-slim`), Django 5.2.x LTS (pin `Django==5.2.*` exact; unpinned installs 6.x), Node 26 LTS (`node:26-alpine`, CI `node-version: 26`), Postgres 17 (`postgres:17-alpine`), npm (commit `frontend/package-lock.json`; the image uses `npm ci`). The local system Python is 3.14, so for local pytest use: `cd backend && uv venv --python 3.13 .venv && uv pip install -r requirements.txt && . .venv/bin/activate` (a uv venv has no pip). CI on 3.13 is authoritative.

**Backend layout:** `backend/manage.py`; project module `config` (`config/settings.py`, `config/urls.py`, `config/wsgi.py`); `DJANGO_SETTINGS_MODULE=config.settings`; WSGI `config.wsgi:application`; apps `leads`, `bookings`, `chat` in `backend/<app>/`. Tests go in `backend/<app>/tests/test_*.py` (as packages, so dba can add files), with shared fixtures in `backend/conftest.py`.

**Dependencies (allow-list; anything else needs the coordinator's OK):**
- `backend/requirements.txt` (one file, exact `==` pins): Django, djangorestframework, psycopg[binary], gunicorn, whitenoise, anthropic, openai, pytest, pytest-django, ruff.
- `frontend/package.json` runtime: react, react-dom, react-router, @fontsource/montserrat, @fontsource/inter.
- `frontend/package.json` dev: whatever the Vite react-ts template adds, plus vitest, jsdom, @testing-library/react, @testing-library/user-event, @testing-library/jest-dom, @playwright/test, @axe-core/playwright.

**Settings and environment.** `settings.py` must import with **zero** env vars set and no network access, because pytest and the build-time `collectstatic` both run that way. Settings never read a `.env` file (no python-dotenv); compose injects the environment.

| Var | Default when unset | Compose value | Notes |
|---|---|---|---|
| `SECRET_KEY` | `dev-insecure-key` | from `.env` | `.env.example`: placeholder plus a comment on how to generate one |
| `DEBUG` | off | `0` | true only for `1`/`true` (case-insensitive) |
| `ALLOWED_HOSTS` | `localhost,127.0.0.1` | same | comma-separated |
| `POSTGRES_HOST` | empty → SQLite `backend/db.sqlite3` | `db` | Postgres is used when non-empty |
| `POSTGRES_PORT` / `POSTGRES_DB` / `POSTGRES_USER` | `5432` / `arihu` / `arihu` | same | the postgres image reads the same names |
| `POSTGRES_PASSWORD` | empty | from `.env` | `.env.example` must hold a non-empty placeholder (`change-me`), or postgres won't start |
| `EMAIL_HOST` | empty → console backend | `mailpit` unless `.env` sets it | SMTP backend when set |
| `EMAIL_HOST_USER` / `EMAIL_HOST_PASSWORD` | empty → no sign-in | from `.env` | |
| `EMAIL_PORT` | `587` with a user, else `1025` | from `.env` | `465` uses SSL; with a user, any other port must switch to TLS first |
| `DEFAULT_FROM_EMAIL` / `STAFF_EMAIL` | `no-reply@arihu.example` / `staff@arihu.example` | from `.env` | |
| `TIME_ZONE` | `Asia/Manila` | same | `USE_TZ = True` |
| `ANTHROPIC_API_KEY` | empty → chat 503 | empty in `.env.example` | backend only; the offline e2e relies on it being empty |
| `CHAT_MODEL` | empty (provider default; `claude-opus-5-6` for anthropic) | same | |
| `NUM_PROXIES` | `1` (int) | `1` | goes to `REST_FRAMEWORK["NUM_PROXIES"]` |

**DRF and static files:**
- DRF settings:
  - `DEFAULT_PARSER_CLASSES = [JSONParser]` and `DEFAULT_RENDERER_CLASSES = [JSONRenderer]`, so every error body is JSON.
  - Scoped throttle rates per api.md §1.
  - `CACHES` uses `DatabaseCache`.
- Static files:
  - `STATIC_URL = "/static/"` and `STATIC_ROOT = BASE_DIR / "staticfiles"`.
  - Whitenoise middleware goes directly after `SecurityMiddleware`.
  - Use the default (non-manifest) storage, so pytest needs no collectstatic.
  - No `GZipMiddleware`.

**Container runtime (backend):**
- `WORKDIR /app` holds the contents of `backend/`. Run as a non-root user.
- `collectstatic --noinput` runs at **build** time.
- The compose service is `backend`. It listens on `0.0.0.0:8000` and is **not** published to the host.
- `backend/entrypoint.sh` uses `set -e` and runs these steps in order:
  1. `python manage.py migrate --noinput`
  2. `python manage.py createcachetable`
  3. `python manage.py seed_availability`
  4. `exec gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers 2 --worker-class gthread --threads 8`
- Readiness/health URL: `GET /api/slots/`. Do not add a health endpoint.

**`seed_availability`:**
- Location: `bookings/management/commands/seed_availability.py`. It takes no arguments.
- It creates the defaults (Mon–Fri 09:00–17:00) **only when no AvailabilityRule exists**, using get_or_create. This way it is safe to run twice, and rules staff edit or delete in the admin survive a container restart.

**Frontend build and dev:**
- `npm run build` writes `frontend/dist` (`index.html`, `/assets/*`, `/favicon.svg`).
- The SPA owns every path except `/api/`, `/admin` and `/static/`. Nothing may be placed under those three.
- The Vite dev server runs on 5173 and proxies `/api`, `/admin` and `/static` to `http://localhost:8000`. Leave `changeOrigin` unset, so admin CSRF sees the browser's host.
- Backend in dev: `DEBUG=1 python manage.py runserver 8000`.

**nginx** (`frontend/nginx.conf`, the `web` container):
- Listens on 80; compose publishes `8080:80`. Serves files from `/usr/share/nginx/html`.
- `/api/`, `/admin` and `/static/` go to `http://backend:8000` with these headers:
  - `proxy_set_header Host $http_host` (not `$host`, or admin CSRF returns 403)
  - `X-Forwarded-For $proxy_add_x_forwarded_for`
  - `X-Forwarded-Proto $scheme`
- `/api/chat/` adds `proxy_buffering off` and `proxy_read_timeout 120s`.
- Never gzip `text/event-stream`.
- SPA fallback: `try_files $uri $uri/ /index.html`, placed after the proxy locations.

**Compose:**
- Services and images:
  - `db`: `postgres:17-alpine`, named volume `pgdata`, `pg_isready` healthcheck.
  - `backend`: built from `./backend`. Healthcheck is a Python urllib GET of `http://localhost:8000/api/slots/`. `depends_on` db `service_healthy`.
  - `web`: built from `./frontend`, `8080:80`. `depends_on` backend `service_healthy`.
  - `mailpit`: `axllent/mailpit`, publishes `8025:8025`. SMTP 1025 stays internal.
- `env_file: .env` (required) on `backend` only; `db` gets just its three `POSTGRES_*` values. The README and CI both run `cp .env.example .env` first, and `.env.example` must work as-is.
- `.dockerignore` files:
  - `frontend/.dockerignore` lists only `node_modules dist playwright-report test-results`. Keep `e2e/` and the configs in the build context, because `tsc -b` needs them.
  - `backend/.dockerignore` lists `.venv __pycache__ db.sqlite3 staticfiles .pytest_cache .ruff_cache`.

**URLs:** site http://localhost:8080 · admin http://localhost:8080/admin/ · Mailpit http://localhost:8025.

**npm scripts** (exact names):
- `dev` = `vite`
- `build` = `tsc -b && vite build`
- `lint` = `oxlint` (the current Vite react-ts template ships oxlint; config in `.oxlintrc.json`)
- `typecheck` = `tsc -b`
- `test` = `TZ=UTC vitest run` (never watch mode; the TZ pin makes time assertions match the UTC CI runners)
- `e2e` = `playwright test`

**Tests:**
- Vitest: `environment: "jsdom"`, `include: ["src/**/*.test.{ts,tsx}"]`. Unit tests sit next to the code as `*.test.ts(x)`.
- Playwright: `frontend/playwright.config.ts`, with `testDir: "e2e"`, `baseURL: process.env.E2E_BASE_URL ?? "http://localhost:8080"`, `timezoneId: "Asia/Manila"`, a Chromium project only and no `webServer`. E2E specs are `frontend/e2e/*.spec.ts`.
- pytest: run with `cd backend && pytest`, configured in `backend/pyproject.toml`. The Anthropic SDK is always mocked.

**E2E throttle budget:**
- All e2e traffic comes from one IP, and the throttle counts persist in Postgres. So each run makes at most 2 real inquiry POSTs, 1 real booking POST and a few real chat POSTs. Mock everything else with `page.route`.
- Reset between local runs: `docker compose exec backend python manage.py shell -c "from django.core.cache import cache; cache.clear()"`, never `docker compose down -v`: it also deletes the owner's projects and pictures.

**Copy sources:**
- Tabulation packages, what each includes, and the 5 add-ons go verbatim into **both** `frontend/src/content.ts` and `backend/chat/prompt.py`. Source: `/home/jesua/Documents/My Personal Project/Tabulation_Management_System/ARIHU Tabulation Solutions — Pricing Packages.docx`. Extract it with `unzip -p "<docx>" word/document.xml | sed -e 's/<\/w:p>/\n/g' -e 's/<[^>]*>//g'`. **Do not copy its contact block** (phone, email, Facebook). Contact details stay `TODO` (AC-PAGE-4).
- Logo: the polygons only, from `/home/jesua/Documents/My Company/Arihu IT Solutions/arihu_it_solutions_logo.svg`. Brand guide: `.../Arihu IT Solutions/1_arihu_it_solutions_brand_guidelines.pdf.pdf` (Figure 1).

## 3. Tasks (in order within each role). HIGH = touches a public API, schema, auth or secrets

| ID | Owner | Task | Main files | ACs | Risk |
|---|---|---|---|---|---|
| BE-1 | backend-dev | Scaffold: project, settings per §2, DRF/throttle/cache config, URL routes, ruff/pytest config, autouse cache-clear fixture | `manage.py`, `config/*`, `requirements.txt`, `pyproject.toml`, `conftest.py` | INQ-10, INQ-12, CHAT-12, NFR-SEC-1/2, NFR-RUN-2 | HIGH |
| BE-2 | backend-dev | Leads: Inquiry model + `0001_initial`, admin, serializer and view per api.md §3–4, honeypot, staff email on commit, tests | `leads/**` | INQ-1…13 (server), ADM-1, ADM-2, NFR-PRIV-1/3 | HIGH |
| BE-3 | backend-dev | Bookings models + `0001_initial` with all api.md §8 constraints, `slots.py` (`candidate_slots(now)`, `available_slots(now)`), `GET /api/slots/`, admin (start shown in Manila, rule CRUD), tests (rules created in fixtures) | `bookings/**` | BOOK-1, BOOK-2, BOOK-9, ADM-3/4/5 | HIGH |
| BE-4 | backend-dev | `POST /api/bookings/` per api.md §6: 400 vs 409, atomic insert, honeypot, visitor and staff emails in Asia/Manila, tests (including a patched-IntegrityError race) | `bookings/**` | BOOK-5…8, BOOK-10/11/12, NFR-PRIV-1 | HIGH |
| BE-5 | backend-dev | Chat: frozen `prompt.py` (at least 512 tokens so caching applies; no dates or IDs), view per api.md §7 and the plan's chat section, tests with a mocked SDK. Check that `betas`, `fallbacks` and `output_config` exist in the pinned SDK version, because mocks won't catch a wrong signature | `chat/**` | CHAT-3/4/5/6/7/8/9/10/11, NFR-PRIV-3, NFR-PERF-2 | HIGH |
| FE-1 | frontend-dev | Scaffold: Vite react-ts template (delete its `.gitignore` and demo files), strict tsconfig covering `src`, `e2e` and configs, eslint ignoring `dist`/`playwright-report`/`test-results`, `vite.config.ts` (proxy + vitest), `playwright.config.ts` + `e2e/smoke.spec.ts` (home renders, axe passes, no POSTs), fonts, brand tokens in `styles.css` | `frontend/*` config, `src/main.tsx`, `src/styles.css` | BRAND-1, BRAND-2, NFR-PRIV-4, NFR-RUN-3 | |
| FE-2 | frontend-dev | Shell: `content.ts`, `Logo.tsx` + `public/favicon.svg` (polygons only), Header, Footer, router (every route + NotFound), per-page `<title>`/`<meta>` | `src/App.tsx`, `src/components/{Header,Footer,Logo}.tsx`, `src/pages/NotFound.tsx` | PAGE-1/7/8, BRAND-3/4/5, A11Y-2/4/6 | |
| FE-3 | frontend-dev | Pages Home, Services (tabulation packages + add-ons, "Request a demo" → `/book?topic=tabulation_demo`), About, Privacy | `src/pages/*` | PAGE-2/3/4/6, NFR-RUN-4, NFR-PRIV-2 | |
| FE-4 | frontend-dev | `api.ts`: typed client per api.md (§3 keys as union types, §2 error handling, §7 SSE parser), plus a Vitest test that splits frames at arbitrary chunk boundaries | `src/api.ts`, `src/api.test.ts` | CHAT-2, CHAT-5 (client), CHAT-11, INQ-12 | |
| FE-5 | frontend-dev | InquiryForm + Contact tabs: validation that mirrors the serializer, honeypot hidden from keyboard and AT, inline and `aria-live` errors, loading/error/429 states, RTL tests | `src/components/InquiryForm.tsx`, `src/pages/Contact.tsx` | PAGE-5, INQ-1…7, INQ-9, INQ-11, A11Y-1/3 | |
| FE-6 | frontend-dev | SlotPicker + Book: slots grouped by day in the browser time zone (with a label), empty/loading/error states, details form, 409 → message + refetch with input kept, confirmation, `?topic` preselect, RTL tests | `src/components/SlotPicker.tsx`, `src/pages/Book.tsx` | PAGE-5, BOOK-3…8, BOOK-12, BOOK-13 | |
| FE-7 | frontend-dev | ChatWidget on every page: keyboard open/close and focus management, streaming into `aria-live`, 503 offline message linking `/contact`, 429, error frame, abort on close, RTL tests | `src/components/ChatWidget.tsx` | CHAT-1/2/5/6/7/9, A11Y-2/3 | |
| OPS-1 | devops | Backend image + entrypoint per §2 | `backend/Dockerfile`, `backend/entrypoint.sh`, `backend/.dockerignore` | NFR-RUN-1, NFR-PERF-1 | |
| OPS-2 | devops | Web image (node build → nginx stable alpine) + nginx.conf per §2 | `frontend/Dockerfile`, `frontend/nginx.conf`, `frontend/.dockerignore` | NFR-SEC-4, NFR-PERF-1/2, PAGE-7, INQ-7 (XFF) | HIGH |
| OPS-3 | devops | Compose, `.env.example`, root `.gitignore` (covering `.env`, `.venv`, `__pycache__`, `db.sqlite3`, `staticfiles/`, `node_modules`, `dist`, `playwright-report`, `test-results`, tool caches) | `docker-compose.yml`, `.env.example`, `.gitignore` | NFR-RUN-1, NFR-SEC-1/2, CHAT-6 | HIGH |
| OPS-4 | devops | CI on push and PR. Job `backend` runs the BE DoD commands. Job `frontend` runs the FE DoD commands. Job `e2e` (needs both) does `cp .env.example .env`, `docker compose up -d --build --wait`, `npm ci`, `npx playwright install --with-deps chromium`, `npm run e2e`; on failure it dumps compose logs and uploads the report; it always runs `down -v` | `.github/workflows/ci.yml` | NFR-RUN-2/3 | |
| DBA-1 | dba | Review both `0001_initial` against api.md §8 (partial unique, index, checks, unique rule) and fix in place by regenerating 0001 (greenfield, no data). Confirm `sqlmigrate` shows `WHERE status = 'confirmed'` | `*/migrations/*`, model `Meta` | BOOK-8, BOOK-9, ADM-6 | HIGH |
| DBA-2 | dba | `seed_availability` per §2, plus a test (run twice → 5 rules; a deleted rule is not recreated while others exist) | `bookings/management/**`, `bookings/tests/test_seed_availability.py` | ADM-6, BOOK-2 | |
| INT-1 | devops | Compose smoke after all of the above (checks in §5). Failures go back to the file owner | none | NFR-RUN-1, NFR-SEC-2, CHAT-6, ADM-7, INQ-7 | |

## 4. Execution order

1. **Group A, in parallel:** backend-dev BE-1→BE-5 · frontend-dev FE-1→FE-2→FE-3/FE-4→FE-5→FE-6→FE-7 · devops OPS-1…OPS-4 (any order).
2. **Group B:** dba DBA-1, DBA-2 once backend-dev hands off. This can overlap the end of Group A for FE and OPS.
3. **Group C:** devops INT-1 after A and B.
4. Then the plan's steps 5–8: test-engineer (e2e within the §2 throttle budget), qa-lead, the reviewers, the fix loop, tech-writer.

## 5. Standards and Definition of Done

**Everyone:**
- Work on branch `feat/website`. Commit messages follow Conventional Commits (`feat(bookings): ...`).
- **No commits or pushes without the user's go-ahead**; the coordinator commits.
- Comments only for a non-obvious why. A shortcut gets `# shortcut: <limit>, <when to upgrade>` (`//` in TS).
- No PII or message content in logs. No dependency beyond the §2 allow-list.

**Python:**
- `backend/pyproject.toml` contains:
  ```toml
  [tool.ruff]
  line-length = 100
  target-version = "py313"
  extend-exclude = ["*/migrations/*"]
  [tool.ruff.lint]
  select = ["E", "F", "I", "B", "UP", "DJ"]
  [tool.pytest.ini_options]
  DJANGO_SETTINGS_MODULE = "config.settings"
  ```
- Type hints on functions. pytest-django function tests, with `parametrize` for rule tables.

**TypeScript:**
- Strict tsconfig and the eslint flat config from the Vite template.
- No `any` (`@typescript-eslint/no-explicit-any` is an error). No CSS framework. Colours only through the brand CSS variables.
- RTL tests query by role or label.

**DoD:** code written, the commands below pass, every AC ID in your tasks is listed in your handoff with how it was checked, and setup notes are in the handoff for tech-writer. Review comes later.

- **backend-dev / dba:**
  ```
  cd backend && ruff check . && ruff format --check . && python manage.py makemigrations --check --dry-run && pytest
  ```
  dba also runs `python manage.py migrate && python manage.py seed_availability && python manage.py seed_availability`, which must leave 5 rules.
- **frontend-dev:**
  ```
  cd frontend && npm ci && npm run lint && npm run typecheck && npm test && npm run build && npx playwright test --list
  ```
- **devops (Group A):** `docker compose config -q` passes. `ci.yml` parses (actionlint if available, otherwise a YAML load). `sh -n backend/entrypoint.sh` passes. Images can't be built until BE and FE exist; that is expected.
- **devops (INT-1)**, after `cp .env.example .env && docker compose up -d --build --wait`:
  - `/` returns 200 HTML.
  - `/api/slots/` returns 200 with a non-empty array.
  - `/static/admin/css/base.css` returns 200.
  - `/admin/` returns 302 to the login page.
  - `POST /api/chat/` with a valid body returns 503.
  - `-H 'Host: evil.example'` returns 400.
  - Mailpit at :8025 returns 200.
  - `curl localhost:8000` fails, because the port isn't published.
  - 6 inquiry POSTs: the 6th returns 429.
  - Then clear the cache (§2) and run `cd frontend && npm run e2e`.
  - After `docker compose restart backend`, the rule count is unchanged.

## 6. Risks

- **Contract drift** between the serializers and `api.ts`. Both sides build only from api.md. A mismatch found at INT-1 gets fixed in the code, not the contract, unless the architect agrees.
- **The real chat path is untested** until someone sets a key: mocks and the offline e2e never call Anthropic. BE-5 must check the SDK signatures, and the coordinator's manual step 3 in the plan covers streaming and caching.
- **Prices are duplicated** in `content.ts` and `prompt.py`. Both copy verbatim from the docx; qa-lead diffs them.
- **Throttle by IP:** e2e reruns get 429 (mitigated by the §2 budget and reset). Several visitors behind one school or LGU NAT share a limit (requirements open question 4).
- **The `SECRET_KEY` default is insecure.** That is acceptable for local Docker only. The security reviewer should confirm `.env.example` says to replace it before any real hosting.
- **Capacity:** 2 workers × 8 threads = 16 concurrent requests including open chat streams (ADR 8: move to ASGI if that is reached).
- **Python on dev machines is 3.14** while the image uses 3.13. Use the `uv` venv; CI is authoritative.
