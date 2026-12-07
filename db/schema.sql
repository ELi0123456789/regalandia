PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT NOT NULL,
  email           TEXT NOT NULL UNIQUE,
  password_hash   TEXT NOT NULL,
  phone           TEXT,
  street          TEXT,
  colonia         TEXT,
  postal_code     TEXT,
  municipality    TEXT,
  state           TEXT,
  emergency_name  TEXT,
  emergency_phone TEXT,
  instagram       TEXT,
  facebook        TEXT,
  tiktok          TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS products (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL,
  price       INTEGER NOT NULL CHECK (price >= 0),   -- pesos MXN
  category    TEXT NOT NULL,   -- boda, graduacion, xv, bautizos, infantiles, para-el, para-ella
  emoji       TEXT,
  description TEXT,
  image       TEXT,            -- ruta pública, ej. /img/products/1.svg
  active      INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);

-- Una mesa de regalos por usuario (versión actual del proyecto)
CREATE TABLE IF NOT EXISTS mesas (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  slug          TEXT NOT NULL UNIQUE,     -- se usa en el enlace para invitados
  event         TEXT,
  name          TEXT,
  event_date    TEXT,
  place         TEXT,
  message       TEXT,
  list_mode     TEXT NOT NULL DEFAULT 'individual',  -- individual | grupal
  group_name    TEXT,
  group_members TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS mesa_items (
  mesa_id    INTEGER NOT NULL REFERENCES mesas(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  added_at   TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (mesa_id, product_id)
);

CREATE TABLE IF NOT EXISTS orders (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        INTEGER NOT NULL REFERENCES users(id),
  mesa_id        INTEGER REFERENCES mesas(id),
  total          INTEGER NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('card','spei')),
  status         TEXT NOT NULL DEFAULT 'simulado',   -- simulado | pagado | entregado ...
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS order_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  qty        INTEGER NOT NULL CHECK (qty > 0),
  unit_price INTEGER NOT NULL
);
