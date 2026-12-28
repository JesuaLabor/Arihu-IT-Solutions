# Arihu IT Solutions website: requirements

Status: approved scope. This document restates the approved plan as testable criteria.

## 1. Product summary

Arihu IT Solutions is a Philippine IT company (prices in PHP; serves schools, barangays and LGUs). The public website lets visitors learn about services (including the real Tabulation Solutions product), send a contact message or quote request, book a 30-minute consultation, and ask an AI chat assistant questions about Arihu. There is no client login. Staff work leads and bookings in the Django admin. Stack: Django REST + React (Vite, TypeScript) + PostgreSQL, run locally with `docker compose up`.

### Out of scope

Client portal and logins; dark/light toggle; a general CMS or blog (only projects are managed in the admin, see 2.1b and 2.5); .ics calendar invites; changing or cancelling a booking online (the visitor replies to the email); storing chat transcripts; PWA/offline; prerendering/SSR for SEO (project pages only add link-preview tags, see AC-PROJ-8); production deployment.

### User roles

- **Visitor**: anonymous public user (prospective client or customer).
- **Staff**: authenticated Django admin user. Created via `createsuperuser`/admin.

Priority: **M** = Must, **S** = Should.

## 2. User stories and acceptance criteria

### 2.1 Pages and brand

**US-PAGE-1 (M)** As a visitor, I want clear Home, Services, About, Contact, Book and Privacy pages, so that I can understand Arihu and act.

- AC-PAGE-1: Routes `/`, `/services`, `/about`, `/faq`, `/contact`, `/book`, `/privacy` each render with a header, footer, and a unique `<title>` and `<meta name="description">`.
- AC-PAGE-2: Home contains, in this order: the hero (the lit Arihu sign and links to each section), the judging demo (AC-DEMO), the five services, how a job runs, the tabulation packages and a call to action to book. It contains no testimonials, client logos or statistics. "Why Arihu" is on About.
- AC-PAGE-3: Services lists managed IT, cloud and infrastructure, custom software, cybersecurity, and Tabulation Solutions. Tabulation shows Basic PHP 3k-6k, Standard PHP 8k-15k, Premium PHP 20k-40k+, the add-ons from the pricing doc, and a "Request a demo" CTA that leads to `/book` with topic "tabulation demo" preselected. "Send your event details" opens the event quote (AC-INQ-14). The other four services are marked TODO in `src/content.ts`.
- AC-PAGE-4: Unconfirmed facts and contact details (phone, email, address, Facebook) stay `TODO` values in `src/content.ts` until the owner confirms real ones. Visitors never see a `TODO` value or its label. In local development (`npm run dev`) they are shown and highlighted, so the owner can find them.
- AC-PAGE-5: Contact has "message" and "quote" tabs (see 2.2). Book shows the slot picker grouped by day, then the details form (see 2.3).
- AC-PAGE-6: Privacy states what is collected (inquiry, event details, booking, chat messages in transit), why, that Arihu does not store chats (the AI provider may), and who receives the data, including the company that runs the mailbox. It also says how someone shown or named in a project can ask for a change.
- AC-PAGE-7: Given an unknown URL, when visited, then the 404 page renders with a link home and the SPA does not blank.
- AC-PAGE-8: The header stays in view on every page, with a lime "Book a consultation" button ("Book" on phones). It is a flat bar at the top of a page and a floating pill once the page scrolls; the page itself does not move. Services and Projects open cards on hover, tap or keyboard. Below 64rem the links and the search button are in a full-screen menu. Search covers pages, services, questions and published projects. The footer links Privacy.
- AC-PAGE-9: Home shows the next free consultation time from `GET /api/slots/`, in the visitor's own time zone. When the request fails or there are no free slots, Home shows no time and no error, and booking is still one click away.
- AC-PAGE-10: The hero sign is a still picture first. When the browser supports it, the sign then lights up once and the light follows the pointer or the scroll. The still picture stays when the visitor asks for reduced motion, saves data, or has no WebGL.
- AC-PAGE-11: Contact, Book and Privacy follow the visitor's light or dark device setting, with no switch. Home, Services, About, FAQ, 404, the header, the footer and the chat look the same in both; the chat is always dark.

### 2.1a Judging demo (Home)

