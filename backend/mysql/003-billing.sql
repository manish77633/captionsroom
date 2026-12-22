CREATE TABLE IF NOT EXISTS mysql_subscriptions (
  provider_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  owner_id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  plan VARCHAR(32) NOT NULL,
  provider_plan_id VARCHAR(64) NOT NULL,
  checkout_url VARCHAR(512) NOT NULL,
  status VARCHAR(24) NOT NULL,
  event_time BIGINT UNSIGNED NOT NULL DEFAULT 0,
  paid_through DATETIME(3),
  cancel_scheduled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY mysql_subscription_owner (owner_id,created_at),
  CONSTRAINT mysql_subscription_user FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS mysql_subscription_payments (
  provider_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  subscription_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  amount INT UNSIGNED NOT NULL,
  currency CHAR(3) CHARACTER SET ascii NOT NULL,
  paid_at DATETIME(3) NOT NULL,
  invoice_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin,
  KEY mysql_payment_subscription (subscription_id,paid_at),
  CONSTRAINT mysql_payment_subscription_ref FOREIGN KEY (subscription_id) REFERENCES mysql_subscriptions (provider_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
