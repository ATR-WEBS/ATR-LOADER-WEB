# ATR Loader — Panel web

Es la página donde **administro mis licencias** del atr-loader desde el navegador.

🔗 **En línea:** `https://atr-loader-web.anhuarruiz.workers.dev`

---

## ¿Para qué sirve?

Desde aquí puedo, con unos clics:
- **Crear** una licencia nueva (una por servidor).
- **Revocar** una licencia (deja de funcionar al instante).
- **Resetear la IP** de una licencia (si cambié de servidor).
- Ver los **módulos** publicados y los **eventos** (quién validó y desde qué IP).

---

## Cómo entro

1. Abro `https://atr-loader-web.anhuarruiz.workers.dev`
2. En **URL del Worker** escribo: `https://atr-loader.anhuarruiz.workers.dev`
3. Pongo mi **contraseña del panel**.
4. Entrar.

> La sesión dura 8 horas y luego pide la contraseña otra vez.

---

## ¿Es seguro que esta web sea pública?

Sí. Esta página **no guarda ninguna contraseña ni clave secreta**: solo es un
formulario bonito que le pregunta al backend. Toda la seguridad está en el
backend y en mi contraseña. Por eso el repositorio puede ser público sin riesgo.

---

## (Avanzado) Actualizar la web

Normalmente se lo pido a Claude. El sitio es estático (HTML/CSS/JS, sin build) y
se publica con:

```bash
npx wrangler deploy
```
