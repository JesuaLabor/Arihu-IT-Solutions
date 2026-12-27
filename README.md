# Arihu IT Solutions website

Public website for Arihu IT Solutions: marketing pages, contact and quote forms, 30-minute consultation booking, and an AI chat assistant. Staff manage inquiries, bookings and availability in the Django admin.

**Stack:** Django 5.2 + Django REST Framework (Python 3.13), React 19 + Vite + TypeScript, PostgreSQL 17 (SQLite for local dev), nginx, Docker Compose. The chat runs on Claude, Gemini, Grok, DeepSeek, OpenAI or any OpenAI-compatible provider.

## Quick start (Docker)

Prerequisite: Docker with the Compose plugin.

1. Copy the env file:
   ```sh
   cp .env.example .env
   ```
2. Edit `.env`. Set `SECRET_KEY` and `POSTGRES_PASSWORD`. Generate a key with:
   ```sh
   python -c "import secrets; print(secrets.token_urlsafe(50))"
   ```
3. Build and start (waits until healthy):
   ```sh
   docker compose up --build -d --wait
   ```
4. Create a staff user:
   ```sh
   docker compose exec backend python manage.py createsuperuser
   ```

| What | URL |
|------|-----|
| Site | http://localhost:8080 |
| Admin | http://localhost:8080/admin/ |
| Mailpit (catches all outgoing email) | http://localhost:8025 |

Ports are bound to `127.0.0.1` only.

Stop (keeps your data):

```sh
docker compose down
```

Reset. **This deletes everything you entered**: messages, bookings, projects and their pictures.

```sh
docker compose down -v
```

Changed `.env`? Run `docker compose up -d` again. Changed code or copy? Add `--build`.

## AI chat: choosing a provider

Pick one provider in `.env` with `CHAT_PROVIDER`. You only need that provider's key.

| Provider | `CHAT_PROVIDER` | Key variable | Default model | Get a key |
|----------|-----------------|--------------|---------------|-----------|
| Claude (default) | `anthropic` | `ANTHROPIC_API_KEY` | `claude-opus-5-6` (low effort) | https://console.anthropic.com |
| Google Gemini | `gemini` | `GEMINI_API_KEY` | `gemini-flash-latest` | https://aistudio.google.com/apikey |
| xAI Grok | `grok` | `XAI_API_KEY` | `grok-4.7-latest` | https://console.x.ai |
| DeepSeek | `deepseek` | `DEEPSEEK_API_KEY` | `deepseek-flash` | https://platform.deepseek.com/api_keys |
| OpenAI (ChatGPT) | `openai` | `OPENAI_API_KEY` | `gpt-6-luna` (low effort) | https://platform.openai.com/api-keys |
| Other OpenAI-compatible | `openai_compatible` | `CHAT_API_KEY` | none | your provider |

Copy one snippet into `.env` and fill in the key. Each `.env` variable should appear only once: replace the existing `CHAT_PROVIDER` and `CHAT_MODEL` lines, don't add a second copy. An empty `CHAT_MODEL` uses the provider's default; a leftover Claude model name sent to any other provider makes the chat fail.

```sh
# Claude (set CHAT_MODEL=claude-haiku-5-5 for a much cheaper model)
CHAT_PROVIDER=anthropic
ANTHROPIC_API_KEY=
CHAT_MODEL=
```

```sh
# Google Gemini
CHAT_PROVIDER=gemini
GEMINI_API_KEY=
CHAT_MODEL=
```

```sh
# xAI Grok
CHAT_PROVIDER=grok
XAI_API_KEY=
CHAT_MODEL=
```

```sh
# DeepSeek
CHAT_PROVIDER=deepseek
DEEPSEEK_API_KEY=
CHAT_MODEL=
```

```sh
# OpenAI (ChatGPT)
CHAT_PROVIDER=openai
OPENAI_API_KEY=
CHAT_MODEL=
```

For `openai_compatible`, set `CHAT_BASE_URL`, `CHAT_MODEL` and `CHAT_API_KEY`. All three are required. Use an `https://` URL and never put a key or password in the URL itself; the key belongs in `CHAT_API_KEY`.

Apply the change:

```sh
docker compose up -d --build backend
```

Notes:

- `CHAT_MODEL` overrides the default model. `gemini-flash-latest`, `grok-4.7-latest` and `deepseek-flash` are aliases that move to newer models over time. Set an exact model ID in `CHAT_MODEL` for predictable cost and behavior.
  - Gemini models: https://ai.google.dev/gemini-api/docs/models (integration: https://ai.google.dev/gemini-api/docs/openai)
  - Grok models: https://docs.x.ai/developers/models (integration: https://docs.x.ai/api/integrations)
  - DeepSeek models: https://api-docs.deepseek.com/quick_start/pricing
  - OpenAI models: https://developers.openai.com/api/docs/models