- AC-DEMO-1: The visitor is the fifth judge of a sample pageant. Three sliders score each of four candidates: Beauty and poise (40), Question and answer (30), Talent (30).
- AC-DEMO-2: A candidate's total is the average of five judges, shown with two decimals. The ranking updates at once when a score changes. A tie goes to the higher Question and answer score; candidates still equal after that are both marked "Tied" and share the rank.
- AC-DEMO-3: At the start two candidates are tied at 88.60 and San Isidro is first on Question and answer. One more point for Poblacion puts Poblacion first with 88.80. "Reset scores" restores the start.
- AC-DEMO-4: The demo says it is a sample event and sends nothing to the server.
- AC-DEMO-5: It works with a keyboard and with a thumb at 375 px, and a change of first place is announced to screen readers.

**US-BRAND-1 (M)** As the company, I want the site to follow the brand guide, so that it is recognisable.

- AC-BRAND-1: CSS variables define Cyber Lime #8CE600, Anthracite #262A30, Obsidian #14181D, Off-White #F8F9FA and White; no other brand colours are hard-coded, except the header's own lime #9EE600 and charcoal #141716, chosen by the owner.
- AC-BRAND-2: Headings and the brand name use Montserrat 700/500; body uses Inter 400/500. Both are self-hosted (@fontsource), with no requests to Google Fonts (check the network tab).
- AC-BRAND-3: No lime text on a light background. Lime appears as fill, border or icon only, or as text on Obsidian/Anthracite (header lockup "IT Solutions").
- AC-BRAND-4: No shadows or effects on the logo mark in the header, footer and favicon. The hero sign is a rendered picture of the "Frosted Acrylic Signage" application in the brand PDF (Figure 3) and uses the official emblem shapes. The header lockup is at least 150 px wide. `favicon.svg` is the cube emblem and is legible at 16 px.
- AC-BRAND-5: The logo uses the SVG polygons only; the wordmark "Arihu / IT Solutions" is HTML text, not SVG `<text>`. Visual check against Figure 1 of the brand PDF.

**US-A11Y-1 (M)** As a visitor using a keyboard or assistive tech, I want an accessible site.

- AC-A11Y-1: Every form input has a programmatically associated visible `<label>`.
- AC-A11Y-2: All interactive elements, including tabs, slot buttons and the chat widget, are operable by keyboard alone and show a visible focus indicator.
- AC-A11Y-3: Form errors and streamed chat replies are announced through an `aria-live` region.
- AC-A11Y-4: Touch targets are at least 44x44 px at a 375 px viewport.
- AC-A11Y-5: The axe check (`@axe-core/playwright`) reports zero violations on every page, including 404.
- AC-A11Y-6: The layout works at 375 px width with no horizontal scroll.
- AC-A11Y-7: With `prefers-reduced-motion`, nothing moves by itself and all content is visible. The sign's switch-on never flashes more than once (photosensitivity).

### 2.1b Projects

**US-PROJ-1 (M)** As a visitor, I want to see finished projects, so that I can judge the work.

- AC-PROJ-1: `/projects` lists every project marked "Show on the website" with its picture, title, kind of work and summary, and with the client, year and link where they are given. The header and the footer link to the page.
- AC-PROJ-2: Projects are sorted by "Order", lowest number first. Projects with the same number are sorted newest added first. The first one gets the large spot. A wide picture fills its frame (16:10); a tall or square one is shown whole.
- AC-PROJ-3: With no published projects the page says so and links to Services and Contact. While loading it shows a loading state. When the request fails it shows an error with "Try again".
- AC-PROJ-4: The page works with 1, 2, 3 and 30 projects, with no sideways scroll at 320 px and 375 px and no axe violations. It looks the same in light and dark, like Home and Services.

**US-PROJ-2 (M)** As the owner, I want every project to have its own page that I can share, so that my finished work brings in new clients.

- AC-PROJ-5: Every published project has a page at `/projects/<slug>` with its title, picture, kind of work, summary and, where given, client, year, link and the story: "The problem", "What we built", "The result". An empty part shows no heading. The picture is shown whole. On `/projects`, each project's title links to its page.
- AC-PROJ-6: The slug is made from the title when the project is added and never changes, so a shared link keeps working after a rename. Two projects with the same title get different slugs.
- AC-PROJ-7: A hidden, deleted or unknown project shows the "page not found" page. A failed request shows an error with "Try again".
- AC-PROJ-8: The HTML that a link-preview crawler receives, without running JavaScript, holds the project's title, summary and an absolute address of a 1200x630 JPEG of its picture. For a hidden or unknown project it holds none of these. If the backend is down, the page itself is still served.
- AC-PROJ-9: "Ask for something like this" opens the quote form with the project named, the kind of work chosen and a first sentence in the message. The visitor can change all of it, or remove the project.
- AC-PROJ-10: The inquiry keeps the project. Staff see it in the inquiry list and in the staff email. Deleting the project keeps the inquiry.

