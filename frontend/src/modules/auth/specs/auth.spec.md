# Auth frontend

Contrato compartido: [spec raíz de autenticación](../../../../../specs/auth.spec.md).

Este archivo añade responsabilidades frontend. Contratos HTTP, DTOs, cookies y códigos viven solo en spec raíz.

## Responsabilidades

- `shared/api/http.ts`: configurar URL, `withCredentials` e interceptor `401`.
- Interceptor: limpiar `session_exp` y navegar a `/login` en peticiones protegidas. No interceptar login como sesión vencida.
- `authApi.ts`: exponer `login`, `logout` y `me` con tipos.
- Documento muestra título «Mi información | TecNM» en ruta de perfil y «Acceso institucional | TecNM» en login.
- `routes.ts`: declarar `/login` pública y `/` protegida con lazy loading.
- Guard: analizar `session_exp`; redirigir si falta, no es timestamp válido o venció.
- `LoginView`: formulario accesible, validación básica, carga y error genérico.
- `SessionView`: obtener `/me`, mostrar usuario y permitir logout con componentes y tokens institucionales.
- `index.ts`: exponer solo rutas y contratos requeridos fuera del slice.

## Estado y seguridad

- No guardar JWT en memoria, Web Storage ni estado global.
- No inferir autorización desde `session_exp`.
- Evitar Pinia. Estado local basta para dos vistas.
- Prevenir dobles peticiones: bloquear reentrancia en submit y logout con guardas tempranas (`isSubmitting`, `isLoggingOut`).
- Borrar marca local aunque logout falle por red o sesión ausente.
- Evitar redirección circular cuando login devuelve `401`.

## Verificación local

- Probar guard con cookie ausente, inválida, vigente y vencida.
- Probar interceptor `401` protegido y excepción de login.
- Probar estados de formulario: inicial, envío, error y éxito.
- Ejecutar flujo visual y casos compartidos desde [spec raíz](../../../../../specs/auth.spec.md).

## Contrato de interfaz

- Usar diseño exacto de `frontend/DESIGN.md` y `frontend/dummy/index.html`, incluidos temas claro y oscuro.
- `LoginView` muestra únicamente acceso institucional mediante `LoginForm`.
- `SessionView` muestra bienvenida, datos reales de `/me`, logout y ficha personal completa tras iniciar sesión.
- Identidad visible: TecNM, Tecnológico Nacional de México, Campus Monclova.
- Mantener labels visibles, `autocomplete="username"` y `autocomplete="current-password"`; permitir pegado y administradores de contraseñas.
- Comunicar validación, carga y errores mediante texto claro y una región `aria-live`.
- Todos los controles interactivos miden al menos 44 px y muestran foco visible de 2 px.
- La composición funciona desde 375 px y respeta `prefers-reduced-motion`.
- Docker sirve frontend compilado mediante Nginx HTTPS, con `/api` al backend. Puerto configurable (5173 predeterminado). Vite sigue disponible para desarrollo manual local. Cookies siempre `Secure`.

## Integración con layout

- Exportar rutas públicas y autenticadas por separado; router raíz agrega MainLayout como padre protegido.
- SessionView contiene ficha institucional, sin header/sidebar propios.
- LogoutButton expuesto por Auth para acción persistente del layout; conserva cierre local incluso si falla API.

- SessionView usa UiBasePage fluid y UiCard existentes. Listas semánticas de cuenta, identidad, contacto, domicilio, emergencia y fichas. Valores nulos: «No registrado».
- Fichas simultáneas visibles; inscripción no se confunde con acceso. Fechas sin conversión de zona para fechas civiles.
- Navegación enlaza solo secciones reales. Se retira catálogo de demostración de la vista.
- Se conserva diseño institucional: azul #1B396A, oro #C5A059, fondo #F4F6F9, superficie #FFFFFF, texto #1E293B; tipografía y temas existentes. Nombre encabeza ficha, datos alineados a izquierda, dos columnas adaptables a una.
- Revisión del diseño: se reutiliza identidad TecNM existente; no añadir métricas, gráficas ni animaciones sin función.

## Cerrar sesión y botón "Atrás" (29/nov/2026)

- **Causa del problema:** tras cerrar sesión, "Atrás" mostraba la pantalla anterior con sus datos. Era el **bfcache** del navegador: al volver a una página de otro documento, Chrome la restaura entera desde su caché (JavaScript, memoria y datos pintados), sin ejecutar el guard del router ni pedir nada a la API.
  - Navegando solo dentro de la aplicación, el guard ya mandaba al login.
- **Corrección en tres capas:**
  1. **`index.html` sin caché:** nginx (`frontend/docker/default.conf`) lo sirve con `Cache-Control: no-store`, para que el navegador no guarde la página en el bfcache. Los archivos de `/assets/`, que llevan hash, conservan su caché.
  2. **Revalidación al restaurar** (`app/router/index.ts`): si llega un `pageshow` con `persisted` en una ruta protegida:
     - oculta la página y limpia el usuario en memoria;
     - si no hay marca de sesión, va al login;
     - si hay marca, consulta `/auth/me`: con 401 va al login, y si la sesión sigue vigente vuelve a mostrar la página.
  3. **Usuario en memoria** (`useCurrentUser`): `clearCurrentUser` también descarta la consulta a `/auth/me` en curso, para que una respuesta tardía no vuelva a guardar al usuario.
- **Lo que ya hacía `LogoutButton` y se conserva:**
  - `POST /auth/logout`;
  - limpiar el usuario en memoria y la marca `session_exp`;
  - `router.replace({ name: 'login' })`, para no dejar la ruta actual en el historial.

  Los datos de cada pantalla viven en sus componentes y se destruyen al ir al login; no hay otros datos guardados en memoria del módulo.
