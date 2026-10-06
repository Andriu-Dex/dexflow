# Variables de entorno de DexFlow

Las implementaciones de compatibilidad JSON no añaden proveedores ni secretos nuevos. Requieren las
mismas variables generales de DexFlow.

## Obligatorias

| Variable | Uso |
|---|---|
| `DATABASE_URL` | Conexión PostgreSQL. |
| `JWT_SECRET` | Firma de sesiones y tokens temporales. |

## Obligatorias en producción

| Variable | Uso |
|---|---|
| `NODE_ENV=production` | Activa validaciones de producción. |
| `APP_BASE_URL` | URL pública HTTPS usada en enlaces. |
| `UPSTASH_REDIS_REST_URL` | Rate limiting compartido. |
| `UPSTASH_REDIS_REST_TOKEN` | Credencial de Upstash Redis. |
| `CRON_SECRET` | Autorización de tareas programadas. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Envío de invitaciones y recuperación. |

## Según las funciones habilitadas

| Variable | Uso |
|---|---|
| `SMTP_FROM` | Remitente visible; usa `SMTP_USER` si se omite. |
| `GOOGLE_CLIENT_ID` | Inicio de sesión con Google. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Adjuntos privados. |
| `GEOAPIFY_API_KEY` | Autocompletado de direcciones; el texto libre funciona sin ella. |
| `CORS_ORIGINS` | Orígenes permitidos separados por comas. |
| `PORT` | Puerto local; por defecto `3001`. |

No se deben guardar valores reales en el repositorio. Para Gmail, `SMTP_PASS` debe ser una
contraseña de aplicación y `APP_BASE_URL` debe usar HTTPS al desplegar.
