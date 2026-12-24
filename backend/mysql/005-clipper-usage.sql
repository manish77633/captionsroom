CREATE TABLE IF NOT EXISTS clipper_generation_months (
  owner_id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  month_start DATE NOT NULL,
  used_seconds INT UNSIGNED NOT NULL DEFAULT 0,
  completed INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (owner_id,month_start),
  CONSTRAINT clipper_generation_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
