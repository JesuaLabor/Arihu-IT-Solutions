# API contract

Both sides build against this contract: the backend serializers and views, and `frontend/src/api.ts`. Change this file before you change either side. For the reasoning behind it, see `docs/adr/0001-stack.md`.

## 1. Conventions

- **Origin:** same origin. Every path starts with `/api/` and needs its trailing slash. Without the slash, Django cannot redirect a POST.
- **Requests:** JSON only.
  - Clients send `Content-Type: application/json` (UTF-8).
  - The backend sets `DEFAULT_PARSER_CLASSES = ["rest_framework.parsers.JSONParser"]`, so form-encoded and multipart bodies get a 415.
- **Auth:** none. There are no cookies and no CSRF token. Every view sets `authentication_classes = []` and `permission_classes = [AllowAny]`.
- **Throttle:** DRF `ScopedRateThrottle`. It uses the client IP from `X-Forwarded-For`, with `NUM_PROXIES = 1`.

  | Scope | Limit |
  |---|---|
  | `inquiries` | 5/hour |
  | `bookings` | 5/hour |
  | `chat` | 30/hour |

  `GET /api/slots/` and `GET /api/projects/` have no throttle. A request counts toward the limit even if it then fails validation.
- **Field handling:**
  - Unknown fields are ignored.
  - Read-only fields (`id`, `status`, `created_at`) are ignored if a client sends them.
  - Strings are trimmed (the DRF default). A required string that is blank after trimming gets a 400.
  - To leave an optional string empty, omit it or send `""`. Sending `null` gets a 400.
- **Datetimes:** UTC, formatted exactly as `YYYY-MM-DDTHH:MM:SSZ` with no fractional seconds, for example `2026-12-28T01:00:00Z`.
  - The backend formats them explicitly with `dt.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")`.
  - Do not use DRF's `DateTimeField` for output. It renders in `TIME_ZONE` and would produce `+08:00`.

## 2. Errors

| Status | Body | When |
|---|---|---|
| 400 | `{"<field>": ["msg", ...]}`. Cross-field errors use `{"non_field_errors": ["msg"]}` | Validation failed (DRF default) |
| 400 | `{"detail": "JSON parse error - ..."}` | The body is malformed JSON |
| 405 | `{"detail": "..."}` | Wrong method |
| 409 | `{"detail": "..."}` | Slot already booked (bookings only) |
| 415 | `{"detail": "..."}` | The body is not JSON |
| 429 | `{"detail": "Request was throttled. Expected available in N seconds."}`, plus a `Retry-After: N` header | Throttled (DRF default). nginx also rate-limits POSTs per IP at the edge (inquiries and bookings 2/min after a burst of 4; other /api POSTs 10/min, burst 10; chat max 2 open streams; admin login 5/min); those 429s have an HTML body and no `Retry-After`, so clients must branch on the status code, not the body. |
| 503 | `{"detail": "..."}` | Chat is not configured (chat only) |
| 502/504 | Possibly an HTML page from nginx | The backend is down |

Frontend handling:
- On a 400 with field keys, show each `body[field][0]` inline next to its field.
- Show `detail` as a general message.
- Do not assume a 5xx response has a JSON body.

## 3. Shared choice keys

The labels below are defaults. The frontend's copy lives in `src/content.ts`, and the admin labels come from the backend `TextChoices`.

**Service keys** (`Inquiry.service`):

| Key | Label |
|---|---|
| `managed_it` | Managed IT services |
| `cloud` | Cloud and infrastructure |
| `software` | Custom software development |
| `cybersecurity` | Cybersecurity |
| `tabulation` | Tabulation Solutions |
| `other` | Other |

**Budget keys** (₱, quote only; `Inquiry.budget`):

| Key | Label |
|---|---|
| `under_50k` | Under ₱50,000 |
| `50k_200k` | ₱50,000 to ₱200,000 |
| `200k_500k` | ₱200,000 to ₱500,000 |
| `over_500k` | Over ₱500,000 |
| `not_sure` | Not sure yet |

Some budget keys start with a digit, so the Python member names must differ from the keys, for example `B50K_200K = "50k_200k", "..."`.

