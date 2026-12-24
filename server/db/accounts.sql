CREATE TABLE IF NOT EXISTS account_profiles (
  user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  signature VARCHAR(96) NOT NULL DEFAULT '',
  avatar TEXT CHARACTER SET ascii,
  scene VARCHAR(24) NOT NULL DEFAULT 'frontier',
  verified_email VARCHAR(254) NULL,
  verified_steam VARCHAR(32) NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS account_challenges (
  user_id BIGINT UNSIGNED NOT NULL,
  purpose ENUM('email','reset','steam') NOT NULL,
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  address VARCHAR(254) NULL,
  expires_ms BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id, purpose),
  UNIQUE KEY (token_hash),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_steam_daily (
  user_id BIGINT UNSIGNED NOT NULL,
  sync_day DATE NOT NULL,
  minutes BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id, sync_day),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
