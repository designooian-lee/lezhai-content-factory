# Nginx and HTTPS

Set `DOMAIN` and `CERTBOT_EMAIL` in `.env.production`.

First-time certificate issue on the server:

```sh
docker compose --env-file .env.production run --rm certbot
docker compose --env-file .env.production up -d --build
```

Renew certificates periodically:

```sh
docker compose --env-file .env.production run --rm certbot renew --webroot --webroot-path=/var/www/certbot
docker compose --env-file .env.production exec nginx nginx -s reload
```
