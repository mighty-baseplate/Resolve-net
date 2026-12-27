# Architecture

One Node.js process serves both the API and the built client. PostgreSQL holds everything except the uploaded images, which are files on disk.

```
Browser (React)
   │  JSON over HTTP, session cookie
   ▼
Express server
   ├── /api/*       accounts, issues, votes, uploads
   ├── /uploads/*   uploaded images
   └── /*           the client (Vite in development, dist/public in production)
   │
   ▼
PostgreSQL: users, issues, votes, session
```

## Folders

```
client/src/
  pages/        auth, issue list, report form
  components/   location picker, and ui/ for the Radix-based parts
  hooks/        login state, toasts
  lib/          API requests, protected routes
server/
  index.ts      starts the server
  app.ts        builds the Express app, logging, error handling
  auth.ts       registration, login, sessions
  routes.ts     issues, votes, uploads
  uploads.ts    checks and stores images
  storage.ts    database queries
  db.ts         database connection
shared/
  schema.ts     tables and input rules, used by both sides
tests/          API tests
```

## How the main parts work

**Accounts.** Passwords are hashed with scrypt and a salt per user. A login creates a session in Postgres, so a restart does not log anyone out. The server only ever sends back a user's id, name and role. Authority accounts need the invite code from `AUTHORITY_INVITE_CODE`.

**Votes.** The `votes` table has one row per person and issue, with both as the primary key, so the database itself refuses a second vote. The total on the issue changes in the same transaction.

**Uploads.** Only logged-in users can upload. The server looks at the first bytes of the file to see if it is an image, then picks the file name and extension itself.

**Input.** The Zod rules in `shared/schema.ts` run in the form and again on the server.

**Updates.** The client asks for the list again every 30 seconds and after each change.

## Security

- Session cookies are `HttpOnly` and `SameSite=Lax`, and `Secure` over HTTPS
- Login and registration are limited to 20 tries per 15 minutes and address
- Drizzle sends values as query parameters, never as part of the SQL

## Ideas for later

- A map of all issues
- Comments
- Email when an issue changes status
- Object storage for images, so more than one server can run
