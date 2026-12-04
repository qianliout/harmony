#!/usr/bin/env bash
# MySQL 备份：mysqldump 后上传 OSS。连接信息来自环境变量。
set -euo pipefail

BACKUP_DIR="${HARMONY_BACKUP_DIR:-/var/backups/harmony}"
OSS_BUCKET="${HARMONY_OSS_BUCKET:?set HARMONY_OSS_BUCKET}"
DB_HOST="${HARMONY_DATABASE_HOST:-127.0.0.1}"
DB_PORT="${HARMONY_DATABASE_PORT:-3306}"
DB_USER="${HARMONY_DATABASE_USER:-root}"
DB_PASSWORD="${HARMONY_DATABASE_PASSWORD:?set HARMONY_DATABASE_PASSWORD}"
DB_NAME="${HARMONY_DATABASE_NAME:-harmony}"

mkdir -p "$BACKUP_DIR"
stamp="$(date +%Y%m%d-%H%M)"
target="$BACKUP_DIR/harmony-$stamp.sql"
mysqldump -h"$DB_HOST" -P"$DB_PORT" -u"$DB_USER" -p"$DB_PASSWORD" \
  --single-transaction --routines --triggers "$DB_NAME" >"$target"
gzip -kf "$target"
ossutil cp -f "$target.gz" "oss://$OSS_BUCKET/db/$(basename "$target").gz"
ossutil sync /var/lib/harmony/uploads "oss://$OSS_BUCKET/uploads/" --update
rm -f "$target.gz"