### 2.2 Contact and quote forms

**US-INQ-1 (M)** As a visitor, I want to send a message or request a quote, so that Arihu contacts me.

- AC-INQ-1: Contact form fields are name, email, phone (optional), company (optional), service (optional) and message. The quote form adds a budget range (PHP choices) or, for Tabulation Solutions, the event details (AC-INQ-14). Both require consent.
- AC-INQ-2: Given valid input and consent, when submitted, then the API returns 201 `{id}`, an Inquiry (kind contact|quote, status new) is saved, and the UI shows a success state and clears the form.
- AC-INQ-3: Given a missing or blank name, email or message (an event quote needs no message), an invalid email, or an over-length field (per serializer caps), when submitted, then the API returns 400 with per-field errors, and the UI shows the errors inline next to the field.
- AC-INQ-4: Given consent is not ticked, then the API returns 400 (`consent`) and the client blocks submit with an inline error. The consent text links to `/privacy`.
- AC-INQ-5: Client-side validation uses the same rules as the serializer (same required fields and caps).
- AC-INQ-6: Given the hidden `website` honeypot is filled, then the API returns a fake 201 and nothing is saved and no email is sent. The field is not reachable by keyboard or screen reader.
- AC-INQ-7: Given more than 5 inquiry POSTs per hour from one client IP (real client IP behind nginx, `NUM_PROXIES=1`), then the 6th returns 429 and the UI shows a "try again later" message.
- AC-INQ-8: Given a saved inquiry, then a staff alert email is sent to `STAFF_EMAIL` (visible in Mailpit) with the kind, name, email, message and any event details. Its reply address is the visitor's.
- AC-INQ-9: While submitting, the submit button is disabled and shows loading. On a network or 5xx error, the UI shows an error message and keeps the user's input.
- AC-INQ-10: Public inquiry endpoints need no login or CSRF token.
- AC-INQ-11: A non-empty `budget` on a contact (non-quote) inquiry returns 400, and so do event details on anything but a tabulation quote. Optional strings are omitted or `""`; `null` returns 400.
- AC-INQ-12: Public endpoints accept JSON only; other content types return 415.
- AC-INQ-13: Emails are sent after the database commit; a mail failure is logged and the response stays 201.
- AC-INQ-14: Given the quote form with the service Tabulation Solutions, then it asks for the package, event date, venue, contestants, judges and rounds instead of a budget. Only the event date is required, and it may not have passed (Asia/Manila). The counts are free text, so "10 to 15" is a valid answer.
- AC-INQ-15: "Get a quote for Basic / Standard / Premium" on Home and Services opens that form with the package chosen (`/contact?form=quote&service=tabulation&package=standard`). Unknown values in the address are ignored.

### 2.3 Consultation booking

**US-BOOK-1 (M)** As a visitor, I want to pick a free 30-minute slot, so that I can meet Arihu.

- AC-BOOK-1: `GET /api/slots/` returns free 30-minute slots for the next 14 days, built from staff AvailabilityRules, excluding times less than 24 hours away, closed days (AC-ADM-13) and confirmed bookings.
- AC-BOOK-2: Given the default seed (Mon-Fri 09:00-17:00 Asia/Manila), when slots are requested, then an open weekday that is entirely more than 24 hours away has 16 slots, with none on Sat/Sun and none beyond 14 days.
- AC-BOOK-3: The UI shows slots grouped by day in the visitor's browser time zone, and labels that time zone.
- AC-BOOK-4: With no available slots, the UI shows an empty state pointing to `/contact`. While loading and on error, the UI shows loading and error states.
- AC-BOOK-5: The booking form takes the selected slot, name, email, a phone or video call (required), phone (required for a phone call, otherwise optional), company (optional), topic (service key including "tabulation demo"), notes (optional) and consent (required). The same validation and consent rules apply as AC-INQ-3 and AC-INQ-4.

**US-BOOK-2 (M)** As a visitor, I want my booking confirmed, so that I know it is reserved.

