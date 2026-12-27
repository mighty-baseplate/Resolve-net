# Deployment

The app is one Node.js server plus a PostgreSQL database. It also needs a folder that survives restarts, because uploaded images are stored in `uploads/`. That rules out serverless hosts such as Vercel.

## Docker Compose

Put this in `.env` next to `docker-compose.yml`:

```
SESSION_SECRET=<output of: openssl rand -hex 32>
AUTHORITY_INVITE_CODE=<a code for your authority users>
VITE_GOOGLE_MAPS_API_KEY=<optional>
```

Then run `docker compose up -d --build`. The `schema` service creates or updates the tables before the app starts. The database is only reachable from the other containers, but change its password in `docker-compose.yml` if you publish the port.

## A server without Docker

```bash
npm ci
npm run build
npm run db:push
npm start
```

Set `DATABASE_URL`, `SESSION_SECRET` and the optional variables in the environment or in `.env`. Use systemd or PM2 to keep it running.

## Reverse proxy

Put HTTPS in front of the app. It trusts one proxy, so pass the original address and scheme on. Nginx, for example:

```nginx
server {
  listen 443 ssl;
  server_name example.com;

  ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;

  client_max_body_size 6m;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

## Backups

Save the database and the images together:

```bash
pg_dump "$DATABASE_URL" > resolvenet-$(date +%F).sql
tar -czf uploads-$(date +%F).tar.gz uploads/
```

## Updating

Back up, pull the new code, then run `npm ci`, `npm run build` and `npm run db:push`, and restart. `db:push` compares the tables with `shared/schema.ts` and asks before it drops anything.
