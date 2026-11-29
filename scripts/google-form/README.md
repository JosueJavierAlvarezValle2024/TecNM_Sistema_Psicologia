# Crear el Google Form de tamizaje

`crear-formulario-tamizaje.gs` crea el formulario que contestan los alumnos, con los **textos exactos** del catálogo del sistema. Para que el alumno no se sienta evaluado, el formulario **no muestra nombres de instrumentos**: cada pregunta es solo su texto, y en consumo de sustancias lleva la sustancia antes del texto.

```
Sentirse nervioso(a), ansioso(a) o con los nervios de punta
¿Qué tan difícil ha sido realizar tus actividades?
Describe el evento traumático
Alcohol · Deseo intenso o urgencia de consumo (últimos 3 meses)
```

- **Identificación:** Matrícula (una letra y 8 o 9 dígitos, ver abajo), Nombre(s), Apellido paterno, Apellido materno, Carrera (lista desplegable), Semestre (1 a 15) y Año de ingreso. El correo institucional se recopila automáticamente.
- **Introducción (texto provisional):** dice que el formulario es del Departamento de Psicología, que solo lo lee el personal de psicología y que, si las respuestas indican que el alumno puede necesitar apoyo, el departamento se pondrá en contacto. Está **pendiente de validación del departamento**, así que el formulario muestra la nota "[Texto provisional, pendiente de validación del Departamento de Psicología.]". Cuando el departamento lo apruebe, ajusta `INTRODUCCION` y cambia `INTRODUCCION_VALIDADA` a `true` en el script.
- **Secciones con títulos neutros**, sin nombres de instrumentos. Cada una conserva la instrucción del periodo del catálogo:

  | Sección | Instrumento (solo lo ve el sistema) |
  | --- | --- |
  | Parte 1 de 5 · Cómo te has sentido últimamente | GAD-7, con la pregunta funcional opcional |
  | Parte 2 de 5 · Tu ánimo y tu energía | PHQ-9A |
  | Parte 3 de 5 · Experiencias difíciles | CRIES-8 (opcional, con la descripción del evento) |
  | Parte 4 de 5 · Pensamientos y sentimientos | ASQ-A |
  | Parte 5 de 5 · Consumo de sustancias: Tabaco, Alcohol, … | ASSIST-A |
- **Consumo de sustancias (ASSIST-A) por secciones:** cada sustancia tiene dos secciones.
  - La primera solo pregunta P1 ("Tabaco · Uso alguna vez en la vida"). Si el alumno responde **No**, salta a la siguiente sustancia; en la última, se envía el formulario.
  - Si responde **Sí**, pasa a la segunda sección, con P2 a P7 de esa sustancia, todas obligatorias.
  - Cada pregunta nombra la sustancia al inicio. P2 a P5 indican el periodo "(últimos 3 meses)"; P6 y P7 lo traen en sus opciones.
- **Edición de respuestas desactivada.**

Las respuestas se importan después en el sistema desde **Tamizajes → Importar respuestas** (ver `specs/screenings.spec.md`).

## Cómo ejecutarlo (una sola vez)

1. Entra a <https://script.google.com> con la cuenta institucional del departamento, que será la dueña del formulario.
2. Da clic en **Nuevo proyecto**. Ponle de nombre "Formulario de tamizaje".
3. Borra el contenido de `Código.gs`, pega **todo** el contenido de `crear-formulario-tamizaje.gs` y guarda (Ctrl + S).
4. Arriba, en la lista de funciones, elige **`crearFormularioTamizaje`** y da clic en **Ejecutar**.
5. La primera vez Google pide permisos: **Revisar permisos** → elige tu cuenta → **Permitir**. El script solo pide crear y editar formularios.
6. Abajo, en **Registro de ejecución**, aparecen dos enlaces:
   - "Para editarlo": ábrelo para revisar el formulario.
   - "Para compartirlo con los alumnos": es el enlace que se envía a los alumnos.

Si lo ejecutas dos veces, se crean dos formularios. Borra el que no uses desde Google Drive.

## Configuración que hay que revisar a mano (Google no la permite desde el script)

En el formulario, en **Configuración**:

- **Respuestas → Recopilar direcciones de correo electrónico:** "Verificado". Si la cuenta es de Google Workspace del TecNM, activa también **Restringir a usuarios de TecNM**, para que solo entren correos institucionales.
- **Respuestas → Permitir que los encuestados editen las respuestas:** debe quedar **desactivado**. El script ya lo desactiva; solo confirma.
- **Presentación → Mostrar barra de progreso:** activado.

## Matrícula: formato y cómo actualizar un formulario ya creado

Regla del sistema (`specs/student-number.spec.md`): la matrícula es **una letra (la de la carrera) seguida de 8 o 9 dígitos**, por ejemplo `I21500123`.

- El sistema quita los espacios del inicio y del final y pasa la letra a mayúscula.
- Al importar, rechaza la fila si la matrícula no cumple, aunque la fila siga apareciendo en "Revisar de inmediato" cuando trae una alerta crítica.

