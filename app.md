# Smart Routine Maker — Project Guide & Change Log

**Smart Routine Maker** generates academic class routines (timetables) for universities and schools:
days/time slots, rooms, level-terms (batches), teachers with slot preferences, courses, a
zero-conflict solver, manual rescheduling, presets, JSON/CSV export, printing, and an optional
Gemini AI audit of the generated routine.

> **Rule for every session (including AI agents):** before finishing any change, append an entry to the
> [Change Log](#change-log) at the bottom of this file. Each entry must state the **previous behaviour**,
> **what changed**, **files touched**, **what was verified**, and **what was not verified**. Never rewrite
> or reorder earlier entries — the log is append-only, newest last. Keep the reference sections above it
> (schema, endpoints, demo accounts, commands) in sync with the code whenever they change.

---

## 1. Stack

| Layer | Technology |
|---|---|
| UI | React 19, TypeScript, Tailwind CSS 4, lucide-react icons, motion |
| Build | Vite 6 (renderer), esbuild (Node/Electron bundles), `tsx` (dev server runner) |
| Server | Express 4 (`server.ts`) serving the API and the Vite middleware in development |
| Desktop | Electron 43 shell (`electron/main.ts`, `electron/preload.ts`) with an IPC bridge |
| Database | MySQL 8.4 via `mysql2`, versioned SQL migrations applied at startup |
| AI | `@google/genai` (Gemini) called only from the backend; key never reaches the browser |

## 2. Quick start

Prerequisites: Node.js LTS, **MySQL Server 8.4 running on `127.0.0.1:3306`**, and a Gemini API key
for the AI audit (everything else works without it).

```powershell
npm ci                 # install from package-lock.json
copy .env.example .env # then fill in MYSQL_PASSWORD and GEMINI_API_KEY
npm run db:seed        # optional: load the demonstration schedule (refuses non-empty tables)
npm run dev            # http://127.0.0.1:3000  (Express + Vite middleware + API)
```

Desktop mode uses two terminals: `npm run dev` and then `npm run electron:dev`.

### 2.1 Project-local database server (installed 2026-12-04)

MySQL Server 8.4 is installed **inside this project folder** as a portable ZIP build — no system service,
no administrator rights:

| Path | Purpose |
|---|---|
| `mysql-8.4.13.1-winx64/` | MySQL 8.4.13.1 LTS binaries (official ZIP, MD5 `d05e97a3…bc3f9c` verified) |
| `mysql-data/` | Data directory initialised with `--initialize-insecure` (git-ignored) |
| `my.ini` | Server/client config: basedir, datadir, port 3306, bind 127.0.0.1, utf8mb4 |
| `scripts/mysql-start.cmd` | Start the server in a console window (keep it open while working) |
| `scripts/mysql-stop.cmd` | Shut the server down cleanly via `mysqladmin` |

Databases `routine_maker` and `routine_maker_test`; account `routine_app` created for both `127.0.0.1`
and `localhost` with the grants from `README.md` (plus `DROP`). The generated password lives only in
`.env` (`MYSQL_PASSWORD`) — it is never written into this document. The MySQL `root` account has an empty
password, which is acceptable only because the server binds to `127.0.0.1` on a development machine.

Start order every session:

```powershell
.\scripts\mysql-start.cmd    # terminal 1: MySQL on 127.0.0.1:3306
npm run dev                  # terminal 2: app on http://127.0.0.1:3000
```

If the server was started manually, the equivalent command is:

```powershell
.\mysql-8.4.13.1-winx64\bin\mysqld.exe --defaults-file="%CD%\my.ini" --console
```

## 3. Environment variables (`.env`, backend only)

| Name | Purpose |
|---|---|
| `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE` | Application database connection |
| `MYSQL_TEST_DATABASE` | Separate empty database used by `npm run test:mysql` |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Server-side Gemini access for `/api/ai-optimize` and chat fallback; a model that is unavailable falls back to `gemini-3.6-flash` |
| `GROQ_API_KEY`, `GROQ_CHAT_MODEL` | Optional Groq chat provider; takes precedence when its key is set. Default model: `openai/gpt-oss-20b` |
| `GEMINI_CHAT_MODEL` | Gemini model for `/api/chat`, used when Groq is unset or fails; default `gemini-3.6-flash` |
| `APP_URL` | Optional public URL for hosted deployments |
| `VITE_DEV_SERVER_URL` | Optional dev URL used by the Electron main process |
| `NODE_ENV` | `production` serves `dist/` instead of the Vite middleware |

`.env` is git-ignored and is never sent to the renderer.

## 4. Architecture

```
Browser / Electron renderer
  src/App.tsx  ── auth gate ──▶ src/components/LoginPanel.tsx
       │
       ├── src/services/authService.ts  ──(IPC if window.electronAPI, else fetch)──┐
       └── src/services/dbService.ts    ──(IPC if window.electronAPI, else fetch)──┤
                                                                                   │
Express (server.ts) ───────────────────────────────────────────────────────────────┤
  /api/auth/*      → src/db/authService.ts  ─┐                                      │
  /api/db/*        → src/db/projectService.ts ─┼─▶ MySQL 8.4 (mysql2 pool)          │
  /api/ai-optimize → @google/genai          ─┘                                      │
  /api/chat        → src/chat/geminiResolver.ts → Gemini JSON-schema action          │
                                                                                   │
Electron main (electron/main.ts) ── same services over IPC ───────────────────────┘
```

- **Dual transport**: every renderer call goes through a small service module that checks
  `window.electronAPI` first, so the browser build and the desktop build share one API surface.
- **Migrations**: `runMigrations()` in `src/db/mysql.ts` reads `database/migrations/*.sql`, splits on
  `;`, applies anything not listed in `schema_migrations`, and holds a MySQL advisory lock while doing it.
- **Secrets stay server-side**: MySQL credentials and `GEMINI_API_KEY` are read only by the Express or
  Electron main process.

## 5. Data model (MySQL)

### Project tables — `database/migrations/001_initial_schema.sql`

`app_settings` (title), `days`, `time_slots`, `rooms`, `batches`, `teachers`, `teacher_preferences`,
`courses`, `routine`, `unscheduled`.

**Save semantics — read this before changing anything:** `replaceProjectStateInConnection()`
(`src/db/projectService.ts`) runs inside a transaction that **deletes every row** of `unscheduled`,
`routine`, `teacher_preferences`, `courses`, `teachers`, `batches`, `rooms`, `time_slots`, `days` and
`app_settings`, then re-inserts the whole project state from the request. Consequences:

- Anything stored in those tables must be reproducible from the single `ProjectState` payload.
- **Never add a foreign key from another table into these tables** — deleting them would fail or cascade
  your rows away. (That is why the account tables below store no references.)

### Auth tables — `database/migrations/002_auth.sql`

| Table | Columns | Notes |
|---|---|---|
| `users` | `id` CHAR(36) PK, `name`, `email` (unique), `role` (`teacher` \| `student`, CHECK), `password_hash`, `created_at`, `last_login_at` | Passwords are scrypt hashes: `scrypt$<salt hex>$<key hex>` |
| `auth_sessions` | `token_hash` CHAR(64) PK, `user_id` → `users.id` (cascade), `created_at`, `expires_at` | Tokens are random and stored only as SHA-256 hashes; 7-day expiry |

## 6. API reference

| Method | Path | Body / headers | Response |
|---|---|---|---|
| GET | `/api/db/load` | — | `ProjectState` |
| POST | `/api/db/save` | `{ state: ProjectState }` | `{ success: true }` |
| POST | `/api/ai-optimize` | `{ projectState: ProjectState }` | `{ analysis: string }` (Markdown) |
| POST | `/api/chat` | `{ prompt: string, projectState: ProjectState }` | `{ action: ChatAction }` · `400` empty prompt / invalid state / missing key · `429` quota · `502` rejected request/key · `503` unreachable · `504` timeout |
| POST | `/api/auth/signup` | `{ name, email, password, role }` | `201 { user }` — creates the account only, **no session/token** · `400` invalid · `409` email taken |
| POST | `/api/auth/signin` | `{ email, password }` | `{ token, user }` · `401` bad credentials |
| GET | `/api/auth/me` | `Authorization: Bearer <token>` | `{ user }` · `401` expired/unknown session |
| POST | `/api/auth/signout` | `Authorization: Bearer <token>` | `{ success: true }` (deletes the session row) |

Auth errors are `{ error: string }` with a status from `AuthError.status`.

## 7. Authentication & demo accounts

- The app is a login gate: `src/App.tsx` restores a stored token, then renders `LoginPanel`
  (Sign In / Sign Up tabs) until a session exists, and only then loads the project from MySQL.
- Sign-up asks for full name, email, password (+ confirmation) and a **Teacher / Student** role.
  Sign-in uses email + password and takes the role from the account row.
- **Sign-up never signs the user in.** `POST /api/auth/signup` returns the new `user` only (no token), and
  `LoginPanel` shows an "Account created" popup with the new login email, then switches to the Sign In tab
  with that email prefilled. The user must enter the password they chose; only `POST /api/auth/signin`
  opens the workspace.
- The token is kept in `localStorage` under `smart_routine_maker_auth_token` (works for both the web
  build and the Electron `file://` renderer) and sent as `Authorization: Bearer …`.
- `ensureDemoAccounts()` runs at startup (Express and Electron) and inserts these if missing:

| Role | User ID (email) | Password |
|---|---|---|
| Teacher | `teacher@routine.local` | `Teacher@123` |
| Student | `student@routine.local` | `Student@123` |

- **Roles are recorded and displayed, not enforced.** Every signed-in account has the full editor; there
  is no per-role permission model yet. `/api/db/*` endpoints are also still unauthenticated (single-user
  local tool).

## 8. Feature map

| Tab | Component | Purpose |
|---|---|---|
| 1 | `DaysSlotsPanel` | Teaching days and time slots (morning/afternoon groups, breaks) |
| 2 | `RoomsPanel` | Rooms and labs with type and capacity |
| 3 | `BatchesPanel` | Level-terms / classes and student counts |
| 4 | `TeachersPanel` | Teachers, priority, max classes per day, preferred slots |
| 5 | `CoursesPanel` | Courses mapped to teacher, room, batch, sessions per week, duration |
| 6 | `RoutineGrid` | Generated timetable, manual move/unplace, print view |
| — | `MoveModal`, `AiAssistantModal`, `LoginPanel` | Reschedule dialog, Gemini audit, authentication |
| — | `ChatWidget` | Floating Routine Assistant: Groq or Gemini turns plain English into an executed app action |
| — | `Header` | Presets, generate, AI, import/export, print, clear, signed-in account |

### 8.1 Routine Assistant (chat)

`ChatWidget` (bottom-right bubble, signed-in users only) sends the prompt plus the full `ProjectState` to
`POST /api/chat` — or the `chat:resolve` IPC channel in Electron. `src/chat/geminiResolver.ts` uses Groq
(`GROQ_CHAT_MODEL`, default `openai/gpt-oss-20b`) when `GROQ_API_KEY` is set; when no Groq key is configured,
when a placeholder key is present, or when a Groq call fails (for example the free tier's tokens-per-minute
limit), it retries with Gemini (`GEMINI_CHAT_MODEL`, default `gemini-3.6-flash`) so one provider's limit does not
fail the chat turn. Both providers return a schema-constrained action, which
is validated as exactly one `ChatAction`; provider keys stay in the backend. `src/chat/commands.ts` executes that action in the
renderer and applies the result through `setState`, so `solveRoutine()`, `assertProjectState` validation,
the 300 ms MySQL auto-save and the Electron IPC path behave exactly as they do for the panels.

| Action | Effect |
|---|---|
| `generate` | Runs `solveRoutine()` and opens the Class Routine tab |
| `clearRoutine` | Removes scheduled + unscheduled sessions, keeps days/slots/rooms/teachers/courses |
| `resetProject` | Returns the project to the starter setup used by “Clear All Data” |
| `loadPreset` | Replaces the project with the University CSE or High School preset |
| `addRoom` / `addTeacher` / `addBatch` | Appends the entry (teacher initials are derived when absent) |
| `addCourse` | Resolves an existing teacher, room and level-term by name; unresolved names are reported and nothing is added |
| `deleteCourse` | Deletes the course plus its routine and unscheduled rows |
| `moveClass` | Runs the clash check, refuses a conflict with the reason, otherwise sets `isManualOverride: true` |
| `reply` | Answers questions (unscheduled sessions, counts, reasons) without changing state |

`clearRoutine`, `resetProject` and `loadPreset` add an in-chat Confirm/Cancel step before executing.
“Help” is answered locally without a Gemini call. API failures appear as a red bubble with Retry, and an
invalid or missing `GEMINI_API_KEY` names that fix.

Solver and utilities: `src/utils/solver.ts` (constraint scheduling + diagnostics),
`src/utils/exporter.ts` (JSON/CSV), `src/data/sampleData.ts` (university and high-school presets),
`src/db/validateProjectState.ts` (relational validation used before every write).

## 9. Commands

```powershell
npm run dev          # Express + Vite middleware on 127.0.0.1:3000 (requires MySQL)
npm run lint         # tsc --noEmit
npm run build        # vite build + esbuild the server bundle
npm run electron:build / electron:dev / build:all
npm run start        # run the built server (dist/server.cjs)
npm test             # tests/projectData.test.ts (validation + legacy SQLite reader)
npm run test:mysql   # round-trip test against MYSQL_TEST_DATABASE
npm run db:migrate   # SQLite → MySQL migration (dry run unless --apply)
npm run db:seed      # demonstration data
npm run clean
```

## 10. Known constraints

- **MySQL must be running** before `npm run dev`; the app exits with `ECONNREFUSED 127.0.0.1:3306`
  otherwise. Use `.\scripts\mysql-start.cmd` (see 2.1). Migrations and the demo accounts are created
  automatically on the next start.
- The database is a **portable server inside the project**; it holds ~400 MB of binaries plus the data
  directory, and it does not start with Windows — start it with the script each session.
- The project is **single-tenant**: one shared `ProjectState`; accounts do not own separate timetables.
- `dist/` and `dist-electron/` hold stale build output; rebuild before running the packaged app.
- No Git history was available when this file was created, so **this Change Log is the version record**.
- Hosting: the app targets local MySQL + Express/Electron. Freebuff Sites cannot run Express or MySQL,
  so a hosted deployment would need a data-layer rewrite (e.g. D1) and is out of scope.
- The Routine Assistant needs a **valid `GROQ_API_KEY` or `GEMINI_API_KEY` and an internet connection**;
  there is no offline or rule-based fallback. The AI audit still requires `GEMINI_API_KEY`.
  Provider quota/rate-limit replies surface as an in-chat message.

---

## Change Log

### v1 — 2026-12-04 — Baseline (documentation only, no code change)

- **Previous:** no project guide existed; knowledge lived in `README.md` and the source.
- **Changed:** created this document, describing the app as it stood: React 19 + Vite UI, Express
  `server.ts` with `/api/db/load`, `/api/db/save`, `/api/ai-optimize`, Electron desktop shell, MySQL 8.4
  with `001_initial_schema.sql`, SQLite→MySQL migration script, demonstration seed, solver, presets,
  JSON/CSV export, printing, Gemini audit. **No authentication existed and the app opened straight into
  the editor.** Added `AGENTS.md` pointing future sessions at this file.
- **Files:** `app.md` (new), `AGENTS.md` (new).
- **Verified:** sections cross-checked against `package.json`, `server.ts`, `vite.config.ts`,
  `database/migrations/001_initial_schema.sql`, `src/db/projectService.ts`, `src/db/mysql.ts`,
  `src/App.tsx`, `electron/main.ts`, `electron/preload.ts`.
- **Not verified:** runtime behaviour at baseline time — MySQL was not listening on `127.0.0.1:3306`, so
  the Express server could not be started.

### v2 — 2026-12-04 — Teacher/student login panel, sign-up and sessions

- **Previous:** the app rendered the timetable workspace immediately for anyone who opened it; there were
  no accounts, no sessions, and every API endpoint was public.
- **Changed:**
  - New migration `002_auth.sql` adds `users` (email unique, role CHECK `teacher`/`student`, scrypt
    `password_hash`) and `auth_sessions` (SHA-256 token hash, 7-day expiry, cascade on user delete).
    No foreign keys into project tables, because a project save deletes and re-inserts them all.
  - New `src/db/authService.ts` shared by Express and Electron: scrypt hashing with per-user salt and
    constant-time comparison, random 32-byte session tokens stored hashed, validation of name, email,
    password (≥ 8 chars) and role, duplicate-email rejection, plus `ensureDemoAccounts()` which seeds the
    teacher/student demo accounts at startup.
  - `server.ts` exposes `POST /api/auth/signup`, `POST /api/auth/signin`, `GET /api/auth/me`,
    `POST /api/auth/signout` (bearer token) and seeds demo accounts after migrations.
  - `electron/main.ts` mirrors those four calls as IPC channels guarded by the existing trusted-sender
    check (`registerDatabaseHandlers` renamed to `registerIpcHandlers`); `electron/preload.ts` exposes
    `signIn`, `signUp`, `getSessionUser`, `signOut`.
  - New `src/services/authService.ts` renderer client: IPC in Electron, `fetch` + bearer header on the
    web, token persisted in `localStorage`.
  - New `src/components/LoginPanel.tsx`: Sign In / Sign Up tabs, Teacher/Student role selector on sign-up,
    inline validation, busy/error states, and one-click demo credentials.
  - `src/App.tsx` is now gated: it restores a stored session, renders `LoginPanel` when signed out, and
    only loads or auto-saves the project after sign-in. `src/components/Header.tsx` shows the signed-in
    name, role and a sign-out button. `src/types.ts` gained `UserRole`, `AuthUser`, `AuthSession`,
    `SignUpInput`, `ElectronAuthResult` and the optional auth methods on `ElectronAPI`.
  - Roles are recorded and displayed but **not enforced**: every signed-in account keeps the full editor,
    and `/api/db/*` endpoints remain unauthenticated (unchanged by design).
- **Files:** `database/migrations/002_auth.sql`, `src/db/authService.ts`, `src/services/authService.ts`,
  `src/components/LoginPanel.tsx`, `src/App.tsx`, `src/components/Header.tsx`, `src/types.ts`,
  `server.ts`, `electron/main.ts`, `electron/preload.ts`, `app.md`, `AGENTS.md`.
- **Verified:** `npm ci` restored a previously incomplete `node_modules` (exit 0); `npm run lint`
  (`tsc --noEmit`) exit 0; `npm run build` (Vite + esbuild) exit 0.
- **Not verified:** sign-in, sign-up, session restore and sign-out could not be exercised — MySQL is not
  running on `127.0.0.1:3306`, so `npm run dev` exits with `ECONNREFUSED` before serving. The login panel
  was rendered from a frontend-only Vite server (`npx vite`, port 5173) and its Sign In / Sign Up tab
  switching was confirmed there, but the round trip through `/api/auth/*` and the `002_auth.sql` migration
  are untested at runtime. The authenticated workspace (header account chip, sign-out) was not viewable
  for the same reason.

### v3 — 2026-12-04 — Clear message when the auth API is unreachable

- **Previous:** signing in without the Express server running (for example on a plain `vite` server, or
  before MySQL is started) showed the bare message `Request failed with HTTP 404.`, because Vite's SPA
  fallback answers unknown `/api/*` paths with `index.html` and the client tried to read JSON from it.
- **Changed:** `src/services/authService.ts` detects a 404 or a non-JSON response from an auth request and
  reports that the API server is not running, naming the fix (start MySQL 8.4, run `npm run dev`, open
  `http://127.0.0.1:3000`). Applied to sign in, sign up and session restore.
- **Files:** `src/services/authService.ts`, `app.md`.
- **Verified:** `npm run lint` (`tsc --noEmit`) exit 0.
- **Not verified:** the new message was not triggered against a live stack — MySQL still is not installed
  or running on this machine, so no auth request can reach Express yet.

### v4 — 2026-12-04 — Project-local MySQL 8.4 installed; login working end to end

- **Previous:** the app could not start on this machine — no MySQL server was installed or running, so
  `npm run dev` failed with `ECONNREFUSED 127.0.0.1:3306` and every login attempt failed (HTTP 404 from the
  Vite-only preview).
- **Changed:**
  - Downloaded the official MySQL Community Server 8.4.13.1 LTS Windows ZIP (268 MB, MD5 verified) and
    extracted it into `mysql-8.4.13.1-winx64/`; initialised `mysql-data/` with `--initialize-insecure`.
  - Added `my.ini` (port 3306, bind `127.0.0.1`, utf8mb4, X plugin disabled, error log and pid file inside
    `mysql-data/`), plus `scripts/mysql-start.cmd` and `scripts/mysql-stop.cmd`.
  - Created `routine_maker` and `routine_maker_test` and the `routine_app` account (`127.0.0.1` and
    `localhost`) with the documented grants, and rewrote the `MYSQL_*` keys in `.env` to point at them
    (generated password stored only in `.env`).
  - Added the portable server paths to `.gitignore` (`mysql-8.4*/`, `mysql-data/`, `.mysql-dl.zip`).
- **Files:** `my.ini`, `scripts/mysql-start.cmd`, `scripts/mysql-stop.cmd`, `.gitignore`, `.env`
  (local only, not committed), `app.md`.
- **Verified:** server listening on `127.0.0.1:3306`; migrations `001_initial_schema.sql` and
  `002_auth.sql` applied on first start; demo accounts created; `npm run db:seed` loaded the demo timetable
  (exit 0); `POST /api/auth/signin` returns a 64-character token and user, `GET /api/auth/me` returns the
  same user, a wrong password returns 401, a duplicate email returns 409, sign-up returns a session,
  and the token is rejected (401) after `POST /api/auth/signout`; `GET /api/db/load` returns the seeded
  project; `GET /` serves the app (HTTP 200).
- **Also verified in the browser** (`http://127.0.0.1:3000`): signing in as `teacher@routine.local` opened
  the workspace with the seeded demo timetable, the header showed the account name and role, the token was
  stored, a page reload restored the session without a new sign-in, and signing out returned to the login
  panel and cleared the stored token.
- **Not verified:** the Electron desktop build was not launched.

### v5 — 2026-12-04 — Sign out is now a visible, always-on-screen button

- **Previous:** the header had a sign-out control, but it was an icon-only button (no text) sitting at the
  far right of the horizontally scrolling action toolbar. On any window narrow enough for that toolbar to
  scroll — the normal case at 100% zoom — the account chip and the icon were pushed out of view, so users
  saw no way to log out.
- **Changed:** `src/components/Header.tsx` now keeps the signed-in account block (`user.name`, role, and the
  sign-out button) **outside** the scrolling toolbar as a fixed, non-shrinking item, and the button shows a
  visible "Sign out" label next to the log-out icon (tooltip still names the account email). The toolbar
  became `flex-1 min-w-0` so only the tools scroll on narrow windows. Behaviour is unchanged: the button
  still calls `onSignOut` → `handleSignOut` in `src/App.tsx`, which clears the stored token, calls
  `POST /api/auth/signout` and returns to the login panel.
- **Files:** `src/components/Header.tsx`, `app.md`.
- **Verified:** `npm run lint` (`tsc --noEmit`) exit 0; `npm run build` exit 0.
- **Also verified in the browser** (`http://127.0.0.1:3000`): the header now renders a labelled "Sign out"
  button that stays on screen; activating it cleared the stored token, called `POST /api/auth/signout` and
  returned to the login panel, and signing back in as `teacher@routine.local` restored the workspace.
  (As in v4, the automated pointer click on the button did not register in this browser tab, so the click
  was dispatched through the DOM; the app logic itself is fine.)

### v6 — 2026-12-04 — Signing up no longer opens the dashboard; a popup asks for the new login

- **Previous:** clicking "Create account" called `signUp`, the API created the account **and** a session, and
  `LoginPanel` handed that session to `onAuthenticated`, so the new user was dropped straight into the
  timetable dashboard without ever entering their password. `POST /api/auth/signup` returned
  `201 { token, user }`.
- **Changed:**
  - `src/db/authService.ts`: `signUp` now returns the new `AuthUser` only — it no longer calls
    `createSession`, so sign-up leaves no session row and no token. Behaviour of `signIn`, `getSessionUser`
    and `signOut` is unchanged.
  - `server.ts`: `POST /api/auth/signup` responds `201 { user }` (no `token`).
  - `electron/main.ts` + `src/services/authService.ts`: the `auth:sign-up` IPC channel and the renderer
    `signUp()` return `user` instead of a session; the web path expects `{ user }` from the API.
  - `src/components/LoginPanel.tsx`: after a successful sign-up it shows an **"Account created"** modal
    (role, the new login email, "Use the password you just chose") with a **Continue to sign in** button.
    The panel also switches to the Sign In tab, prefills the email, and clears the name and both password
    fields, so the user must type the password they chose. Only a successful `signIn` calls
    `onAuthenticated`; sign-up never opens the workspace.
- **Files:** `src/db/authService.ts`, `src/services/authService.ts`, `src/components/LoginPanel.tsx`,
  `server.ts`, `electron/main.ts`, `app.md`.
- **Verified:** `npm run lint` (`tsc --noEmit`) exit 0; `npm run build` exit 0. Against the restarted dev
  server: `POST /api/auth/signup` returned `201 {"user":{…}}` with **no token**, and
  `POST /api/auth/signin` with those credentials returned `200 { token, user }`. In the browser
  (`http://127.0.0.1:3000`): signed out, opened Sign Up, created a throwaway account → the "Account created"
  popup appeared with the new email, **no workspace and no token**; "Continue to sign in" closed the popup
  and left the Sign In tab prefilled with that email and an empty password; signing in with the new
  credentials opened the workspace. The throwaway account row was then deleted and the demo teacher
  session restored.
- **Not verified:** the Electron desktop build was not launched, so the `auth:sign-up` IPC path is
  type-checked and built but not exercised at runtime.

### v7 — 2026-12-04 — Gemini-powered Routine Assistant executes tasks from chat

- **Previous:** every task needed its own panel or toolbar button — generating the routine, adding a room,
  teacher, level-term or course, moving or deleting a class, or clearing the project. The only AI feature
  was the read-only Gemini audit modal, and there was no way to drive the app with a sentence.
- **Changed:**
  - New `src/chat/types.ts` defines the typed `ChatAction` union (`generate`, `clearRoutine`,
    `resetProject`, `loadPreset`, `addRoom`, `addTeacher`, `addBatch`, `addCourse`, `deleteCourse`,
    `moveClass`, `reply`), `ChatResult`, `ChatMessage` and the request/response shapes.
  - New `src/chat/geminiResolver.ts` (backend only) builds a compact project context (days, indexed slots,
    rooms, level-terms, teachers, courses with resolved names, scheduled + unscheduled sessions, totals)
    and calls Gemini with `responseMimeType: "application/json"` and a response schema covering one flat
    action object. It uses `gemini-2.5-flash` by default (optional `GEMINI_CHAT_MODEL`), resolves names from
    the supplied context only, hand-validates every returned field into `ChatAction`, and turns invalid JSON
    into a clarifying `reply`. Gemini failures map to `ChatResolveError` with 429/502/503/504 plus a specific
    message when the API key is missing or rejected. `chatActionFromPayload()` is exported for tests.
  - New `src/chat/commands.ts` executes an action against the current `ProjectState`: `generate` applies
    `solveRoutine()` and opens the routine tab; `clearRoutine` empties routine + unscheduled; `resetProject`
    restores the starter setup; `loadPreset` deep-copies a demonstration preset; `addRoom`, `addTeacher`,
    `addBatch` and `addCourse` append entries (course creation resolves teacher/room/level-term by name and
    refuses to invent one); `deleteCourse` also removes the course's routine and unscheduled rows;
    `moveClass` reuses `validateMove()`, reports the conflict, otherwise sets `isManualOverride: true`.
  - `server.ts` adds `POST /api/chat` (validates `projectState` with `assertProjectState`, returns
    `{ action }`, and maps `ChatResolveError` to its status). `electron/main.ts` adds the equivalent
    `chat:resolve` IPC handler behind the trusted-sender check, `electron/preload.ts` exposes
    `resolveChatAction`, and `src/types.ts` adds it to `ElectronAPI`. The Gemini key never reaches the renderer.
  - New `src/services/chatService.ts` chooses IPC in Electron or `fetch('/api/chat')` in the browser and turns
    HTTP/network failures into readable messages; new `src/components/ChatWidget.tsx` is mounted in
    `src/App.tsx` for signed-in users: a floating bubble/panel with greeting, message bubbles, busy state,
    quick prompts, Enter to send, Escape to close, an error bubble with Retry, a local “Help” answer, and an
    in-chat Confirm/Cancel step before `clearRoutine`, `resetProject` or `loadPreset` run. Every executed action
    goes through `setState`, so the existing solver, validation, auto-save and Electron IPC are unchanged.
  - `package.json` now runs the chat test files too; `.env.example` documents `GEMINI_CHAT_MODEL`.
  - Added `tests/chatCommands.test.ts` (executor, all mutated states re-checked with `assertProjectState`) and
    `tests/chatResolver.test.ts` (Gemini payload → `ChatAction` mapping, invalid payload rejection).
- **Files:** `src/chat/types.ts` (new), `src/chat/geminiResolver.ts` (new), `src/chat/commands.ts` (new),
  `src/services/chatService.ts` (new), `src/components/ChatWidget.tsx` (new), `tests/chatCommands.test.ts`
  (new), `tests/chatResolver.test.ts` (new), `server.ts`, `electron/main.ts`, `electron/preload.ts`,
  `src/types.ts`, `src/App.tsx`, `package.json`, `.env.example`, `app.md`.
- **Verified:** `npm run lint` (`tsc --noEmit`) exit 0; `npm run build` exit 0; `npm test` 22/22 pass
  (11 existing project-data tests plus 14 new chat tests). Dev server restarted (server code changed) and
  `GET /` answered 200. `POST /api/chat` was called with prompts “Generate New Routine”, “What's unscheduled?”
  and “Add a room called Room 501 with capacity 45” and each returned `502`
  `Gemini rejected the configured API key…`; the server log showed Gemini’s upstream `400 API_KEY_INVALID`
  for the key in `.env`. In the browser (`http://127.0.0.1:3000`, signed in as the teacher): the Assistant
  bubble opened the dialog, “Help” was answered locally with the example list, and sending “Generate a new
  routine” displayed the red API-key error bubble with a Retry button.
- **Not verified:** no Gemini action ever came back, because the `GEMINI_API_KEY` currently in `.env` is
  rejected as invalid. So the live path Gemini → `ChatAction` → `setState` and the in-chat Confirm/Cancel
  flows were **not** exercised in the browser; the executor and payload mapping are covered only by unit
  tests. The widget was inspected through the accessibility tree, not visually. The Electron desktop build
  was not launched, so `chat:resolve` over IPC is type-checked and bundled but not exercised at runtime.

### v8 — 2026-12-04 — Update the Routine Assistant's retired default model
- **Previous:** the chat resolver defaulted to `gemini-2.5-flash`, which Gemini returned as unavailable to
  new users (`404 NOT_FOUND`), leaving the Assistant with a generic retry error.
- **Changed:** switched the resolver default and `.env.example` to `gemini-3.5-flash-lite`, the replacement
  model recommended in Gemini's response. Updated the current configuration reference above.
- **Files:** `src/chat/geminiResolver.ts`, `.env.example`, `app.md`.
- **Verified:** `npm test` (22/22 pass); `npm run lint` exit 0; restarted the development server and
  `GET /` returned 200; a synthetic “What's unscheduled?” request to `POST /api/chat` returned 200 with a
  `reply` action.
- **Not verified:** the Assistant was not manually exercised in the browser or Electron; Gemini responses
  may still be temporarily unavailable under upstream load.

### v9 — 2026-12-04 — Switch the Routine Assistant to Gemini 4 Hydrogen
- **Previous:** the chat resolver and local `.env` used Gemini 3.5 Flash-Lite.
- **Changed:** configured `gemini-4-hydrogen` for chat in `.env`, `.env.example`, and as the resolver fallback.
  Updated the current environment-variable and feature references above.
- **Files:** `src/chat/geminiResolver.ts`, `.env`, `.env.example`, `app.md`.
- **Verified:** `npm test` (22/22 pass); `npm run lint` exit 0; restarted the development server and sent a
  synthetic “What's unscheduled?” request to `POST /api/chat`, which returned 200 with a `reply` action.
- **Not verified:** browser UI and Electron IPC were not manually exercised.

### v10 — 2026-12-04 — Add Groq as the Routine Assistant provider
- **Previous:** chat requests always used Gemini, even when Groq credentials were added to `.env`.
- **Changed:** chat now uses Groq when `GROQ_API_KEY` is configured, with `GROQ_CHAT_MODEL` defaulting to
  `openai/gpt-oss-20b`; Gemini remains the fallback when no Groq key is set. Added strict JSON-schema
  response handling, provider-specific errors, and a guard against sending placeholder keys.
- **Files:** `src/chat/geminiResolver.ts`, `tests/chatResolver.test.ts`, `.env.example`, `app.md`.
- **Verified:** `npm test` (24/24 pass); `npm run lint` exit 0; app `GET /` returned 200; live `POST /api/chat`
  returned the expected placeholder-key error without sending a request to Groq.
- **Not verified:** a live Groq response; `.env` still contains the placeholder `your_groq_api_key`.

### v11 — 2026-12-04 — Stop servers and remove old SQLite backups
- **Previous:** the Express app and project-local MySQL server were running, and two dated pre-MySQL SQLite
  backup files were present in the project root.
- **Changed:** stopped the app and MySQL servers and removed the two dated backup files. Preserved `database.db`,
  MySQL binaries and MySQL data.
- **Files:** removed `database.db.pre-mysql-2026-12-03T12-23-31-228Z.bak` and
  `database.db.pre-mysql-2026-12-03T12-24-15-682Z.bak`; updated `app.md`.
- **Verified:** ports 3000 and 3306 are stopped; both backups are absent; `database.db` remains present.
- **Not verified:** restarting the app after cleanup.

### v12 — 2026-12-04 — Full app function/UI test pass; fix AI audit, chat fallback and message keys

- **Previous:** the AI Schedule Audit failed on every run (Gemini `gemini-3.8-flash` answered `503`/"high demand"
  and the server gave up at its 30 s timeout, so the modal only ever showed an error), the Routine Assistant
  failed with `429` after a few messages because Groq's free tier allows ~8000 tokens/minute and the whole
  project context is sent each turn, and the chat log logged React duplicate-key warnings.
- **Changed:**
  - `POST /api/ai-optimize` now tries the configured `GEMINI_MODEL` and then falls back to `gemini-3.6-flash`
    instead of failing, and the Gemini client timeout is 60 s (a full audit takes ~12–26 s). `AiAssistantModal`
    aborts at 75 s and says so.
  - `.env` and `.env.example` now use the working `gemini-3.6-flash` for `GEMINI_MODEL` and `GEMINI_CHAT_MODEL`
    (`gemini-3.8-flash` was over capacity; `gemini-4-hydrogen` answered `429` quota-exceeded).
  - `src/chat/geminiResolver.ts` now attempts providers in order — Groq when `GROQ_API_KEY` is set, then Gemini
    with `GEMINI_CHAT_MODEL` (default `gemini-3.6-flash`) — and only reports the last error, so a Groq rate limit
    is absorbed by Gemini instead of failing the turn. A placeholder Groq key counts as "not configured".
  - `ChatWidget` appends a message only when its id is not already in the list, removing React's
    duplicate-key warnings under `StrictMode` while keeping every bubble.
- **Files:** `server.ts`, `src/chat/geminiResolver.ts`, `src/components/ChatWidget.tsx`,
  `src/components/AiAssistantModal.tsx`, `.env`, `.env.example`, `app.md`.
- **Verified (live app on `http://127.0.0.1:3000`, MySQL 8.4, signed in as the demo teacher):**
  - Login: sign-out, demo “Use” autofill, wrong password → “Invalid email or password.”, correct sign-in;
    sign-up validation (short password, mismatched confirmation), “Account created” popup with no automatic
    session, then signing in with that new account. The QA account and its sessions were deleted afterwards.
  - Setup panels: add/delete a room, level-term and teacher (incl. teacher priority + preference matrix),
    each reflected in the table and in MySQL; add/delete a course.
  - Routine: Master/By Level-Term/By Faculty/By Room filters, class card → Reschedule modal, live conflict
    blocking (“Level-Term conflict: L1T1 already has ICE 3143…” with Move disabled), valid move applied,
    unschedule with confirmation, and the unscheduled warning banner.
  - Header: Generate Routine, loading both presets (Univ CSE, High School), JSON/CSV export buttons, Clear All.
  - Assistant: Help list answered locally, “Generate routine” (5 sessions placed, tab switched), “Add a room
    called Room 777 with capacity 30”, adding a teacher and a course by chat, moving a class (Wednesday,
    `isManualOverride: true` in MySQL), deleting a course, “What's unscheduled?” and a free-form question
    answered as text, and the Clear-routine Confirm/Cancel gate (Cancel kept 7 sessions, Confirm removed them).
  - AI Optimize: `POST /api/ai-optimize` → HTTP 200 with a full Markdown audit in ~26 s.
  - Groq→Gemini fallback: resolver called with a fetch stub returning `429` still resolved `{"type":"generate"}`.
  - `npm run lint` exit 0; `npm test` 24/24; `npm run build` exit 0; page reload restored the saved project.
- **Not verified:** the Electron desktop window (`chat:resolve` IPC), the browser Print dialog, and actual
  download files from the JSON/CSV export buttons (the click handlers run without errors, but no download was
  captured). Screenshots were not taken; UI checks used the accessibility tree and DOM.

### v13 — 2026-12-04 — Clear the stale “Could Not Be Placed” notice from the saved routine

- **Previous:** the saved project still contained the session that an earlier manual unschedule had moved to
  `unscheduled` (`"Unscheduled manually by administrator."`), so the Class Routine tab showed
  “1 Course Session Could Not Be Placed Automatically” even though the timetable had free slots.
- **Changed:** re-ran the solver through the app’s **Generate Routine** action, which rebuilt `routine` from the
  courses and cleared `unscheduled`. No source code changed.
- **Files:** `app.md`; saved project state in MySQL (routine + unscheduled tables).
- **Verified:** before regenerating, the state held 2 routine entries and 1 unscheduled session; the solver places
  3 sessions with 0 unscheduled; after clicking **Generate Routine** the banner was gone, 3 class cards were
  rendered, and `GET /api/db/load` returned `routine: 3`, `unscheduled: 0`; the state survived a page reload.
- **Not verified:** nothing outstanding — this was a data-only correction.

### v14 — 2026-12-04 — Deleting a course in the Courses panel also clears its sessions

- **Previous:** `CoursesPanel.removeCourse()` only removed the course row, leaving its `routine` and `unscheduled`
  entries in `ProjectState` (and in MySQL). The hidden rows still counted towards the saved routine and could
  re-appear as an orphan card, while the assistant's `deleteCourse` already cleaned them up.
- **Changed:** `removeCourse` now filters `routine` by `courseId` and `unscheduled` by `course.id` in the same
  `setState` update, matching `runChatAction`'s `deleteCourse`. The leftover duplicate `ICE 3143` (a 1×/week,
  3-slot course created by an earlier form test) was removed through the panel and the routine regenerated, which
  also cleared the stale “Could Not Be Placed” notice.
- **Files:** `src/components/CoursesPanel.tsx`, `app.md`; saved project state in MySQL.
- **Verified:** added a test course to the panel, generated the routine (course had 2 routine rows, total 6),
  deleted it in the panel, and `GET /api/db/load` reported no routine row without a matching course and a total
  of 4; after deleting the duplicate course and regenerating, the saved state holds 2 courses, 3 routine entries,
  0 unscheduled, the Class Routine tab shows 3 cards with no warning banner, and it stayed that way after a page
  reload. `npm run lint` exit 0, `npm test` 24/24, `npm run build` exit 0.
- **Not verified:** the Electron build (unchanged by this fix).
