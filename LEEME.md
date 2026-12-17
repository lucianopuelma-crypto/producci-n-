# Control de producción: versión independiente

Esta carpeta es la aplicación completa. No depende de Claude: funciona en cualquier navegador (Safari, Chrome, Edge) y la puedes abrir y editar con cualquier editor de código (VS Code, IntelliJ, etc.).

## Qué hay en la carpeta

| Archivo | Para qué sirve |
|---|---|
| `index.html` | La página de la aplicación |
| `app.js` | Toda la lógica: cálculos, registros, estadísticas, Excel |
| `styles.css` | El diseño |
| `config.js` | **El único archivo que tienes que editar**: los datos de tu base de datos |
| `supabase.sql` | El código que crea la tabla en la base de datos |
| `manifest.webmanifest`, `sw.js`, `icon-*.png` | Permiten instalarla en el celular como una app |

Reglas de cálculo (en `app.js`, arriba del todo): B = 50 m², C = 80 m², D = 90 m² por caja (D = 3 rollos × 30 m²). El papel recuperado son 10, 20 o 30 m² por rollo B, C o D, más "otros m²". La app no calcula porcentajes ni pérdidas, y guarda un solo registro por fecha.

---

## Paso 0: Probarla ahora mismo (2 minutos)

1. Descomprime el ZIP en tu computador.
2. Haz doble clic en `index.html`. Se abre en tu navegador.

Funciona en **modo local**: los datos quedan guardados solo en ese navegador de ese computador. Sirve para probarla. Para usarla desde el celular y el computador con los mismos datos, sigue los pasos 1 a 5.

---

## Paso 1: Crear la base de datos en la nube (gratis)

1. Entra a **supabase.com** y crea una cuenta (puedes entrar con Google o GitHub).
2. Haz clic en **New project**.
   - Nombre: `produccion`
   - Database password: inventa una y guárdala.
   - Region: **South America (São Paulo)**, que es la más cercana a Chile.
3. Espera 1 a 2 minutos a que se cree el proyecto.
4. En el menú izquierdo entra a **SQL Editor**, luego a **New query**.
5. Abre el archivo `supabase.sql` con el Bloc de notas, copia todo, pégalo y presiona **Run**. Tiene que decir "Success".

## Paso 2: Crear tu usuario (solo tú)

1. En Supabase, entra a **Authentication**, luego a **Users**, luego a **Add user** y elige **Create new user**.
2. Pon tu correo y una contraseña, y marca **Auto Confirm User**.
3. Ahora cierra el registro para que nadie más pueda crearse una cuenta: entra a **Authentication**, luego a **Sign In / Providers**, y desactiva **Allow new users to sign up**. Guarda.

## Paso 3: Conectar la app con la base de datos

1. En Supabase, entra a **Project Settings** y luego a **API** (puede llamarse "Data API" o "API Keys").
2. Copia dos datos:
   - **Project URL** (se ve así: `https://abcdefgh.supabase.co`)
   - **anon public key** (un texto largo que empieza con `eyJ...`)
3. Abre `config.js` con el Bloc de notas y pégalos entre las comillas:
   ```js
   SUPABASE_URL: "https://abcdefgh.supabase.co",
   SUPABASE_ANON_KEY: "eyJ...."
   ```
4. Guarda el archivo. Si abres `index.html` ahora, te va a pedir tu correo y contraseña.

> La clave "anon" es pública por diseño. La seguridad la dan tu contraseña y las reglas de `supabase.sql`, que hacen que cada usuario vea solo sus propios registros. **Nunca** pegues la clave "service_role".

## Paso 4: Publicarla en internet (tu propio link)

1. Entra a **app.netlify.com/drop**.
2. Arrastra **la carpeta completa** (no el ZIP) a la página.
3. En segundos te da un link del tipo `https://nombre-raro.netlify.app`.
4. **Crea una cuenta gratis en Netlify** cuando te lo ofrezca. Sin cuenta, el sitio se borra al rato. Con cuenta, el link queda permanente.
5. En **Site configuration** y luego **Change site name**, puedes cambiar el link a algo como `mi-produccion.netlify.app`.

## Paso 5: Instalarla en el celular

**iPhone (Safari):** abre tu link, toca el botón **Compartir** (el cuadrado con flecha) y elige **Agregar a inicio**.
**Android (Chrome):** abre tu link, toca el menú **⋮** y elige **Instalar aplicación** o **Agregar a pantalla de inicio**.

Queda con su ícono, como una app normal.

---

## Cómo hacer cambios más adelante

1. Edita los archivos (o pídele los cambios a Claude).
2. En Netlify, entra a tu sitio, luego a **Deploys**, y arrastra de nuevo la carpeta completa.
3. Los datos **no se pierden**, porque viven en Supabase y no en los archivos.

## Respaldo

En **Historial** hay tres botones:
- **Exportar a Excel**: genera un archivo con tres hojas: registros, por semana y por mes.
- **Descargar respaldo**: guarda todos los registros en un archivo `.json`.
- **Importar respaldo**: sube ese archivo. Sirve también para pasar a la nube lo que registraste en modo local.

## Si después quieres trabajarla con Java

La base de datos de Supabase es **PostgreSQL** estándar. En Supabase, el botón **Connect** te da la cadena de conexión JDBC. Con ella, un programa Java (Spring Boot, o tu programa de consola) puede leer y escribir la misma tabla `registros`, y la app web sigue funcionando en paralelo.
