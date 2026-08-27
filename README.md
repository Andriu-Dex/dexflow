# DexFlow

DexFlow es una aplicación moderna y dinámica para la gestión de tareas, diseñada para maximizar la productividad con una interfaz atractiva y altamente personalizable. Ofrece vistas de Kanban y Tabla interactiva, además de un sistema de animaciones de finalización único.

## 🚀 Características Principales

*   **Vistas Flexibles:**
    *   **Tablero Kanban:** Gestión visual de tareas mediante un sistema de arrastrar y soltar (drag-and-drop). Reordena tareas y columnas libremente.
    *   **Vista de Tabla:** Interfaz detallada y compacta con edición en línea para gestionar grandes volúmenes de tareas rápidamente.
*   **Gestión de Tareas Avanzada:**
    *   Asignación de prioridades, fechas de vencimiento, materias/etiquetas y notas detalladas.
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
   Crea un archivo `.env` en la raíz del proyecto. Deberás configurar la conexión a tu base de datos:
   ```env
   PORT=3000
   DATABASE_URL=postgres://usuario:password@localhost:5432/dexflow
   ```

4. **Iniciar la aplicación:**
   *   Para entorno de desarrollo (requiere `nodemon` en tus scripts de package.json o usar el archivo de entrada correspondiente):
       ```bash
       node dev.js
       ```
   *   Para producción:
       ```bash
       npm start
       ```

5. **Acceder a la aplicación:**
   Abre tu navegador web y visita `http://localhost:3000`.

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