**Booking topic keys** (`Booking.topic`): all six service keys, plus:

| Key | Label |
|---|---|
| `tabulation_demo` | Tabulation Solutions demo |

The "Request a demo" call to action opens `/book?topic=tabulation_demo`.

**Package keys** (tabulation quote only; `Inquiry.package`): `basic`, `standard`, `premium`.

**Meeting keys** (`Booking.meeting`): `phone` (Phone call), `video` (Video call).

## 4. `POST /api/inquiries/`

Throttle scope: `inquiries`.

| Field | Type | Req. | Rules |
|---|---|---|---|
| `kind` | string | yes | `"contact"` or `"quote"` |
| `name` | string | yes | 1 to 100 characters |
| `email` | string | yes | A valid email address, at most 254 characters |
| `phone` | string | no | At most 30 characters, no format check |
| `company` | string | no | At most 150 characters (a company, school, barangay or LGU) |
| `service` | string | no | A service key, or `""` |
| `budget` | string | no | A budget key, or `""`. Allowed only when `kind` is `"quote"`. A non-empty budget with `"contact"` gets 400 `{"budget": ["Budget is only allowed for quote requests."]}` |
| `package` | string | no | A package key, or `""`. Event details, see below |
| `event_date` | string | see below | `YYYY-MM-DD`, today or later in Asia/Manila. Not `""`: leave it out |
| `venue` | string | no | At most 200 characters |
| `contestants`, `judges`, `rounds` | string | no | At most 30 characters each. Free text, so `"10 to 15"` is valid |
| `message` | string | see below | 1 to 5000 characters |
| `project` | string | no | Slug of a published project, or `""`. An unknown, hidden or malformed slug is ignored, never an error, so a stale link cannot block a message |
| `consent` | boolean | yes | Must be `true`. Otherwise 400 `{"consent": ["You must agree to the privacy notice."]}` |
| `website` | string | no | Honeypot. The frontend always sends `""` |

Event details (`package` to `rounds`) belong to a tabulation quote: `kind` is `"quote"` and `service` is `"tabulation"`.
- For a tabulation quote, `event_date` is required (400 `{"event_date": ["Please choose the event date."]}`) and `message` is optional.
- For anything else, `message` is required, and each non-empty event detail gets 400 `["Event details are only allowed for tabulation quotes."]`.

Processing order:
1. Throttle.
2. Honeypot check.
3. Validation.
4. Save with `status = "new"`.
5. Register the staff email with `transaction.on_commit`.
6. Return 201.

Responses:
- **201** `{"id": 17}`.
- **201** `{"id": 0}` if `website` is non-empty after trimming. This check runs before validation. Nothing is saved and no email is sent. The frontend must not rely on the `id` value.
- **400**: field errors.
- **429**: throttled.

Example request:
```json
{"kind": "quote", "name": "Ana Cruz", "email": "ana@example.ph", "phone": "", "company": "Brgy. San Isidro",
 "service": "tabulation", "package": "standard", "event_date": "2027-02-14", "venue": "Municipal gym",
 "contestants": "10 to 15", "judges": "5", "rounds": "3", "message": "", "consent": true, "website": ""}
```

## 5. `GET /api/slots/`

There are no query parameters and no throttle.

- **200** `[{"start": "2026-12-28T01:00:00Z"}, {"start": "2026-12-28T01:30:00Z"}]`. The list is sorted ascending and has no duplicates. `[]` is a valid response.

How slots are built:
- **Constants:** `SLOT_MINUTES = 30`, `WINDOW_DAYS = 14` and `NOTICE_HOURS = 24`.
- **Closed days:** a date with a `ClosedDay` row, in Asia/Manila, has no candidate slots.
- **Rule times:** `AvailabilityRule` times are wall-clock times in `TIME_ZONE` (Asia/Manila, UTC+8, no DST).
- **Weekday numbering:** `weekday` follows Python's `date.weekday()`, where 0 is Monday and 6 is Sunday. This is not Django's `__week_day` lookup, which numbers Sunday as 1.
- **Candidate slots:** for each local date in the window, and each rule whose weekday matches that date:
  1. Start a slot at `start_time`.
  2. Add a slot every 30 minutes, as long as `slot + 30 min <= end_time`.
  3. Convert each slot to UTC.
  4. Keep it only if `now + 24 hours <= start < now + 14 days`.
  5. If rules overlap, remove duplicate slots.
