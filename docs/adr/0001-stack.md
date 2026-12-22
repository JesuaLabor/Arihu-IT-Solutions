# ADR 0001: Stack and topology for the Arihu IT Solutions website

- Status: Accepted
- Date: 2026-12-22
- Scope: the public website (forms, booking, AI chat) and the staff back-office. Runs locally with `docker compose` and is tested in CI. Production hosting is out of scope.

## Context

Arihu needs a public site that visitors can use, not just read: contact and quote forms, 30-minute consultation booking, and an AI chat assistant. Clients never log in. A few staff members handle leads and bookings. Traffic is small. The user picked the stack (Django + React) and local Docker hosting. Our aim is the fewest moving parts that still handle a double-booking race correctly and stream chat replies.

## Decisions

| # | Decision | Chosen | Alternative considered | Why |
|---|---|---|---|---|
| 1 | Backend | **Django 5.2 LTS + DRF**, Python 3.13 | FastAPI + SQLAlchemy | The user chose it. Admin, migrations, serializers and throttling come built in. LTS security fixes run to April 2028. |
| 2 | Frontend | **React 19 + Vite + TypeScript SPA** | Django templates + htmx | The user chose it. The chat stream and slot picker are interactive client UI, and the API client is typed. The cost is no SSR or prerender, which is out of scope. |
| 3 | Database | **PostgreSQL** in compose; SQLite only for `pytest` without Docker | SQLite everywhere | Postgres handles real concurrent writes for the booking race. Both engines support the partial unique index, so tests still enforce it. |
| 4 | Topology | **Single origin.** nginx serves the SPA build and proxies `/api/`, `/admin/` and `/static/` to Django | Separate origins with CORS | No CORS configuration, one URL, and nginx is also where SSE buffering gets switched off. |
| 5 | Back-office | **Django admin** | A custom React staff UI | Listing, filtering, searching and editing leads, bookings and availability needs almost no code. Only staff use it. |
| 6 | Public API auth | **None** (`authentication_classes=[]`, `AllowAny`), plus a throttle and a honeypot | Session auth with a CSRF token | Visitors have no login. CSRF protects authenticated sessions, and these endpoints have none. |
| 7 | Throttle store | **`DatabaseCache`** with DRF `ScopedRateThrottle` and `NUM_PROXIES=1` | Redis | It adds no new service and traffic is tiny. `LocMemCache` was rejected because it is per-process: each gunicorn worker would keep its own counts, so the real limit would be the configured limit times the worker count. Upgrade to Redis if throttle writes ever show up as DB load. |
| 8 | App server | **gunicorn `--worker-class gthread --threads 8`** (WSGI) | ASGI (uvicorn) with async views | An open chat stream ties up one thread, not a whole process, and the code stays sync Django. Concurrent streams are capped at workers × threads. Move to ASGI if that cap is reached. |
| 9 | Chat integration | **Server-side `anthropic` Python SDK** behind `POST /api/chat/`. The model comes from env `CHAT_MODEL` | The browser calls the model API directly, or a third-party chat widget | The key never leaves the backend. The server enforces input limits and the frozen system prompt. Nothing is stored. |
| 10 | Chat transport | **SSE over `fetch` POST**, sent as a `StreamingHttpResponse` from a DRF `APIView` | WebSocket (Django Channels) | SSE is plain HTTP and works with WSGI and nginx, and a one-way stream is all we need. Using an `APIView` instead of a plain Django view gives the chat endpoint the same throttle, the same CSRF exemption and the same 400/429 error shapes as the other endpoints. |

## Consequences

- The container entrypoint must run `migrate` and then `createcachetable` before starting gunicorn. Without the cache table, every throttled request fails. The Django test runner creates the table on its own.
- nginx requirements:
  - forward `Host $http_host`, so admin CSRF and `ALLOWED_HOSTS` see `localhost:8080`;
  - forward `X-Forwarded-For $proxy_add_x_forwarded_for`;
  - set `proxy_buffering off` on `/api/chat/`;
  - proxy `/static/` to Django, so whitenoise can serve the admin CSS. Vite emits its files to `/assets/`, so the two paths don't clash.
- Do not publish the backend port on the host. A client that reaches gunicorn directly could spoof `X-Forwarded-For` and get around the throttle. `NUM_PROXIES` must change if a load balancer is ever placed in front of nginx.
- In development, the Vite dev server proxies `/api`, `/admin` and `/static` to Django, so dev is single-origin too.
- Do not add Django `GZipMiddleware`. It buffers streaming responses.
- The API contract is in `docs/api.md`.