- AC-BOOK-6: Given a valid free slot, when submitted, then the API returns 201, a Booking (status confirmed, start in UTC) is saved, the UI shows a confirmation with the slot time in the visitor's time zone and how the meeting will happen, and the slot no longer appears in `/api/slots/`.
- AC-BOOK-7: Given a start that is not a valid slot (bad format, off the 30-minute grid, outside availability hours, on a closed day, less than 24 hours away, or beyond 14 days), then the API returns 400 and no booking is created. Given a valid slot that already has a confirmed booking (sequential or concurrent), then the API returns 409. Validation uses the shared slots module (`candidate_slots` for the 400 cases, the confirmed-booking check for 409).
- AC-BOOK-8: Given two concurrent requests for the same slot, then exactly one gets 201 and the other gets 409, and the UI shows "slot just taken, pick another" and refreshes the slots. Only one confirmed booking exists per start (partial unique constraint).
- AC-BOOK-9: Given a cancelled booking, then its slot becomes available again.
- AC-BOOK-10: On success, a confirmation email goes to the visitor and an alert goes to staff. Both show the time in Asia/Manila (with the zone named) and a phone or video call. The confirmation tells the visitor to reply to change or cancel, and its reply address is `STAFF_EMAIL`. The alert's reply address is the visitor's. The page says a confirmation was sent only when the mail server took it; otherwise it asks the visitor to note the time and links to `/contact`.
- AC-BOOK-11: More than 5 booking POSTs per hour from one client returns 429.
- AC-BOOK-12: Bookings carry the same `website` honeypot as inquiries: a filled honeypot returns a fake 201 `{id: 0, start, emailed: true}` and saves nothing.
- AC-BOOK-13: `/book?topic=tabulation_demo` preselects the "tabulation demo" topic (target of the Services "Request a demo" CTA).
- AC-BOOK-14: Replaced by AC-INQ-15. The packages open the event quote instead of the booking page.

### 2.4 AI chat assistant

**US-CHAT-1 (M)** As a visitor, I want to ask questions about Arihu in a chat widget, so that I get quick answers.

- AC-CHAT-1: A chat widget is available on every page, opens and closes by keyboard (Enter/Space/Esc), moves focus into the panel when opened, and returns focus to the launcher when closed. The launcher is a round button with the Arihu emblem in a ringed circle, named "Chat with us"; on screens at least 30rem wide and 26rem high it stays visible under the open panel and closes it. On narrower or shorter screens the panel is a bottom sheet (about 24rem wide at the right when the screen is wide) and the launcher is hidden while it is open. On touch devices opening focuses the message area, not the field, so the keyboard stays down. The panel is named ArihuBot, greets as an AI assistant, and until the first message offers three quick replies: "Ask about services" sends "What services do you offer?", "Start a project" opens `/book`, and "Request a quote" opens `/contact?form=quote` with the Quote tab selected.
- AC-CHAT-2: Given a user message, when sent, then the reply streams incrementally (SSE `data:` lines, then `event: done`) and is rendered progressively in an `aria-live` region.
- AC-CHAT-3: The assistant answers only about Arihu (services, tabulation packages, process). Off-topic requests get a polite decline. When unsure, it says so.
- AC-CHAT-4: The assistant directs users to `/contact` for quotes and `/book` for consultations. It never claims to have booked, quoted or scheduled anything.
- AC-CHAT-5: Input limits are enforced server-side: roles are only `user` or `assistant`; at most 10 messages; at most 1000 characters per user message, 5000 per assistant message and 12000 in total; the last message must be from `user`; leading assistant messages are dropped by the server. A violation returns 400 and the model is not called. The frontend sends at most the last 10 messages, trimmed from the oldest so the total stays at or under 12000 characters (never the UI-only greeting) and does not send `Accept: text/event-stream` on its own.
- AC-CHAT-6: Given no key for the selected provider, then the API returns 503 `{detail}` and the widget shows an offline message that links to `/contact`. The rest of the site is unaffected.
- AC-CHAT-7: Given the model refuses (`stop_reason == "refusal"`), then the stream delivers the fixed message "I can't help with that. Please use the contact form" as plain text.
- AC-CHAT-8: Given an upstream SDK error (rate limit, status, connection), then the client gets a generic "chat unavailable" message with no internal detail, and the error is logged with the request ID.
- AC-CHAT-9: More than 30 chat requests per hour from one client returns 429 and the widget shows a "try again later" message.
- AC-CHAT-10: Chat messages are not persisted (no chat table; no message content in logs).
- AC-CHAT-11: The API key is read from backend env only and never appears in the frontend bundle or in any response.
- AC-CHAT-12: The chat model is read from env `CHAT_MODEL` (default `claude-opus-5-6`). Changing it needs no code change.

