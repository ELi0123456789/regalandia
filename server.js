const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');

try { process.loadEnvFile?.(path.join(__dirname, '.env')); } catch {}   // Node 20.12+; si no hay .env no pasa nada
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'solo-para-desarrollo-cambialo';
if (!process.env.JWT_SECRET) console.warn('⚠️  Define JWT_SECRET en .env antes de publicar el sitio.');

const app = express();
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- helpers ----------
const clean = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const publicUser = u => ({
  id: u.id, name: u.name, email: u.email, phone: u.phone,
  address: { street: u.street, colonia: u.colonia, postalCode: u.postal_code, municipality: u.municipality, state: u.state },
  emergencyContact: { name: u.emergency_name, phone: u.emergency_phone },
  social: { instagram: u.instagram, facebook: u.facebook, tiktok: u.tiktok }
});
function setSession(res, user) {
  const token = jwt.sign({ uid: user.id }, JWT_SECRET, { expiresIn: '7d' });
  res.cookie('rg_token', token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 7 * 864e5 });
}
function auth(req, res, next) {
  try {
    const { uid } = jwt.verify(req.cookies.rg_token, JWT_SECRET);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
    if (!user) throw new Error();
    req.user = user; next();
  } catch { res.status(401).json({ error: 'Inicia sesión para continuar.' }); }
}
function getOrCreateMesa(userId) {
  let m = db.prepare('SELECT * FROM mesas WHERE user_id = ?').get(userId);
  if (!m) {
    const slug = crypto.randomBytes(5).toString('hex');
    db.prepare('INSERT INTO mesas (user_id, slug) VALUES (?, ?)').run(userId, slug);
    m = db.prepare('SELECT * FROM mesas WHERE user_id = ?').get(userId);
  }
  return m;
}
const mesaPayload = m => ({
  slug: m.slug, event: m.event || '', name: m.name || '', date: m.event_date || '', place: m.place || '',
  message: m.message || '', listMode: m.list_mode, groupName: m.group_name || '', groupMembers: m.group_members || '',
  products: db.prepare(`SELECT p.id, p.name, p.price, p.image AS img, p.description AS "desc"
    FROM mesa_items i JOIN products p ON p.id = i.product_id WHERE i.mesa_id = ? ORDER BY i.added_at`).all(m.id)
});

// ---------- catálogo ----------
app.get('/api/products', (req, res) => {
  res.json(db.prepare(`SELECT id, name, price, category AS cat, emoji, description AS "desc", image AS img
    FROM products WHERE active = 1 ORDER BY id`).all());
});