- Prompt caching and the refusal fallback work with Claude only. With other providers, a content-filter stop still shows the polite refusal message.
- Without a key for the chosen provider, the widget shows an offline message (the API answers 503). An unknown `CHAT_PROVIDER` does the same, and the rest of the site is unaffected.
- Arihu does not store chats; the provider may keep them under its own policy.
- A `CHAT_MODEL` override must support the preset's reasoning effort (`low` for `gemini` and `openai`, `none` for `deepseek`).
- Keep keys only in `.env`, which git ignores. Never paste them anywhere else.
- Privacy: your chat provider receives visitors' messages. DeepSeek says it processes and stores personal data in China. Update the Privacy page TODO in `frontend/src/content.ts` to name the provider you use (Philippine Data Privacy Act).

## Staff guide (Django admin)

Sign in at `/admin/`. Times are shown in Asia/Manila.

- **Inquiries.** Every contact and quote form lands here, newest first. Filter by status, kind or service. Search by name, email or company. Change the status (New, In progress, Closed) straight from the list.
- **Bookings.** View each consultation (start, name, email, topic, status). To cancel, set the status to Cancelled and save. This frees the slot for new bookings.
- **Availability rules.** Each rule is a weekday (0 = Monday ... 6 = Sunday) plus a start and end time in Manila time. Visitors see 30-minute slots, up to 14 days ahead.
  - Defaults are Mon-Fri 09:00-17:00. They are seeded at startup only when no rules exist.
  - If you delete all rules, the defaults come back on the next backend restart.
- **Projects.** What you add here shows on the `/projects` page.
  - Click "Add project" and fill in the title, kind of work, a short summary, one picture and a line that says what the picture shows. Client, year and link are optional.
  - Every project also gets its own page at `/projects/<name>`; "View on site" opens it. Its address is made from the first title and stays the same if you rename the project, so shared links keep working.
  - "The story (optional)" has three boxes for that page: the problem, what we built, the result. Empty boxes do not show.
  - "Ask for something like this" on that page opens the quote form. The inquiry list and the staff email show which project it came from.
  - "Show on the website" is ticked by default. Untick it to hide a project without deleting it.
  - Lower "Order" numbers come first, and the first project gets the large spot. With the same number, the newest comes first. You can change the order, and hide a project, straight from the list.
  - Wide pictures work best: the page shows the middle part in a 16:10 frame, and tall or square pictures whole. Give a logo its own background.
  - Pictures: JPG, PNG or WebP, up to 15 MB and 60 megapixels. They are shrunk for the web, and hidden photo data such as the location is removed.
  - Name a client or show people only with their permission; for anyone under 18, a parent's.
  - Hiding a project takes it off the page, but its picture can still be opened by its address. Delete the project to remove both.
- **Holidays are not blocked automatically.** Cancel affected bookings, or edit the rules, by hand.

## Editing content

| File | What it holds |
|------|---------------|
| `frontend/src/content.ts` | All page copy: contact details, services, prices, About, privacy notice, chat greeting |
| `frontend/src/scoring.ts` | The sample pageant in the judging demo: candidates, criteria and scores |
| `backend/chat/prompt.py` | What the chat assistant knows about the company |

Keep the two in sync. After editing, rebuild: `docker compose up --build -d --wait`.

Draft text is marked `TODO`. Visitors never see a value that still starts with `TODO` (or its label); it appears once you fill it in. `npm run dev` shows these values highlighted. List what is left:

```sh
grep -rn TODO frontend/src/content.ts backend/chat/prompt.py
```

Fill these before launch:

- Contact details: phone, email, address, Facebook page.
- Tagline, hero headline, and the "why us" items.
- The four IT services (scope) in `content.ts` and `prompt.py`.
- About page: founded year, city, team, history.
- Privacy notice: data protection officer contact and retention period.
- Response-time promises on the contact page, and whether the consultation is "free".

### Pictures

The wall sign and the five service objects in `frontend/src/assets/` are 3D renders built from the official logo shapes. Their scenes are in `art/`. To change one, edit the scene and run `art/render.sh` (needs Blender 5.3; the script lists the rest).

## Local development without Docker

Backend (Python 3.13; uv venv shown because the system Python may be newer):

```sh
cd backend
uv venv --python 3.13 .venv && uv pip install -r requirements.txt && . .venv/bin/activate
python manage.py migrate
python manage.py createcachetable
python manage.py seed_availability
DEBUG=1 python manage.py runserver 8000
```