### 2.5 Staff back-office (Django admin)

**US-ADM-1 (M)** As staff, I want to manage inquiries, so that I can follow up.

- AC-ADM-1: Given a staff login at `/admin`, the inquiry list shows kind, name, email, company, event date, status and created date, and can be sorted by event date; it filters by kind and status and searches by name, email and company.
- AC-ADM-2: Staff can change an inquiry's status among new, in_progress and closed and save it.

**US-ADM-2 (M)** As staff, I want to manage bookings and availability.

- AC-ADM-3: The booking list shows start (shown in Asia/Manila), name, email, phone or video call, phone, topic and status, and filters by status.
- AC-ADM-4: Staff can cancel a booking by setting its status to cancelled; the slot reappears per AC-BOOK-9.
- AC-ADM-5: Staff can add, edit and delete AvailabilityRules (weekday, start time, end time); changes take effect on the next `/api/slots/` call.
- AC-ADM-6: A seed command creates the default rules Mon-Fri 09:00-17:00 and is safe to run twice (no duplicates).
- AC-ADM-7 (S): The admin is reachable only with a staff login; anonymous users are redirected to the login page.

**US-ADM-3 (M)** As the owner, I want to add and edit projects without a developer, so that the site shows my work.

- AC-ADM-8: Staff can add, edit, hide and delete projects. Required: title, kind of work, summary, picture, picture description. Optional: client, year, link, and the story in three parts (the problem, what we built, the result). "Show on the website" is on by default, and it and "Order" can be changed straight from the list. A change shows on `/projects` on the next page load.
- AC-ADM-9: The picture is a JPG, PNG or WebP of up to 15 MB and 60 megapixels. Anything else is refused with a plain message that names the accepted types. When another field has a mistake, the form says that the picture must be chosen again. The stored picture is a WebP of at most 1600 px on its longest side, upright, in standard colours (sRGB), and without the original's metadata (such as GPS or the colour profile).
- AC-ADM-10: A hidden project never appears in `GET /api/projects/`. Deleting a project, or replacing its picture, also deletes the old picture file.
- AC-ADM-11: Projects and their pictures are still there after `docker compose down` and `docker compose up --build`.
- AC-ADM-12: The admin is titled "Arihu IT Solutions" instead of "Django administration".

**US-ADM-4 (M)** As staff, I want to close days, so that nobody books a consultation on a holiday.

- AC-ADM-13: Staff can add, edit and delete closed days (a date and an optional reason). A closed day has no slots from the next `/api/slots/` call. Bookings already made on it stay.
- AC-ADM-14: The list starts with the official non-working days from 30 December 2026 to 31 December 2027 (Proclamations No. 1006 and 1427). A day that staff delete does not come back after a restart. Staff add Eid'l Fitr and Eid'l Adha once their dates are proclaimed.

### 2.6 Choice of AI provider for the chat

**US-CHAT-2 (M)** As the owner, I want to run the chat assistant on Claude, Google Gemini, xAI Grok, DeepSeek or OpenAI (or another OpenAI-compatible provider) by changing `.env` only, so that I can pick on cost and quality.

- AC-PROV-1: `CHAT_PROVIDER` selects the provider: `anthropic` (default), `gemini`, `grok`, `deepseek`, `openai` or `openai_compatible`. An unknown value makes the chat return 503 and logs a warning; the rest of the site is unaffected.
- AC-PROV-2: Each provider reads its own key: `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `XAI_API_KEY`, `DEEPSEEK_API_KEY`, `OPENAI_API_KEY`, or `CHAT_API_KEY` for `openai_compatible`. If the selected provider's key is empty, the chat returns 503 (offline message), exactly as today.
- AC-PROV-3: `CHAT_MODEL` overrides the model. When it is empty the defaults are `claude-opus-5-6` (anthropic), `gemini-flash-latest` (gemini), `grok-4.7-latest` (grok), `deepseek-flash` (deepseek) and `gpt-6-luna` (openai). `openai_compatible` requires both `CHAT_BASE_URL` and `CHAT_MODEL`; if either is missing the chat returns 503.
- AC-PROV-4: `gemini` uses base URL `https://generativelanguage.googleapis.com/v1beta/openai/`, `grok` uses `https://api.x.ai/v1`, `deepseek` uses `https://api.deepseek.com` and `openai` uses `https://api.openai.com/v1`, all through the OpenAI-compatible Chat Completions API.
- AC-PROV-5: On every provider the browser sees the same contract: the same request validation and limits (400s), throttles (429), SSE frames (`data:` text, then exactly one `event: done` or `event: error`), and the same fixed refusal message when the provider stops for a content filter. The frontend needs no provider-specific code.
- AC-PROV-6: The same frozen system prompt is sent to every provider. Provider errors are logged by error class and request id only (no message content, no key) and reach the visitor as the generic "chat unavailable" error.
- AC-PROV-7: The privacy page names the possible AI providers (Anthropic, Google, xAI, OpenAI, DeepSeek) and has a TODO for the owner to state the one in use.
- AC-PROV-8: Existing Anthropic behaviour is unchanged (model, effort, prompt caching, refusal fallback, caps, timeouts).