- **Available slots** are the candidate slots minus the `start` of every Booking with `status = "confirmed"`.
- **Example:** a Mon–Fri 09:00–17:00 rule gives 16 slots per weekday. They run from 09:00 Manila (`01:00:00Z`) to 16:30 Manila (`08:30:00Z`).
- **Code:** put this in one module (`bookings/slots.py`) with two functions, `candidate_slots(now)` and `available_slots(now)`. Both endpoints use them, and passing `now` in makes them testable.

## 6. `POST /api/bookings/`

Throttle scope: `bookings`.

| Field | Type | Req. | Rules |
|---|---|---|---|
| `start` | string | yes | Must exactly match a `start` string from `/api/slots/` (format in section 1) |
| `name` | string | yes | 1 to 100 characters |
| `email` | string | yes | A valid email address, at most 254 characters |
| `meeting` | string | yes | A meeting key |
| `phone` | string | for `"phone"` | At most 30 characters. Empty with `meeting` `"phone"` gets 400 `{"phone": ["Please enter a phone number, so we can call you."]}` |
| `company` | string | no | At most 150 characters |
| `topic` | string | yes | A booking topic key |
| `notes` | string | no | At most 2000 characters |
| `consent` | boolean | yes | Must be `true` (same message as for inquiries) |
| `website` | string | no | Honeypot. The frontend always sends `""` |

Processing order:
1. Throttle.
2. Honeypot check.
3. Field validation.
4. Check `start`:
   - If it is not a candidate slot, return **400** `{"start": ["This time is not available. Please pick another slot."]}`. That covers a malformed value, a time off the 30-minute grid, a time outside rule hours, a closed day, a time less than 24 hours away, and a time beyond the window.
   - If it is a candidate slot but a confirmed booking already exists, return **409** `{"detail": "This slot was just booked. Please pick another time."}`.
5. Insert inside `transaction.atomic()`. An `IntegrityError` on `uniq_confirmed_booking_start` returns the same **409**.
6. Send the emails, after the commit. Not in `on_commit`: the response has to say if the confirmation went out.
7. Return 201.

Responses:
- **201** `{"id": 42, "start": "2026-12-28T01:00:00Z", "emailed": true}`. `emailed` is `false` when the booking is saved but the mail server did not take the visitor's confirmation. The page then asks the visitor to note the time.
- **201** `{"id": 0, "start": "<start as sent>", "emailed": true}` if the honeypot is filled. This check runs before validation and nothing is saved.
- **400**, **409**, **429**.

Frontend handling of a 409: say the slot was just taken, fetch `/api/slots/` again, and keep the details the visitor typed.

Emails (inquiries too):
- A booking sends a confirmation to the visitor and an alert to `STAFF_EMAIL`. The time is shown in Asia/Manila, and the zone is named.
- The confirmation says how the meeting will happen and that a reply changes or cancels it. Its reply address is `STAFF_EMAIL`. It holds no text typed by the visitor, so nobody can use it to send their own words to someone else.
- Staff alerts have the visitor's address as the reply address.
- If sending fails, log it without PII. The response stays 201. The record is already saved, and a 500 here would only make the visitor retry and get a 409.

## 7. `POST /api/chat/`

Throttle scope: `chat`. This is a DRF `APIView` that returns a `StreamingHttpResponse`.

Request headers: send `Content-Type: application/json`. Do **not** send `Accept: text/event-stream` on its own. DRF content negotiation runs first and would return a 406. Leave `Accept` out (fetch then sends `*/*`).

```json
{"messages": [{"role": "user", "content": "Do you do pageant tabulation?"}]}
```

