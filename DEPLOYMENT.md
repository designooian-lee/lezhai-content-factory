# Ubuntu + Docker + 1Panel Deployment

This project is deployed as Docker Compose services for the app, PostgreSQL, Redis, and backups. 1Panel should manage Nginx and HTTPS.

## 1. Prepare Server

Install Docker Engine and the Docker Compose plugin on Ubuntu. Docker Desktop is for local machines, not the server runtime.

Clone or upload this project to a server directory, for example:

```sh
/opt/lezhai-content-factory
```

## 2. Configure Environment

Create the production env file:

```sh
cp .env.production.example .env.production
```

Generate an admin password hash:

```sh
npm run hash-password -- "your-strong-password"
```

Set these values in `.env.production`:

```text
PUBLIC_ORIGIN=https://your-domain.com
POSTGRES_PASSWORD=your-db-password
DATABASE_URL=postgres://lezhai:your-db-password@postgres:5432/lezhai_content_factory
ADMIN_USERNAME=admin
ADMIN_PASSWORD_HASH=pbkdf2$...
BIGMODEL_API_KEY=...
```

Keep `.env.production` only on the server. Do not commit it.

## 3. Start Services

```sh
docker compose --env-file .env.production up -d --build
```

Check status:

```sh
docker compose --env-file .env.production ps
docker compose --env-file .env.production logs -f app
```

The app listens on `127.0.0.1:4326` by default. 1Panel Nginx should proxy to that local port.

## 4. Configure 1Panel Nginx

In 1Panel, create a website for your domain, enable HTTPS there, then use `nginx.conf` as the reverse proxy reference.

Important values:

```text
proxy_pass http://127.0.0.1:4326;
client_max_body_size 24m;
proxy_read_timeout 180s;
```

After Nginx is configured, visit:

```text
https://your-domain.com/api/health
```

It should return a JSON health response.

## 5. Logs

The app writes structured JSON logs to container stdout/stderr. Compose keeps logs with rotation:

```text
LOG_MAX_SIZE=10m
LOG_MAX_FILE=5
```

View logs:

```sh
docker compose --env-file .env.production logs -f app
docker compose --env-file .env.production logs -f backup
```

1Panel can also view the same container logs.

## 6. Backups

The `backup` service runs continuously and creates:

```text
backups/postgres-YYYYMMDDTHHMMSSZ.sql.gz
backups/uploads-YYYYMMDDTHHMMSSZ.tar.gz
```

Defaults:

```text
BACKUP_INTERVAL_SECONDS=86400
BACKUP_RETENTION_DAYS=14
```

Run an immediate one-off database backup:

```sh
docker compose --env-file .env.production exec postgres sh -c 'pg_dump "$DATABASE_URL" | gzip > /tmp/postgres-manual.sql.gz'
docker cp "$(docker compose --env-file .env.production ps -q postgres)":/tmp/postgres-manual.sql.gz ./backups/
```

Restore database:

```sh
gunzip -c backups/postgres-YYYYMMDDTHHMMSSZ.sql.gz | docker compose --env-file .env.production exec -T postgres psql "$DATABASE_URL"
```

Restore uploads:

```sh
docker run --rm -v lezhai-content-factory_uploads:/restore -v "$PWD/backups:/backups" alpine sh -c 'cd /restore && tar -xzf /backups/uploads-YYYYMMDDTHHMMSSZ.tar.gz --strip-components=1'
```

Adjust the volume name if your Compose project name is different.

## 7. Upgrade

```sh
git pull
docker compose --env-file .env.production up -d --build
docker compose --env-file .env.production ps
```

If the app becomes unhealthy, inspect:

```sh
docker compose --env-file .env.production logs --tail=200 app
```
