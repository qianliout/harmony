CREATE TABLE IF NOT EXISTS app_user (
  id         BIGINT NOT NULL AUTO_INCREMENT,
  nickname   VARCHAR(64) NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL DEFAULT 0,
  updated_at BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS person (
  id            BIGINT NOT NULL AUTO_INCREMENT,
  owner_id      BIGINT NOT NULL DEFAULT 0,
  name          VARCHAR(64) NOT NULL DEFAULT '',
  remark        VARCHAR(64) NOT NULL DEFAULT '',
  name_pinyin   VARCHAR(256) NOT NULL DEFAULT '',
  name_initials VARCHAR(64) NOT NULL DEFAULT '',
  created_at    BIGINT NOT NULL DEFAULT 0,
  updated_at    BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uk_person_owner_name (owner_id, name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS book (
  id          BIGINT NOT NULL AUTO_INCREMENT,
  owner_id    BIGINT NOT NULL DEFAULT 0,
  name        VARCHAR(64) NOT NULL DEFAULT '',
  category    VARCHAR(32) NOT NULL DEFAULT 'renqing',
  description VARCHAR(255) NOT NULL DEFAULT '',
  occurred_on VARCHAR(10) NOT NULL DEFAULT '',
  created_at  BIGINT NOT NULL DEFAULT 0,
  updated_at  BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_book_owner_name (owner_id, name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS record (
  id          BIGINT NOT NULL AUTO_INCREMENT,
  owner_id    BIGINT NOT NULL DEFAULT 0,
  person_id   BIGINT NOT NULL DEFAULT 0,
  book_id     BIGINT NOT NULL DEFAULT 0,
  direction   VARCHAR(8) NOT NULL DEFAULT 'in',
  amount_cent BIGINT NOT NULL DEFAULT 0,
  matter      VARCHAR(255) NOT NULL DEFAULT '',
  note        VARCHAR(255) NOT NULL DEFAULT '',
  occurred_on VARCHAR(10) NOT NULL DEFAULT '',
  created_at  BIGINT NOT NULL DEFAULT 0,
  updated_at  BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_record_owner_person (owner_id, person_id, occurred_on),
  KEY idx_record_owner_book (owner_id, book_id, occurred_on),
  KEY idx_record_owner_direction (owner_id, direction, occurred_on),
  CONSTRAINT ck_record_direction CHECK (direction IN ('in', 'out')),
  CONSTRAINT ck_record_amount CHECK (amount_cent >= 0),
  CONSTRAINT ck_record_in_has_book CHECK (direction <> 'in' OR book_id > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS recognize_task (
  id            BIGINT NOT NULL AUTO_INCREMENT,
  owner_id      BIGINT NOT NULL DEFAULT 0,
  image_path    VARCHAR(512) NOT NULL DEFAULT '',
  image_sha256  VARCHAR(64) NOT NULL DEFAULT '',
  image_size    BIGINT NOT NULL DEFAULT 0,
  status        VARCHAR(16) NOT NULL DEFAULT 'pending',
  provider      VARCHAR(32) NOT NULL DEFAULT '',
  model         VARCHAR(64) NOT NULL DEFAULT '',
  raw_response  MEDIUMTEXT NOT NULL,
  items         MEDIUMTEXT NOT NULL,
  sum_cent      BIGINT NOT NULL DEFAULT 0,
  error_message VARCHAR(512) NOT NULL DEFAULT '',
  committed     VARCHAR(8) NOT NULL DEFAULT 'false',
  created_at    BIGINT NOT NULL DEFAULT 0,
  updated_at    BIGINT NOT NULL DEFAULT 0,
  finished_at   BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_recognize_task_owner_created (owner_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO app_user (id, nickname, created_at, updated_at)
VALUES (1, '本机用户', ROUND(UNIX_TIMESTAMP(NOW(3)) * 1000), ROUND(UNIX_TIMESTAMP(NOW(3)) * 1000))
ON DUPLICATE KEY UPDATE nickname = VALUES(nickname);