Validation rules. A violation returns 400 `{"messages": ["<reason>"]}`, and the model is not called:
- `messages` is an array of 1 to 10 items.
- Each item is an object with `role` and `content`. Other keys are dropped, because the server rebuilds each message from those two keys only.
- `role` is `"user"` or `"assistant"`.
- `content` is a string, non-empty after trimming. It may be at most **1000** characters for `user` and at most **5000** for `assistant` (a reply is capped at 1024 tokens, about 4000 characters). After dropping leading assistant messages, the whole conversation may be at most **12000** characters in total; otherwise 400 `{"messages": ["The conversation may be at most 12000 characters."]}`. The frontend trims the oldest turns so it stays under this total.
- Upstream client: `timeout=60`, `max_retries=1`. If the model refuses after some text was already streamed, the refusal message is prefixed with a blank line.
- The last item must have role `"user"`.
- Validate in one place, for example `validate_messages`, rather than with a nested serializer. That keeps the error body flat.
- After validation, the server quietly drops any assistant messages at the start of the list before calling the model, so the model always receives a conversation that starts with a user turn. This is not a 400.

What the frontend sends:
- At most the last 10 messages, trimmed from the oldest until the total content is at most 12000 characters.
- Never the UI-only greeting, the offline notice, or error text.

Processing order:
1. Throttle (429).
2. Validation (400).
3. If the selected provider's key (section 7.1) is unset or empty, return **503** `{"detail": "Chat is unavailable right now. Please use the contact form."}`.
4. Otherwise return **200** and stream.

200 response headers:
- `Content-Type: text/event-stream`
- `Cache-Control: no-cache`
- `X-Accel-Buffering: no`

SSE frames. Each frame ends with a blank line:

```
data: "Yes, we offer"\n\n
data: " pageant tabulation."\n\n
event: done\ndata: {}\n\n
```

- **Text delta:** `data: <JSON string>\n\n`. It has no `event:` line. The payload is produced with `json.dumps` (ASCII-escaped), so newlines, quotes and `₱` are safe on the wire.
- **Finish:** `event: done\ndata: {}\n\n`.
- **Error:** `event: error\ndata: {"detail": "Chat is unavailable right now. Please use the contact form."}\n\n`. The text is generic. The real error class and request ID are logged, and message content is never logged.
- **Ending a stream:**
  - Exactly one terminal frame is sent, `done` or `error`, and then the stream closes.
  - If the stream closes without a terminal frame, the frontend treats it as an error.
- **Upstream (SDK) failures** happen after the 200 headers are sent. So they always arrive as `event: error`, never as an HTTP status.
- **Refusal:** the text "I can't help with that. Please use the contact form." arrives as ordinary `data:` frames, followed by `done`. The frontend does not handle it differently from any other reply.

Frontend parsing:
1. If `!res.ok`, or the content type does not start with `text/event-stream`, read the body as JSON (`{detail}` or `{messages}`). Do not call `getReader()` in that case.
2. Otherwise, read the body with `res.body.getReader()` and decode with `TextDecoder` using `{stream: true}`.
3. Buffer the text across chunks and split frames on `\n\n`.
4. In each frame, read the `event:` and `data:` lines, then `JSON.parse` the data.
5. If the widget closes, abort with `AbortController`. When the client disconnects, the server closes the upstream stream.

### 7.1 Provider configuration (server-side only)

| `CHAT_PROVIDER` | Key env var | Base URL | Default `CHAT_MODEL` | SDK |
|---|---|---|---|---|
| `anthropic` (default) | `ANTHROPIC_API_KEY` | Anthropic API | `claude-opus-5-6` | `anthropic` (Messages API, streaming, prompt caching, refusal fallback, effort low) |
| `gemini` | `GEMINI_API_KEY` | `https://generativelanguage.googleapis.com/v1beta/openai/` | `gemini-flash-latest` | `openai` (Chat Completions, `stream=True`) |
| `grok` | `XAI_API_KEY` | `https://api.x.ai/v1` | `grok-4.7-latest` | `openai` |
| `deepseek` | `DEEPSEEK_API_KEY` | `https://api.deepseek.com` | `deepseek-flash` | `openai` |
| `openai` | `OPENAI_API_KEY` | `https://api.openai.com/v1` | `gpt-6-luna` | `openai` |
| `openai_compatible` | `CHAT_API_KEY` | `CHAT_BASE_URL` (required) | none, `CHAT_MODEL` required | `openai` |

