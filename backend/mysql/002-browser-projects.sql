CREATE TABLE IF NOT EXISTS browser_projects (
  id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  owner_id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(100) NOT NULL,
  editor JSON NOT NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 0,
  media_key VARCHAR(92) CHARACTER SET ascii COLLATE ascii_bin,
  duration DOUBLE,
  archived_at DATETIME(3),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  active_owner CHAR(24) CHARACTER SET ascii COLLATE ascii_bin,
  CONSTRAINT browser_projects_active_slot CHECK (
    (archived_at IS NULL AND active_owner IS NOT NULL AND active_owner=owner_id)
    OR (archived_at IS NOT NULL AND active_owner IS NULL)
  ),
  UNIQUE KEY browser_projects_active_owner (active_owner),
  KEY browser_projects_recent (owner_id,updated_at,id),
  CONSTRAINT browser_projects_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS browser_generation_months (
  owner_id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  month_start DATE NOT NULL,
  used_seconds INT UNSIGNED NOT NULL DEFAULT 0,
  completed INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (owner_id,month_start),
  CONSTRAINT browser_generation_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
