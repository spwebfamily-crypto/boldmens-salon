-- Bold Collection store (SumUp). Import once in phpMyAdmin, then set price_cents and
-- quantity for each variant. A variant with price_cents = 0 is hidden from the store.
-- Prices are in cents: 25,00 € = 2500.
-- quantity = units free to sell RIGHT NOW. Units reserved by open payments and units
-- already paid but not yet collected are already taken out of it, so when you count the
-- shelf, subtract the paid orders that are still waiting for pickup.

CREATE TABLE IF NOT EXISTS variants (
  variant_id   VARCHAR(64)  NOT NULL PRIMARY KEY,
  price_cents  INT UNSIGNED NOT NULL DEFAULT 0,
  quantity     INT          NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS orders (
  id                INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  reference         VARCHAR(16)  NOT NULL UNIQUE,
  status            ENUM('pending','paid','cancelled','expired') NOT NULL DEFAULT 'pending',
  amount_cents      INT UNSIGNED NOT NULL,
  customer_name     VARCHAR(120) NOT NULL,
  customer_email    VARCHAR(190) NOT NULL,
  customer_phone    VARCHAR(25)  NOT NULL,
  language          CHAR(2)      NOT NULL DEFAULT 'PT',
  sumup_checkout_id VARCHAR(64)  NULL UNIQUE,
  transaction_code  VARCHAR(64)  NULL,
  created_at        DATETIME     NOT NULL,
  expires_at        DATETIME     NOT NULL,
  paid_at           DATETIME     NULL,
  notified_at       DATETIME     NULL,
  stock_warning     TINYINT(1)   NOT NULL DEFAULT 0,
  client_ip         VARCHAR(45)  NULL,
  INDEX idx_pending (status, expires_at),
  INDEX idx_customer (customer_email, status),
  INDEX idx_ip (client_ip, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS order_lines (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id         INT UNSIGNED NOT NULL,
  variant_id       VARCHAR(64)  NOT NULL,
  quantity         INT          NOT NULL, -- signed: stock arithmetic must allow negatives
  unit_price_cents INT UNSIGNED NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id),
  FOREIGN KEY (variant_id) REFERENCES variants(variant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO variants (variant_id, price_cents, quantity) VALUES
  ('bone-creme', 0, 0),
  ('bone-preto', 0, 0),
  ('meias-bold', 0, 0),
  ('casaco-preto-s', 0, 0), ('casaco-preto-m', 0, 0), ('casaco-preto-l', 0, 0), ('casaco-preto-xl', 0, 0),
  ('casaco-creme-s', 0, 0), ('casaco-creme-m', 0, 0), ('casaco-creme-l', 0, 0), ('casaco-creme-xl', 0, 0),
  ('t-shirt-preta-s', 0, 0), ('t-shirt-preta-m', 0, 0), ('t-shirt-preta-l', 0, 0), ('t-shirt-preta-xl', 0, 0),
  ('t-shirt-creme-s', 0, 0), ('t-shirt-creme-m', 0, 0), ('t-shirt-creme-l', 0, 0), ('t-shirt-creme-xl', 0, 0);