OpenAI-compatible path: the system prompt is sent as the first `{"role": "system"}` message, followed by the validated user/assistant turns; an output limit of 2048 (headroom for models that count reasoning tokens against it), sent as `max_completion_tokens` for `openai` and as `max_tokens` for every other provider; client `timeout=60`, `max_retries=1`. `gemini` and `openai` additionally send `reasoning_effort: "low"`, and `deepseek` sends `reasoning_effort: "none"` (thinking off). Only `delta.content` is forwarded, never `reasoning_content`. A `finish_reason` of `content_filter` is treated like an Anthropic refusal (fixed refusal message, separated by a blank line if text was already streamed). Missing key, unknown provider, or missing base URL/model → 503 before any upstream call. The response to the browser is identical across providers.

## 8. Data model

All tables have a BigAutoField `id`, and settings use `USE_TZ = True` and `TIME_ZONE = "Asia/Manila"`. Optional strings use `blank=True, default=""` and are never `null`. Choice columns use `max_length=20`.

**Inquiry** (`leads`)

| Field | Type |
|---|---|
| `kind` | CharField(10), choices `contact`/`quote` |
| `name` | CharField(100) |
| `email` | EmailField(254) |
| `phone` | CharField(30), optional |
| `company` | CharField(150), optional |
| `service` | CharField(20), service choices, optional |
| `budget` | CharField(20), budget choices, optional |
| `package` | CharField(20), package choices, optional |
| `event_date` | DateField, optional (null) |
| `venue` | CharField(200), optional |
| `contestants`, `judges`, `rounds` | CharField(30), optional |
| `message` | TextField, optional. The 5000-character cap and when it is required are in the serializer |
| `consent` | BooleanField |
| `status` | CharField(20), `new`/`in_progress`/`closed`, default `new` |
| `project` | ForeignKey to `projects.Project`, null, `SET_NULL` |
| `created_at` | DateTimeField(auto_now_add) |

`Meta.ordering = ["-created_at"]`. There are no extra indexes, because the table is small and only staff filter it.

**AvailabilityRule** (`bookings`)

| Field | Type |
|---|---|
| `weekday` | PositiveSmallIntegerField, choices 0 (Monday) to 6 (Sunday) |
| `start_time` | TimeField, Manila wall-clock time |
| `end_time` | TimeField, Manila wall-clock time |

Constraints. Django 5.2 uses `condition=`, not `check=`.
- `CheckConstraint(condition=Q(end_time__gt=F("start_time")), name="availabilityrule_end_after_start")`
- `CheckConstraint(condition=Q(weekday__lte=6), name="availabilityrule_weekday_range")`
- `UniqueConstraint(fields=["weekday", "start_time", "end_time"], name="availabilityrule_unique")`. This lets the seed command run twice safely.

**ClosedDay** (`bookings`)

| Field | Type |
|---|---|
| `date` | DateField, unique. A day in Asia/Manila |
| `reason` | CharField(100), optional, for staff only |

Migration `0003_ph_holidays` adds the official non-working days up to 31 December 2027, once.

**Booking** (`bookings`)

| Field | Type |
|---|---|
| `start` | DateTimeField, stored in UTC |
| `name` | Same as Inquiry |
| `email` | Same as Inquiry |
| `phone` | Same as Inquiry |
| `company` | Same as Inquiry |
| `meeting` | CharField(20), meeting choices. Empty only on bookings made before the choice existed |
| `topic` | CharField(20), topic choices |
| `notes` | TextField, optional. The 2000-character cap is in the serializer |
| `consent` | BooleanField. It is stored for the consent audit trail (NFR-PRIV-1) |
| `status` | CharField(20), `confirmed`/`cancelled`, default `confirmed` |
| `created_at` | DateTimeField(auto_now_add) |

Constraints and indexes:
- `UniqueConstraint(fields=["start"], condition=Q(status="confirmed"), name="uniq_confirmed_booking_start")`. Cancelling a booking frees its slot. If staff try to re-confirm a cancelled booking whose slot has since been taken, the admin shows a validation error.
- `Index(fields=["start"], name="booking_start_idx")`

