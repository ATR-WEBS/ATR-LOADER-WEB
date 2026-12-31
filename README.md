# ATR Loader — Panel web

Panel de administración del [atr-loader](https://github.com/ATR-WEBS): crea y
revoca claves de licencia, ve los servidores y su IP, reasigna IP y consulta los
eventos de validación y los módulos publicados.

Es un sitio **estático** (HTML/CSS/JS, sin build). **No contiene secretos**: pide
la contraseña al entrar y habla con el Worker, que es quien valida. Por eso este
repositorio puede ser público sin riesgo.

## Cómo funciona

- Al entrar, introduces la **URL de tu Worker** y la **contraseña** del panel
  (el secret `ADMIN_PASSWORD` del Worker).
- El Worker devuelve un token de sesión (caduca a las 8 h) que el navegador
  guarda solo en `sessionStorage`. Nada se escribe en el código.

## Desarrollo local

Sirve la carpeta con cualquier servidor estático, por ejemplo:

```bash
python -m http.server 5500
```

Abre http://localhost:5500 y usa la URL de tu `wrangler dev`
(http://localhost:8787) y la contraseña de `.dev.vars`.

## Despliegue (Cloudflare Pages)

1. Sube este repo a GitHub (`ATR-LOADER-WEB`).
2. En Cloudflare → Pages → *Connect to Git* → elige el repo.
3. Build command: *(ninguno)*. Output directory: `/` (la raíz).
4. Cada `push` despliega automáticamente.

Después, en el Worker, pon `ADMIN_ORIGIN` con la URL de Pages (p. ej.
`https://atr-loader-web.pages.dev`) para restringir el CORS a tu panel:

```bash
npx wrangler secret put ADMIN_PASSWORD     # contraseña del panel
# ADMIN_ORIGIN puede ir como var en wrangler.toml o como secret
```

## Seguridad

- La fuerza del panel está en la contraseña: usa una **larga y única**.
- El panel nunca ve la clave privada de firma ni descifra módulos; eso es solo
  del empaquetador local y el loader.
