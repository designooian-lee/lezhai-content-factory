set -eu

mkdir -p /backups

interval="${BACKUP_INTERVAL_SECONDS:-86400}"
retention_days="${BACKUP_RETENTION_DAYS:-14}"

while true; do
  timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
  db_target="/backups/postgres-${timestamp}.sql.gz"
  uploads_target="/backups/uploads-${timestamp}.tar.gz"

  echo "{\"time\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\",\"level\":\"info\",\"event\":\"backup_started\"}"
  pg_dump "$DATABASE_URL" | gzip > "$db_target"

  if [ -d /app/uploads ]; then
    tar -czf "$uploads_target" -C /app uploads
  fi

  find /backups -type f -name "*.gz" -mtime +"$retention_days" -delete
  echo "{\"time\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\",\"level\":\"info\",\"event\":\"backup_finished\",\"database\":\"$db_target\",\"uploads\":\"$uploads_target\"}"

  sleep "$interval"
done
