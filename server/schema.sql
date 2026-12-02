CREATE TABLE IF NOT EXISTS draws (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  share_code VARCHAR(24) NOT NULL,
  manage_token_hash CHAR(64) NOT NULL,
  title VARCHAR(60) NOT NULL,
  mode ENUM('color', 'event', 'number', 'date', 'person', 'group', 'yesno', 'custom') NOT NULL DEFAULT 'color',
  allow_duplicate_results BOOLEAN NOT NULL DEFAULT FALSE,
  allow_multiple_entries BOOLEAN NOT NULL DEFAULT FALSE,
  max_entries_per_participant INT UNSIGNED NOT NULL DEFAULT 1,
  participant_limit INT UNSIGNED NOT NULL,
  status ENUM('open', 'closed') NOT NULL DEFAULT 'open',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_draws_share_code (share_code),
  UNIQUE KEY uk_draws_manage_token_hash (manage_token_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS draw_options (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  draw_id BIGINT UNSIGNED NOT NULL,
  label VARCHAR(100) NOT NULL,
  color CHAR(7) NOT NULL,
  random_order DOUBLE NOT NULL,
  assigned_count INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_options_available (draw_id, assigned_count, random_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS draw_entries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  draw_id BIGINT UNSIGNED NOT NULL,
  option_id BIGINT UNSIGNED NOT NULL,
  participant_name VARCHAR(40) NOT NULL,
  participant_token_hash CHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_entry_participant (draw_id, participant_token_hash),
  KEY idx_entries_option (option_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