El formulario **solo avisa** al alumno, antes de enviar:

- Validación de la pregunta "Matrícula": expresión regular, **Coincide con**, patrón exacto `^ *[A-Za-z][0-9]{8,9} *$`. Acepta minúscula y espacios alrededor, porque el sistema los normaliza.
- Texto de ayuda: `Una letra y 8 dígitos, como I21500123 (algunas matrículas tienen 9 dígitos).`

Si el formulario **ya existe** (creado con una versión anterior del script, que solo pedía letras y números), hay dos caminos.

**Camino A: volver a generarlo con el script.** Úsalo si todavía no se ha compartido con los alumnos o si no tiene respuestas.

1. Entra a <https://script.google.com>, abre el proyecto "Formulario de tamizaje" y reemplaza todo `Código.gs` por la versión actual de `crear-formulario-tamizaje.gs`. Guarda.
2. Ejecuta `crearFormularioTamizaje`. Se crea un formulario **nuevo** con un enlace nuevo.
3. Haz la configuración manual de la sección anterior.
4. Vincúlalo a una hoja nueva.
5. Comparte el enlace nuevo con los alumnos y borra o cierra el formulario viejo desde Google Drive.

Las respuestas del formulario viejo no se pasan al nuevo. Si ya tenía respuestas, descarga su CSV e impórtalo antes de cerrarlo.

**Camino B: editar la validación a mano.** Úsalo si el formulario ya está compartido o tiene respuestas; conserva el enlace y las respuestas.

1. Abre el formulario en modo edición y da clic en la pregunta **Matrícula**.
2. Abajo a la derecha, en **⋮ (Más opciones)**, confirma que **Validación de respuesta** esté activada.
3. En la fila de validación, elige **Expresión regular** y, en la segunda lista, **Coincide con**.
4. En **Patrón** escribe exactamente: `^ *[A-Za-z][0-9]{8,9} *$`
5. En **Texto de error personalizado** escribe: `Una letra y 8 dígitos, como I21500123 (algunas matrículas tienen 9 dígitos).`
6. Los cambios se guardan solos. Para probarlo, abre la **Vista previa** (icono del ojo):
   - Debe aceptar `I21500123`, `i215001234` y ` I21500123 `.
   - Debe rechazar `D2600001`, `21500123` e `I 21500123`.

Con cualquiera de los dos caminos, una matrícula mal escrita que llegue en un CSV viejo se rechaza al importar, con un mensaje que explica el formato.

## Cómo exportar las respuestas para el sistema

1. En el formulario, pestaña **Respuestas** → **Vincular con Hojas de cálculo** → crear una hoja nueva.
2. En la hoja: **Archivo → Configuración → Configuración regional: México** y **Zona horaria: (GMT-06:00) Ciudad de México**, que tiene la misma hora que Monclova. Lo importante es la **configuración regional México**: así la "Marca temporal" sale como `24/11/2026 18:27:05`, que es el formato que espera el sistema. Con otra configuración regional, por ejemplo Estados Unidos, el día y el mes se invierten.
3. **Archivo → Descargar → Valores separados por comas (.csv)**.
4. Importa en el sistema **el archivo completo** cada vez: solo se agregan las respuestas nuevas.

No abras ni vuelvas a guardar el CSV en Excel antes de importarlo: Excel puede cambiar los acentos, el separador y el formato de la fecha.

## Reglas importantes

- **No cambies el texto de las preguntas** ni la sustancia al inicio de las de consumo (`Tabaco · …`): con ellos el sistema reconoce cada columna. Si cambias un texto, el sistema intenta reconocer la columna por su posición y avisa en la vista previa; si no puede deducirla sin duda, la ignora y ese instrumento no se importa.
- **No cambies el orden de las preguntas** dentro de cada sección: el orden solo se usa cuando un texto no coincide, pero entonces es indispensable.
- **No cambies los saltos de ASSIST-A** (P1 = "No" → siguiente sustancia). Si un alumno llegara a contestar P2–P7 de una sustancia con P1 = "No", el sistema descarta las respuestas en "Nunca"/"No" y marca error si hay otra.
- **Exportaciones anteriores:** el sistema también reconoce los formatos de títulos de los formularios anteriores (`GAD-7 · 1.`, `ASSIST-A · Tabaco · 2.`, y el primero, `GAD7-1.` y `ASSISTA-P2. … [Tabaco]`), así que sus CSV se siguen importando.
- **No cambies las opciones de respuesta.** El sistema convierte cada texto de opción en su valor. Una opción que no reconoce hace que ese instrumento no se importe para esa respuesta.
- **Carrera:** las opciones son las carreras del catálogo del sistema. Si se agrega una carrera, hay que agregarla primero en el sistema y después en el formulario.
- **Datos reales:** los CSV con respuestas nunca se guardan en el repositorio (`.gitignore` los excluye).
- Este formulario es un **tamizaje**: sus resultados no constituyen un diagnóstico.