**Project** (`projects`)

| Field | Type |
|---|---|
| `title` | CharField(120) |
| `service` | CharField(20), service choices |
| `slug` | SlugField(140), unique, made from the title once, not editable |
| `summary` | TextField, at most 600 characters |
| `problem`, `solution`, `result` | TextField, optional, at most 1200 characters each |
| `image` | ImageField. Stored as WebP under a random name in `projects/` |
| `image_alt` | CharField(200) |
| `client` | CharField(150), optional |
| `year` | PositiveSmallIntegerField, optional (null), 1990 to 2100 |
| `link` | URLField, optional, `http` or `https` only |
| `published` | BooleanField, default true |
| `position` | PositiveSmallIntegerField, default 0 |
| `created_at` | DateTimeField(auto_now_add) |

`Meta.ordering = ["position", "-created_at", "-id"]`.

Chats are not stored, and no chat table exists.

## 9. How each part is tested

- **`slots.py`:** pass a fixed `now` and assert on the grid, the window edges, the 24-hour notice, closed days, overlapping rules, confirmed and cancelled bookings, and the 16-per-weekday example.
- **Inquiries and bookings:** use the DRF `APIClient`.
  - Check every 400 rule, the honeypot, the 415 for a form-encoded body, and that 429 comes on the 6th request. Clear the cache in a fixture.
  - Check that a booked slot gets 409. Cover the race path by patching the pre-check so the insert raises `IntegrityError`.
  - Check emails through `mail.outbox`. Inquiries need `django_capture_on_commit_callbacks`; bookings do not.
- **Chat:**
  - 400 cases are checked without a key, and the 503 is checked with the key unset.
  - Check that leading assistant messages are dropped before the model call.
  - Mock the SDK stream, then assert the exact frames, the `done` terminator, the `error` frame on an SDK exception, and the refusal text.
- **Frontend:**
  - The `api.ts` SSE parser gets a Vitest test that feeds it frames split at arbitrary chunk boundaries.
  - The forms get RTL tests for inline field errors and for the 409 and 429 states.

## 10. `GET /api/projects/`

There are no query parameters, no paging and no throttle.

- **200** An array in display order. It holds published projects only. `[]` is a valid response.

```json
[
  {
    "id": 12,
    "slug": "sample-project",
    "title": "Sample project",
    "service": "software",
    "summary": "Two or three sentences.",
    "image": "/media/projects/6f1c0a5e.webp",
    "image_alt": "Score screen on a tablet",
    "client": "",
    "year": 2026,
    "link": ""
  }
]
```

- `service` is a service key (section 3). The frontend shows its own label.
- `image` is a path on the same origin, never an absolute URL, so it stays correct behind HTTPS.
- `client` and `link` are `""` when empty. `year` is `null` when empty.
- `published`, `position` and `created_at` are not in the response.

### 10.1 `GET /api/projects/<slug>/`

- **200** One published project: the fields above plus `problem`, `solution` and `result` (plain text, `""` when empty).
- **404** Unknown or hidden.

### 10.2 `GET /api/projects/<slug>/share.jpg`

- **200** `image/jpeg`, 1200x630, made from the stored picture on request, `Cache-Control: public, max-age=86400`. A wide picture fills it; a tall or square one is shown whole on Anthracite `#262A30`.
- **404** Unknown or hidden, or the file is missing.
- **429** From nginx: more than 30 a minute per address after a burst of 6. Each picture is made on request.

### 10.3 `GET /api/projects/<slug>/share-tags/`

An HTML fragment for nginx, not for the frontend. nginx includes it (SSI) in the `<head>` of `index.html` for `/projects/<slug>` only.

- **200** `text/html` with escaped `og:type`, `og:site_name`, `og:title`, `og:description` (the summary on one line), `og:url`, `og:image` (absolute, 10.2), `og:image:width`, `og:image:height`, `og:image:alt` and `twitter:card`. For an unknown or hidden project the body is empty, still with 200.

If the backend fails, nginx serves the page without the tags.

Projects are only written in the Django admin; the API has no write endpoint. nginx serves `/media/` straight from the `media` volume and answers 404 for a missing file.
