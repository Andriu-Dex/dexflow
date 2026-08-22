# Andriu Works

Andriu Works es una plataforma de gestión de tareas académicas y proyectos diseñada con una arquitectura serverless moderna y una interfaz responsiva, dinámica y personalizable.

## 🚀 Arquitectura

El proyecto está diseñado para funcionar en un entorno **Serverless** y está optimizado para despliegues gratuitos o de bajo costo:
- **Frontend:** Vanilla JS, HTML y CSS interactivo (Monolito SPA).
- **Backend:** Node.js (Vercel Serverless Functions) con Express.
- **Base de Datos:** PostgreSQL alojado en **Neon**.
- **Imágenes y Multimedia:** Cloudinary (carga directa desde el cliente mediante firmas seguras).
- **Rate Limiting / Sesiones:** Upstash Redis.

## 📦 Estructura del Proyecto

```
andriu-works/
├── public/                 # Archivos estáticos servidos (Frontend)
│   ├── index.html          # Interfaz principal
│   ├── app.js              # Lógica de la interfaz UI
│   ├── api.js              # Cliente de conexión con el backend
│   └── styles/             # Estilos CSS
├── src/                    # Lógica del Backend
│   ├── config/             # Configuración (BD, Redis, Cloudinary)
│   ├── controllers/        # Controladores (HTTP handlers)
│   ├── errors/             # Manejo centralizado de errores
│   ├── integrations/       # Adaptadores de terceros (Cloudinary)
│   ├── middlewares/        # Middlewares de Express (Autenticación)
│   ├── repositories/       # Capa de acceso a datos (PostgreSQL)
│   ├── routes/             # Rutas API
│   ├── services/           # Reglas de negocio
│   └── validators/         # Esquemas de validación Zod
├── .env                    # Variables de entorno
├── dev.js                  # Servidor de desarrollo local
└── vercel.json             # Configuración de despliegue para Vercel
```

## 🛠️ Configuración Local

1. **Instalar Dependencias:**
   ```bash
   npm install
   ```

2. **Variables de Entorno (`.env`):**
   Asegúrate de configurar las siguientes variables:
   ```env
   DATABASE_URL=postgresql://user:pass@host/dbname
   JWT_SECRET=tu_secreto_seguro
   CLOUDINARY_CLOUD_NAME=tu_cloud_name
   CLOUDINARY_API_KEY=tu_api_key
   CLOUDINARY_API_SECRET=tu_api_secret
   UPSTASH_REDIS_REST_URL=opcional
   UPSTASH_REDIS_REST_TOKEN=opcional
   ```

3. **Ejecutar el Esquema de BD:**
   Corre el archivo `src/schema.sql` en tu base de datos Neon PostgreSQL.

4. **Levantar el Servidor de Desarrollo:**
   ```bash
   npm run dev
   ```
   La aplicación estará disponible en `http://localhost:3000`.

## 🔒 Seguridad
- **JWT Stateless**: Las sesiones se manejan mediante JWT (con una tabla de revocación en BD para el Logout).
- **Inyección SQL**: El acceso a la base de datos se realiza parametrizado mediante la librería `pg`.
- **Validación Estricta**: Todas las peticiones son validadas por `Zod` antes de llegar a los controladores.
- **Carga de Archivos**: Los archivos se suben directamente a Cloudinary tras recibir una firma criptográfica (SHA) desde el backend.

## 🚀 Despliegue (Vercel)
El proyecto incluye un archivo `vercel.json` configurado como monorepo.
Al desplegar en Vercel, asegúrate de:
1. Configurar Vercel para que sirva la carpeta `/public` como directorio principal de salida (Output Directory).
2. Configurar las variables de entorno en el panel de Vercel.
3. Los Serverless Functions se construirán automáticamente a partir de `/src/app.js`.

---
*Hecho con dedicación para la mejor organización académica.*