## 3. Non-functional requirements

**Security**
- NFR-SEC-1: Secrets (`SECRET_KEY`, DB password, mailbox password, AI provider keys) come only from env. `.env` is git-ignored; `.env.example` holds placeholders only.
- NFR-SEC-2: `DEBUG` is off in docker-compose. `ALLOWED_HOSTS` is set explicitly and requests with a foreign Host header are rejected.
- NFR-SEC-3: Public endpoints enforce length caps and throttles (inquiries 5/h, bookings 5/h, chat 30/h) using the real client IP behind nginx.
- NFR-SEC-4: There is a single origin (nginx proxies `/api/` and `/admin/`); no wildcard CORS.
- NFR-SEC-5: The mailbox password is only sent over an encrypted connection: port 465 is encrypted from the start, and on any other port the connection must switch to TLS before the sign-in, or nothing is sent.

**Privacy (PH Data Privacy Act)**
- NFR-PRIV-1: Explicit consent is stored (`consent=true`) with each inquiry and booking, and the consent text links to the privacy page.
- NFR-PRIV-2: The privacy page matches actual behaviour (AC-PAGE-6).
- NFR-PRIV-3: No PII (names, emails, phones, message or chat content) is written to application logs. Log request IDs and error classes only.
- NFR-PRIV-4: Fonts are self-hosted so visitor IPs are not sent to third parties. Chat text goes only to the one configured AI provider (CHAT_PROVIDER), and the privacy page names it and says the text may be processed outside the Philippines.

**Performance**
- NFR-PERF-1: Chat streaming does not block the site. With 8+ open chat streams, `/api/slots/` and page loads still respond (gunicorn gthread, 8 threads; nginx `proxy_buffering off` on `/api/chat/`).
- NFR-PERF-2: The first token of a chat reply is shown as it arrives. There is no full buffering.
- NFR-PERF-3 (S): Pages are usable on a mobile connection. Target for the built bundle is a Lighthouse performance score of 80 or more on the Home page (manual check).

**Run and quality**
- NFR-RUN-1: `docker compose up --build` starts db, backend, web and mailpit, and the site works at http://localhost:8080 with mail at http://localhost:8025.
- NFR-RUN-2: Backend tests run with `pytest` without Docker (SQLite fallback). The Anthropic client is mocked and no test spends API money.
- NFR-RUN-3: Frontend `lint`, `typecheck` and `npm test` pass. Playwright covers the quote, contact and booking flows, chat offline, chat streaming (mocked via `page.route`) and axe on every page.
- NFR-RUN-4: All visible copy and TODO markers live in `src/content.ts` (and `chat/prompt.py` for the assistant) so the user can edit them.
- NFR-RUN-5: Mailpit catches every email until `.env` names a real mail server (`EMAIL_HOST`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`). Switching needs no code change.

## 4. Open questions (none blocking)

1. Chat model: decided 2026-12-23, the owner chose `claude-opus-5-6` (Claude Opus 5.6, $4 / $20 per 1M input / output tokens) as the default. `claude-haiku-5-5` is much cheaper; switchable via `CHAT_MODEL`.
2. Contact details: use the phone, email and Facebook from the tabulation pricing doc instead of TODO placeholders? Default: keep the TODO values, which visitors do not see.
3. Refusal fallback (retry on a fallback model) is on by default. Default: on.
4. Spam throttle of 5/hour per IP can block several people behind one school or LGU NAT. Default: keep 5/hour.
