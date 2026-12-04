# Smart Routine Management System

Academic timetable generator built with React, Vite, Express, Electron, and Oracle MySQL Server 8.4.

## Requirements for Windows development

- Node.js LTS and npm
- Oracle MySQL Server 8.4 running locally
- A Google Gemini API key for the AI timetable audit

## Configure MySQL

Open MySQL Workbench or a MySQL command prompt as an administrator and create the development database and application account:

```sql
CREATE DATABASE routine_maker
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

CREATE USER 'routine_app'@'127.0.0.1'
  IDENTIFIED BY 'replace_with_a_local_database_password';

GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
  ON routine_maker.*
  TO 'routine_app'@'127.0.0.1';

CREATE DATABASE routine_maker_test
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
  ON routine_maker_test.*
  TO 'routine_app'@'127.0.0.1';
```

The application applies versioned schema migrations at startup. The canonical initial SQL schema is [database/migrations/001_initial_schema.sql](./database/migrations/001_initial_schema.sql). Run `npm run db:seed` once to add the demonstration schedule; it refuses to seed tables that already contain data.

For MySQL's default `caching_sha2_password` authentication, the backend allows RSA public-key retrieval only when `MYSQL_HOST` is a loopback address. For a remote MySQL host, configure TLS or pin the server public key instead.

## Configure environment variables

From the project directory, create a local `.env` file:

```powershell
Copy-Item .env.example .env
```

Set `MYSQL_PASSWORD` and `GEMINI_API_KEY` in `.env`. Never commit `.env` or include it in a project ZIP. The frontend does not receive either secret; Express/Electron main process reads environment values.

## Install and start the web application

```powershell
npm ci
npm run dev
```

Open <http://127.0.0.1:3000>. The Express server binds to `127.0.0.1` and serves the React/Vite development application and API.

## Start the Electron desktop app

Use two PowerShell terminals from the project directory:

Terminal 1:

```powershell
npm run dev
```

Terminal 2:

```powershell
npm run electron:dev
```

Electron's main process connects directly to MySQL through the shared project service. The renderer uses only the preload IPC API and never receives database credentials.

## SQLite migration

The migration command defaults to a read-only dry run:

```powershell
npm run db:migrate
```

To migrate a specific SQLite database, add `--input`:

```powershell
npm run db:migrate -- --input "C:\path\to\database.db"
```

Only after reviewing the dry-run counts and confirming that the configured MySQL database is empty, run:

```powershell
npm run db:migrate -- --input "C:\path\to\database.db" --apply
```

The apply operation makes a timestamped byte-for-byte SQLite backup, imports inside a MySQL transaction, verifies the imported project state, and leaves the original SQLite file untouched. It refuses to overwrite a MySQL database containing project data.

## Useful commands

```powershell
npm run lint
npm run build
npm run electron:build
npm run db:seed
npm test
npm run test:mysql
```

`npm run test:mysql` requires the separate, empty `MYSQL_TEST_DATABASE` database configured in `.env`. The script refuses to run against the application database and cleans up its test records after a successful round-trip.

## Gemini AI

The AI timetable audit uses a real Gemini API request through Express. It requires internet access and a valid `GEMINI_API_KEY` in the backend `.env`. The key is never sent to the frontend. Quota, network, invalid-key, and timeout errors are returned as user-facing messages.

## Existing features

Routine generation, teacher preferences, manual rescheduling, presets, JSON import/export, CSV export, and printing remain in the React UI. Gemini AI remains an online feature.

## Project transfer

Transfer source code with `package.json`, `package-lock.json`, `.env.example`, SQL migrations, `database/seed.sql`, and this README. Do not include `.env`, API keys, MySQL passwords, `node_modules`, or private database dumps. On the other Windows PC, install Node.js LTS and MySQL Server 8.4, configure its own `.env`, and run `npm ci`.