// ---------- auth ----------
app.post('/api/auth/register', (req, res) => {
  const b = req.body || {};
  const email = clean(b.email, 120).toLowerCase();
  const name = clean(b.name, 80);
  if (name.length < 2) return res.status(400).json({ error: 'Escribe tu nombre completo.' });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'Correo no válido.' });
  if (String(b.password || '').length < 6) return res.status(400).json({ error: 'La contraseña debe tener mínimo 6 caracteres.' });
  if (!/^\d{10}$/.test(clean(b.phone))) return res.status(400).json({ error: 'El teléfono debe tener 10 dígitos.' });
  if (!/^\d{5}$/.test(clean(b.address?.postalCode))) return res.status(400).json({ error: 'El código postal debe tener 5 dígitos.' });
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return res.status(409).json({ error: 'Ya existe una cuenta con ese correo. Inicia sesión.' });

  const a = b.address || {}, e = b.emergencyContact || {}, s = b.social || {};
  const info = db.prepare(`INSERT INTO users (name,email,password_hash,phone,street,colonia,postal_code,municipality,state,
      emergency_name,emergency_phone,instagram,facebook,tiktok)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    name, email, bcrypt.hashSync(String(b.password), 10), clean(b.phone), clean(a.street, 120), clean(a.colonia, 80),
    clean(a.postalCode), clean(a.municipality, 80), clean(a.state, 80), clean(e.name, 80), clean(e.phone),
    clean(s.instagram, 100), clean(s.facebook, 120), clean(s.tiktok, 100));
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  setSession(res, user);
  res.status(201).json({ user: publicUser(user) });
});

app.post('/api/auth/login', (req, res) => {
  const email = clean(req.body?.email, 120).toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(String(req.body?.password || ''), user.password_hash))
    return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
  setSession(res, user);
  res.json({ user: publicUser(user) });
});

app.post('/api/auth/logout', (req, res) => { res.clearCookie('rg_token'); res.json({ ok: true }); });
app.get('/api/auth/me', auth, (req, res) => res.json({ user: publicUser(req.user) }));

// ---------- mesa de regalos ----------
app.get('/api/mesa', auth, (req, res) => res.json(mesaPayload(getOrCreateMesa(req.user.id))));

app.put('/api/mesa', auth, (req, res) => {
  const m = getOrCreateMesa(req.user.id), b = req.body || {};
  db.prepare(`UPDATE mesas SET event=?, name=?, event_date=?, place=?, message=?, list_mode=?, group_name=?, group_members=?,
      updated_at=datetime('now') WHERE id=?`).run(
    clean(b.event, 30), clean(b.name, 70), clean(b.date, 10), clean(b.place, 90), clean(b.message, 220),
    b.listMode === 'grupal' ? 'grupal' : 'individual', clean(b.groupName, 70), clean(b.groupMembers, 180), m.id);
  res.json(mesaPayload(db.prepare('SELECT * FROM mesas WHERE id = ?').get(m.id)));
});

app.post('/api/mesa/items/:pid', auth, (req, res) => {
  const m = getOrCreateMesa(req.user.id);
  if (!db.prepare('SELECT 1 FROM products WHERE id = ? AND active = 1').get(req.params.pid)) return res.status(404).json({ error: 'Producto no encontrado.' });
  db.prepare('INSERT OR IGNORE INTO mesa_items (mesa_id, product_id) VALUES (?, ?)').run(m.id, req.params.pid);
  res.json(mesaPayload(m));
});
app.delete('/api/mesa/items/:pid', auth, (req, res) => {
  const m = getOrCreateMesa(req.user.id);
  db.prepare('DELETE FROM mesa_items WHERE mesa_id = ? AND product_id = ?').run(m.id, req.params.pid);
  res.json(mesaPayload(m));
});

// Vista pública para invitados (sin login)
app.get('/api/mesa/public/:slug', (req, res) => {
  const m = db.prepare('SELECT * FROM mesas WHERE slug = ?').get(req.params.slug);
  if (!m) return res.status(404).json({ error: 'Mesa no encontrada.' });
  const { slug, ...pub } = mesaPayload(m);
  res.json(pub);
});

// ---------- pedidos (pago SIMULADO: nunca se reciben datos de tarjeta) ----------
app.post('/api/orders', auth, (req, res) => {
  const { items, method, mesaSlug } = req.body || {};
  if (!['card', 'spei'].includes(method)) return res.status(400).json({ error: 'Método de pago no válido.' });
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: 'El carrito está vacío.' });

  const getP = db.prepare('SELECT id, price FROM products WHERE id = ? AND active = 1');
  const lines = [];
  for (const it of items) {
    const p = getP.get(Number(it.id)), qty = Math.floor(Number(it.qty));
    if (!p || !(qty > 0) || qty > 99) return res.status(400).json({ error: 'Carrito con datos no válidos.' });
    lines.push({ id: p.id, qty, price: p.price });          // el precio se toma de la BD, no del navegador
  }
  const total = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const mesa = mesaSlug ? db.prepare('SELECT id FROM mesas WHERE slug = ?').get(String(mesaSlug)) : null;

  const orderId = db.transaction(() => {
    const id = db.prepare('INSERT INTO orders (user_id, mesa_id, total, payment_method) VALUES (?,?,?,?)')
      .run(req.user.id, mesa?.id ?? null, total, method).lastInsertRowid;
    const ins = db.prepare('INSERT INTO order_items (order_id, product_id, qty, unit_price) VALUES (?,?,?,?)');
    lines.forEach(l => ins.run(id, l.id, l.qty, l.price));
    return id;
  })();
  res.status(201).json({ orderId, total, status: 'simulado' });
});

app.get('/api/orders', auth, (req, res) => {
  res.json(db.prepare('SELECT id, total, payment_method, status, created_at FROM orders WHERE user_id = ? ORDER BY id DESC').all(req.user.id));
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));
app.listen(PORT, () => console.log(`Regalandia lista en http://localhost:${PORT}`));
