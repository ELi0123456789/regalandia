# Regalandia – Mesa de Regalos Digital

Frontend (HTML/CSS/JS) + backend Node.js/Express + base de datos SQLite.

## Cómo encenderlo (primera vez)
1. Instala **Node.js 22.13 o superior** (ya trae SQLite integrado) (https://nodejs.org, versión LTS).
2. Abre una terminal dentro de esta carpeta y ejecuta:
   ```
   npm install
   cp .env.example .env      (en Windows: copy .env.example .env)
   npm start
   ```
3. Abre **http://localhost:3000** en el navegador.

La base de datos `db/regalandia.db` se crea sola al arrancar, con las tablas
de `db/schema.sql` y los 46 productos de `db/products.json`.

## Cómo está conectado todo
```
Navegador (public/index.html + script.js)
      │  fetch('/api/...')
      ▼
server.js (Express)  ──►  db/index.js  ──►  db/regalandia.db (SQLite)
```
| Acción en la página        | Endpoint                        | Tabla(s)                |
|----------------------------|---------------------------------|-------------------------|
| Cargar catálogo            | GET /api/products               | products                |
| Crear cuenta / iniciar     | POST /api/auth/register · login | users                   |
| Datos de la mesa           | GET/PUT /api/mesa               | mesas                   |
| Corazón ♡ (agregar/quitar) | POST/DELETE /api/mesa/items/:id | mesa_items              |
| Enlace para invitados      | GET /api/mesa/public/:slug      | mesas + mesa_items      |
| Pagar (simulado)           | POST /api/orders                | orders + order_items    |

Notas: la sesión va en una cookie httpOnly (JWT); las contraseñas se guardan
con bcrypt; el precio del pedido se calcula en el servidor, no en el navegador;
**nunca se envían ni guardan datos de tarjeta** (el pago es una simulación).
El carrito sigue en `localStorage` hasta que se paga.

## Ver / editar la base de datos
Instala "DB Browser for SQLite" (https://sqlitebrowser.org) y abre `db/regalandia.db`.
Para cambiar el catálogo edita `db/products.json` y corre `npm run seed`.

## Imágenes de productos
`public/img/products/<id>.svg` (una por producto, generadas con `npm run images`).
Para usar fotos reales: guarda `<id>.jpg` en esa carpeta y cambia la extensión en
`db/index.js` (`/img/products/${p.id}.svg` → `.jpg`), luego `npm run seed`.

## Para publicarlo en internet
Necesita un hosting con Node (Render, Railway, Fly.io…). Define `JWT_SECRET`
y `NODE_ENV=production`, y usa un disco persistente para `db/regalandia.db`
(o migra a PostgreSQL/MySQL; el esquema SQL es casi igual).

## Publicar gratis en Render (con render.yaml)
1. Sube el contenido de esta carpeta a un repositorio de GitHub.
2. En render.com: New + → Blueprint → elige el repositorio → Apply.
3. Cuando diga "Live", tu sitio queda en https://regalandia.onrender.com (o similar).
Aviso: en el plan gratis los datos (cuentas, mesas, pedidos) se borran al reiniciar el servidor.

## Cambiar logo e imágenes
- Logo: `public/img/logo.svg`.
- Fotos de productos: ver `IMAGENES.md` (se nombran `<id>.jpg`).
