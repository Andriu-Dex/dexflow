# DexFlow

DexFlow es una aplicación moderna y dinámica para la gestión de tareas, diseñada para maximizar la productividad con una interfaz atractiva y altamente personalizable. Ofrece vistas de Kanban y Tabla interactiva, además de un sistema de animaciones de finalización único.

## 🚀 Características Principales

*   **Vistas Flexibles:**
    *   **Tablero Kanban:** Gestión visual de tareas mediante un sistema de arrastrar y soltar (drag-and-drop). Reordena tareas y columnas libremente.
    *   **Vista de Tabla:** Interfaz detallada y compacta con edición en línea para gestionar grandes volúmenes de tareas rápidamente.
*   **Gestión de Tareas Avanzada:**
    *   Asignación de prioridades, fechas de vencimiento, materias/etiquetas y notas detalladas.
*   **Colaboración y portabilidad:**
    *   Tableros compartidos con roles, invitaciones, comentarios, checklists y adjuntos privados.
    *   Exportación e importación JSON con previsualización, validación y creación atómica.
*   **Diseño Premium y Personalizable:**
    *   Interfaz con modo oscuro por defecto, utilizando diseño "Glassmorphism" y micro-animaciones.
    *   Personalización de fondo: Elige entre una selección de colores sólidos, degradados modernos o sube tu propia imagen de fondo.
*   **Sistema de Celebración (Gamificación):**
    *   ¡Celebra tus victorias! Al mover una tarea a una columna de "Finalización", DexFlow despliega animaciones y hologramas personalizados (imágenes o GIFs) que puedes configurar en los ajustes.
*   **Rendimiento y Seguridad:**
    *   Backend robusto construido con Node.js y Express.
    *   Base de datos PostgreSQL.
    *   Validación estricta de datos utilizando Zod.

## 🛠️ Tecnologías Utilizadas

*   **Frontend:**
    *   HTML5, CSS3 (Vanilla puro, sin frameworks pesados).
    *   JavaScript (Vanilla).
    *   FontAwesome (Iconografía estándar).
*   **Backend:**
    *   Node.js con Express.
    *   Zod (Validación de esquemas).
    *   PostgreSQL (Despliegue compatible con Neon DB).

## 📦 Instalación y Configuración

Sigue estos pasos para ejecutar DexFlow en tu entorno local:

1. **Clonar el repositorio:**
   ```bash
   git clone https://github.com/Andriu-Dex/dexflow.git
   cd dexflow
   ```

2. **Instalar dependencias:**
   ```bash
   npm install
   ```

3. **Configurar variables de entorno:**
   Copia `.env.example` como `.env` y sustituye los valores de ejemplo. La recuperación de
   contraseña utiliza SMTP. Para Gmail, `SMTP_PASS` debe ser una contraseña de aplicación:
   ```env
   PORT=3000
   DATABASE_URL=postgres://usuario:password@localhost:5432/dexflow
   JWT_SECRET=reemplaza-esto-por-un-secreto-largo-y-aleatorio
   CORS_ORIGINS=http://localhost:3000
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=tu-cuenta@gmail.com
   SMTP_PASS=reemplaza-esto-por-tu-contraseña-de-aplicación
   SMTP_FROM=DexFlow <tu-cuenta@gmail.com>
   APP_BASE_URL=http://localhost:3000
   # Opcional: activa el autocompletado de direcciones
   GEOAPIFY_API_KEY=reemplaza-esto-por-tu-clave-de-geoapify
   ```

4. **Iniciar la aplicación:**
   *   Para desarrollo con recarga automática:
       ```bash
       npm run dev
       ```
   *   Para producción:
       ```bash
       npm start
       ```

5. **Acceder a la aplicación:**
   Abre tu navegador web y visita el puerto indicado en `PORT`. Si no se configura, el servidor
   local usa `http://localhost:3001`.

## Comandos del proyecto

| Comando | Uso |
|---|---|
| `npm run dev` | Inicia el servidor local con recarga automática. |
| `npm start` | Inicia el servidor sin recarga automática. |
| `npm run check` | Valida la sintaxis de los puntos de entrada. |
| `npm test` | Ejecuta las pruebas automatizadas con el runner nativo de Node.js. |
| `npm run test:postgres` | Crea una base local temporal, prueba migraciones y concurrencia, y la elimina. |
| `npm run migrate` | Aplica las migraciones pendientes a la base configurada. |

Las pruebas contra PostgreSQL real solo se habilitan con `RUN_DATABASE_INTEGRATION_TESTS=true` y
exigen `TEST_DATABASE_URL` apuntando a una base aislada cuyo nombre contenga `test`. CI crea esa
base temporal, aplica todas las migraciones, comprueba el arranque y ejecuta las pruebas en cada
push y pull request.

### Migraciones

El migrador registra cada cambio aplicado y su checksum en `schema_migrations`. Antes de ejecutar
`npm run migrate`, confirma que `DATABASE_URL` apunta al entorno correcto y crea una copia de
seguridad cuando se trate de una base con datos importantes.

La primera migración adopta de forma segura el esquema existente mediante instrucciones
idempotentes. Una migración aplicada no debe modificarse; los siguientes cambios de esquema deben
crearse como nuevas migraciones versionadas.

El procedimiento obligatorio de respaldo, despliegue, verificación y reversión está documentado en
[`docs/v1.0/database-deployments.md`](docs/v1.0/database-deployments.md).

El tratamiento de direcciones, coordenadas y solicitudes a proveedores externos está documentado
en [`docs/v1.0/location-privacy.md`](docs/v1.0/location-privacy.md).

La configuración completa de entorno está documentada en
[`docs/v1.0/environment-variables.md`](docs/v1.0/environment-variables.md). El formato de intercambio de
tableros y su flujo seguro están en
[`docs/v1.0/board-portability.md`](docs/v1.0/board-portability.md).

## Arquitectura

El backend activo parte de `src/app.js`, tanto en desarrollo (`dev.js`) como en Vercel
(`api/index.js`). Los módulos siguen el flujo:

```text
route -> validation/authentication -> controller -> service -> repository -> PostgreSQL
```

Las reglas completas de desarrollo están en `AGENTS.md` y el orden de implementación en `plan.md`.

## 🎨 Personalización Visual

DexFlow destaca por su estética. En el panel lateral de **Ajustes del widget**, puedes:
- Cambiar la imagen o color de fondo y su nivel de opacidad.
- Seleccionar y previsualizar imágenes/GIFs de celebración.
- Configurar la intensidad y el efecto de la animación (ej. caída, rebote, rotación) que se ejecuta al finalizar tareas importantes.

## 🤝 Contribución

¡Las contribuciones son bienvenidas! Si deseas mejorar DexFlow:
1. Haz un Fork del proyecto.
2. Crea una rama con tu nueva característica (`git checkout -b feature/nueva-caracteristica`).
3. Haz commit de tus cambios (`git commit -m 'Añadir nueva característica'`).
4. Haz push a la rama (`git push origin feature/nueva-caracteristica`).
5. Abre un Pull Request.

---
*Desarrollado con pasión para una gestión del tiempo más dinámica e interactiva.*