With no `POSTGRES_HOST` set, the backend uses SQLite (`backend/db.sqlite3`). Without `EMAIL_HOST`, emails print to the console. Config comes from environment variables; the backend does not read `.env` by itself.

Frontend, in a second terminal:

```sh
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173. Vite proxies `/api`, `/admin`, `/static` and `/media` to `localhost:8000`. Use Node 26 (as CI does).

## Tests and CI

Backend (from `backend/`, venv active):

```sh
pytest
ruff check .
ruff format --check .
```

Frontend (from `frontend/`):

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

End-to-end tests run against the Docker stack, so start it first:

```sh
docker compose up --build -d --wait
cd frontend
npx playwright install chromium
npm run e2e
```

`real-posts.spec.ts` sends test messages, books a free time and empties the Mailpit inbox. To leave your own data alone, run everything except that file:

```sh
npx playwright test mocked motion pages projects sign smoke
```

Set `E2E_BASE_URL` and `E2E_MAILPIT_URL` to test another copy (defaults `http://localhost:8080` and `http://localhost:8025/api/v1`).

Throttle counts persist in the database. Reset them between runs:

```sh
docker compose exec backend python manage.py shell -c "from django.core.cache import cache; cache.clear()"
```

nginx also limits POSTs per IP: contact/quote and booking forms 2 per minute after a burst of 4, other API POSTs 10 per minute. If you get a 429 on back-to-back runs, wait two minutes (and clear the throttle cache as above).

**CI** (`.github/workflows/ci.yml`, on every push and pull request):

- backend: `ruff check`, `ruff format --check`, `manage.py check`, `makemigrations --check --dry-run`, `pytest`.
- frontend: `npm ci`, lint, typecheck, test, build.
- e2e: builds the compose stack with `.env.example`, runs Playwright, uploads a report on failure.

## Project layout

```
backend/    Django project: config/ (settings), leads/ (inquiries), bookings/ (slots), projects/ (finished work), chat/ (AI assistant)
frontend/   React app: src/content.ts (copy), e2e/ (Playwright), nginx.conf (proxy, limits, headers)
art/        3D scenes for the sign and the service pictures
docs/       requirements.md, api.md, tasks.md, adr/
docker-compose.yml   db, backend, web (nginx), mailpit
.env.example         config template
```

Docs:

- [Requirements](docs/requirements.md)
- [API reference](docs/api.md)
- [Stack decisions (ADR 0001)](docs/adr/0001-stack.md)
- [Build tasks and dev notes](docs/tasks.md)

## Before real hosting

This setup is for local Docker. Before you put it on the internet:

- [ ] Set a unique `SECRET_KEY`. Settings fall back to an insecure dev key when it is empty.
- [ ] Serve over HTTPS. Add HSTS, secure cookies and `CSRF_TRUSTED_ORIGINS` (not set in `settings.py` yet). If HTTPS ends in front of nginx, make `nginx.conf` pass on that proxy's `X-Forwarded-Proto`, or link previews point to `http://`. Set `ALLOWED_HOSTS` to your domain; without it, link previews are missing too.
- [ ] Set `NUM_PROXIES` to the real number of proxies in front of Django. nginx counts as one. A wrong value lets visitors dodge or hit the throttle.
- [ ] Configure real SMTP with `EMAIL_HOST` (and `EMAIL_PORT`). In compose it points to Mailpit, and with no `EMAIL_HOST` emails only print to logs. Set real `DEFAULT_FROM_EMAIL` and `STAFF_EMAIL`.
- [ ] If another proxy or load balancer sits in front of nginx, pass on the visitor's real address (`real_ip` in `nginx.conf`). The limits count per address, so otherwise all visitors share one.
- [ ] Set a memory limit on the backend container (about 1.5 GB), so several large picture uploads at once cannot use up the server's memory.
- [ ] Use a Redis cache so throttling is atomic. The database cache can lose updates under load.
- [ ] Check a project link in the Facebook Sharing Debugger once the site is online.
- [ ] Set a spend limit with your chat provider (for example, the Anthropic workspace).
- [ ] Restrict `/admin/` (IP allowlist or 2FA).
- [ ] Back up both Docker volumes: `pgdata` (messages, bookings, projects) and `media` (project pictures).
- [ ] Booking confirmation can be abused, since anyone can book with any email. Consider pending-until-confirmed bookings.
- [ ] Remove dev tools (Mailpit, test dependencies) from the production images.
- [ ] Pin base images by digest.
- [ ] Have counsel review the privacy notice against the Philippine Data Privacy Act.
