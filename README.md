# Andriu Works - Plataforma de Gestión de Proyectos

Andriu Works es una plataforma de gestión de trabajos y proyectos inspirada en Monday.com, construida con Vanilla JavaScript, HTML y CSS en el frontend, y un robusto backend en Node.js, Express y PostgreSQL.

## Características 🚀

- **Tablero Kanban Dinámico:** Arrastra y suelta tarjetas entre columnas, o reordena las columnas mismas.
- **Autenticación Completa:** Inicio de sesión con correo/contraseña, recuperación de contraseña y soporte para **Google Sign-In**.
- **Múltiples Vistas:** Vista Kanban para control ágil y Vista Tabla para una gestión estructurada.
- **Catálogos 100% Dinámicos (3FN):** Las columnas, materias y prioridades son completamente personalizables, gestionadas desde un modal centralizado.
- **Modo Claro / Oscuro:** Cambia el tema con un solo clic en la barra superior.
- **Celebraciones Animadas:** Al finalizar una tarea (moviéndola a una columna de Finalización), se desata una animación de confeti configurable con hologramas o GIFs de tu elección.
- **Personalización de Entorno:** Configura el nivel de opacidad, y sube imágenes o selecciona degradados para el fondo de tu espacio de trabajo.

## Arquitectura y Stack 🛠️

- **Frontend:** Vanilla JS, CSS (Grid/Flexbox), HTML5. Sin frameworks pesados para máxima velocidad.
- **Backend:** Node.js, Express.js.
- **Base de Datos:** PostgreSQL (Modelo relacional en Tercera Forma Normal - 3FN).
- **Seguridad:** JWT (JSON Web Tokens), contraseñas encriptadas con `bcryptjs`.
- **Almacenamiento de Archivos:** Las imágenes subidas utilizan `multer` y se guardan físicamente en el servidor (`server/uploads/`) para mantener la base de datos ligera y rápida.

## Requisitos Previos

- Node.js (v18+)
- PostgreSQL (v13+)

## Instalación y Ejecución 💻

### 1. Base de Datos
1. Asegúrate de tener PostgreSQL ejecutándose (por ejemplo, en `localhost:5432`).
2. Configura tu cadena de conexión en el archivo `.env` en la raíz del proyecto:
   ```env
   DATABASE_URL=postgresql://usuario:contraseña@localhost:5432/academicevents
   JWT_SECRET=tu_secreto_seguro_jwt
   GOOGLE_CLIENT_ID=tu_cliente_id_de_google
   ```
3. La base de datos será creada y poblada mediante scripts.

### 2. Iniciar el Servidor (Backend)
1. Abre una terminal y dirígete a la carpeta `server/`:
   ```bash
   cd server
   npm install
   ```
2. Inicia el servidor de desarrollo:
   ```bash
   npm run dev
   # o
   npx nodemon server.js
   ```
3. El backend correrá por defecto en `http://localhost:3000`.

### 3. Frontend
Abre el archivo `login.html` directamente en tu navegador o levántalo con un servidor estático (como Live Server de VSCode). Al iniciar sesión, serás redirigido a tu entorno de trabajo privado (`index.html`).

---

*Desarrollado con arquitectura limpia, principios SOLID y optimizado para una experiencia de usuario (UX) excepcional.*
