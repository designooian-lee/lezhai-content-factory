# Production Deployment

This project runs on the VPS with Docker Compose under:

```sh
/opt/apps/ai-factory
```

Public entrypoint:

```text
https://ai.lezhai.life
```

## Services

Compose starts four services:

- `app`: Node.js app, bound to `127.0.0.1:4326`
- `postgres`: private PostgreSQL database
- `redis`: private session store
- `backup`: daily database and uploads backup job

Runtime data is stored under:

```text
/opt/apps/ai-factory/data
/opt/apps/ai-factory/backups
```

## Environment

Production secrets live only on the server:

```sh
/opt/apps/ai-factory/.env.production
```

Do not commit this file. PBKDF2 password hashes in Compose env files must escape `$` as `$$`.

Required values:

```text
PUBLIC_ORIGIN=https://ai.lezhai.life
DATABASE_URL=postgres://lezhai:<password>@postgres:5432/lezhai_content_factory
REDIS_URL=redis://redis:6379
ADMIN_USERNAME=admin
ADMIN_PASSWORD_HASH=pbkdf2$$...
```

## Nginx / OpenResty

1Panel OpenResty proxies:

```text
ai.lezhai.life -> http://127.0.0.1:4326
```

Config file:

```sh
/opt/1panel/www/conf.d/ai.lezhai.life.conf
```

The site uses the existing Cloudflare Origin wildcard certificate for `*.lezhai.life`.

## Commands

Start or update:

```sh
cd /opt/apps/ai-factory
docker compose --env-file .env.production up -d
```

View status:

```sh
docker compose --env-file .env.production ps
docker compose --env-file .env.production logs -f app
```

Health check:

```sh
curl -fsS http://127.0.0.1:4326/api/health
curl -fsS https://ai.lezhai.life/api/health
```

Manual image update:

```sh
cd /opt/apps/ai-factory
docker compose --env-file .env.production pull app
docker compose --env-file .env.production up -d
```

Rollback:

```sh
cd /opt/apps/ai-factory
# Edit APP_IMAGE in .env.production to a previous GHCR SHA tag.
docker compose --env-file .env.production up -d app
```

## GitHub Actions

The deploy workflow builds and pushes:

```text
ghcr.io/designooian-lee/lezhai-content-factory:latest
ghcr.io/designooian-lee/lezhai-content-factory:<commit-sha>
```

Required repository secrets:

```text
SSH_HOST=128.241.231.62
SSH_USER=deploy
SSH_KEY=<private deploy key>
DEPLOY_PATH=/opt/apps/ai-factory
GHCR_TOKEN=<token readable by docker login on the server>
```
