# ResolveNet

A web app for reporting local problems, like a pothole or a broken streetlight, and following them until they are fixed. Residents report and vote; authority accounts update the status.

[![CI](https://github.com/mighty-baseplate/Resolve-net/actions/workflows/ci.yml/badge.svg)](https://github.com/mighty-baseplate/Resolve-net/actions/workflows/ci.yml)

![The issue list as an authority account sees it](docs/issues.png)

## Features

- Report an issue with a description, a photo and a location
- Pick the location on a Google map, or from your browser's location if there is no Maps key
- Vote for an issue, once per person, and take the vote back
- Filter by status and sort by votes or date
- Authority accounts move an issue from reported to in progress to resolved
- The list refreshes every 30 seconds

## Run it with Docker

```bash
git clone https://github.com/mighty-baseplate/Resolve-net.git
cd Resolve-net
echo "SESSION_SECRET=$(openssl rand -hex 32)" > .env
docker compose up --build
```

Open http://localhost:3000. This starts Postgres, creates the tables and runs the app.

## Run it without Docker

You need Node.js 22 or newer and a Postgres database, local or hosted.

```bash
npm install
cp .env.example .env    # then set DATABASE_URL
npm run db:push         # creates or updates the tables
npm run dev
```

| Variable | Needed | What it does |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection string |
| `SESSION_SECRET` | in production | Signs the login cookies |
| `AUTHORITY_INVITE_CODE` | no | Code people enter to register an authority account. Empty means nobody can |
| `VITE_GOOGLE_MAPS_API_KEY` | no | Shows a map on the report form. Read when the client is built |
| `PORT` | no | Defaults to 3000 |

For a production build, run `npm run build` and `npm start`. [DEPLOYMENT.md](DEPLOYMENT.md) has the rest.

## Tests

The tests start the server and call the API like a browser would. They need an empty database of their own.

```bash
export TEST_DATABASE_URL=postgresql://user:password@localhost:5432/resolvenet_test
DATABASE_URL=$TEST_DATABASE_URL npm run db:push
npm test
```

## API

Everything except registering and logging in needs a login.

| Method and path | What it does |
|---|---|
| `POST /api/register` | Create an account and log in |
| `POST /api/login` | Log in |
| `POST /api/logout` | Log out |
| `GET /api/user` | The logged-in user |
| `GET /api/issues` | All issues, newest first |
| `POST /api/issues` | Report an issue |
| `POST /api/issues/:id/vote` | Vote with `{"increment": true}`, take it back with `false` |
| `PATCH /api/issues/:id/status` | Change the status, authority accounts only |
| `POST /api/upload` | Upload a JPEG, PNG, GIF or WebP up to 5 MB |

## Built with

React, TypeScript, Vite, Tailwind CSS, Radix UI and TanStack Query in the browser. Express, Passport, Drizzle ORM and PostgreSQL on the server. [ARCHITECTURE.md](ARCHITECTURE.md) explains how they fit together.

## License

MIT, see [LICENSE](LICENSE).
