/**
 * Crea el Google Form de tamizaje del Departamento de Psicología (TecNM Campus Monclova).
 *
 * - Para que el alumno no se sienta evaluado, el formulario NO muestra nombres de instrumentos:
 *   cada pregunta es solo su texto, y las secciones tienen títulos neutros ("Parte 1 de 5 · …").
 *   En las preguntas de consumo de sustancias, el título lleva la sustancia antes del texto
 *   ("Tabaco · Uso alguna vez en la vida"), porque el mismo texto se repite en cada sustancia.
 * - El sistema reconoce cada columna del CSV por el texto de la pregunta. No cambies los textos:
 *   si cambias uno, el sistema intenta reconocerlo por su posición y avisa.
 * - Los textos de preguntas y opciones son los del catálogo oficial del sistema (no se modifican).
 * - Consumo de sustancias: dos secciones por sustancia. La primera solo pregunta "Uso alguna vez en la vida";
 *   si el alumno responde "No", salta a la siguiente sustancia; si responde "Sí", contesta las 6 preguntas restantes.
 * - Se desactiva la edición de respuestas: si un alumno editara, su respuesta llegaría como nueva.
 * - La introducción es un TEXTO PROVISIONAL, pendiente de validación del departamento (ver INTRODUCCION).
 * - Cómo ejecutarlo: ver README.md en esta misma carpeta.
 *
 * El bloque CATALOGO se generó desde la base de datos del sistema. Si el catálogo cambia, se vuelve a generar.
 */

// CATALOGO-INICIO
const CATALOGO = {
  "instrumentos": [
    {
      "codigo": "GAD7",
      "nombre": "GAD-7 — Escala de Ansiedad Generalizada",
      "poblacion": "Adolescentes ≥12 años y adultos",
      "periodo": "Últimas 2 semanas",
      "items": [
        {
          "numero": 1,
          "texto": "Sentirse nervioso(a), ansioso(a) o con los nervios de punta",
          "opciones": [
            "Nunca",
            "Varios días",
            "Más de la mitad de los días",
            "Casi todos los días"
          ]
        },
        {
          "numero": 2,
          "texto": "No poder dejar de preocuparse o no poder controlar la preocupación",
          "opciones": [
            "Nunca",
            "Varios días",
            "Más de la mitad de los días",
            "Casi todos los días"
          ]
        },
        {
          "numero": 3,
          "texto": "Preocuparse demasiado por diferentes cosas",
          "opciones": [
            "Nunca",
            "Varios días",
            "Más de la mitad de los días",
            "Casi todos los días"
          ]
        },
        {
          "numero": 4,
          "texto": "Dificultad para relajarse",
          "opciones": [
            "Nunca",
            "Varios días",
            "Más de la mitad de los días",
            "Casi todos los días"
          ]
        },
        {
          "numero": 5,
          "texto": "Estar tan inquieto(a) que es difícil quedarse quieto(a)",
          "opciones": [
            "Nunca",
            "Varios días",
            "Más de la mitad de los días",
            "Casi todos los días"
          ]
        },
        {
          "numero": 6,
          "texto": "Molestarse o irritarse fácilmente",
          "opciones": [
            "Nunca",
            "Varios días",
            "Más de la mitad de los días",
            "Casi todos los días"
          ]
        },
        {
          "numero": 7,
          "texto": "Sentir miedo como si algo terrible fuera a pasar",
          "opciones": [
            "Nunca",
            "Varios días",
            "Más de la mitad de los días",
            "Casi todos los días"
          ]
        }
      ]
    },
    {
      "codigo": "PHQ9A",
      "nombre": "PHQ-9A — Cuestionario de Salud del Paciente para Adolescentes",
      "poblacion": "Adolescentes",
      "periodo": "Últimas 2 semanas",
      "items": [
        {
          "numero": 1,
          "texto": "Poco interés o placer en hacer las cosas",
          "opciones": [
            "Nunca",
            "Varios días",
            "Más de la mitad de los días",
            "Casi todos los días"
          ]
        },
        {
          "numero": 2,
          "texto": "Sentirte triste, deprimido/a, irritable o sin esperanza",
          "opciones": [
            "Nunca",
            "Varios días",
            "Más de la mitad de los días",
            "Casi todos los días"
          ]
        },
        {
          "numero": 3,
          "texto": "Dificultad para dormir o dormir demasiado",
          "opciones": [
            "Nunca",
            "Varios días",
            "Más de la mitad de los días",
            "Casi todos los días"
          ]
        },
        {
          "numero": 4,
          "texto": "Poco apetito o comer en exceso",
          "opciones": [
            "Nunca",
            "Varios días",
            "Más de la mitad de los días",
            "Casi todos los días"
          ]
        },
        {
          "numero": 5,
          "texto": "Sentirte cansado/a o con poca energía",
          "opciones": [
            "Nunca",
            "Varios días",
            "Más de la mitad de los días",
            "Casi todos los días"
          ]
        },
        {
          "numero": 6,
          "texto": "Sentirte mal contigo mismo/a — sentir que eres un fracaso o que has decepcionado a tu familia",
          "opciones": [
            "Nunca",
            "Varios días",
            "Más de la mitad de los días",
            "Casi todos los días"
          ]
        },
        {
          "numero": 7,
          "texto": "Dificultad para concentrarte (en la escuela, tareas, lectura)",
          "opciones": [
            "Nunca",
            "Varios días",
            "Más de la mitad de los días",
            "Casi todos los días"
          ]
        },
        {
          "numero": 8,
          "texto": "Moverte o hablar tan lento que otros lo notan, o estar muy inquieto/a",
          "opciones": [
            "Nunca",
            "Varios días",
            "Más de la mitad de los días",
            "Casi todos los días"
          ]
        },
        {
          "numero": 9,
          "texto": "Pensamientos de que sería mejor estar muerto/a o de hacerte daño",
          "opciones": [
            "Nunca",
            "Varios días",
            "Más de la mitad de los días",
            "Casi todos los días"
          ]
        }
      ]
    },
    {
      "codigo": "CRIES8",
      "nombre": "CRIES-8 — Escala de Impacto de Eventos Revisada para Niños",
      "poblacion": "Niñas, niños y adolescentes",
      "periodo": "Últimos 7 días (después de un evento traumático)",
      "items": [
        {
          "numero": 1,
          "texto": "Pensé en lo ocurrido aunque no quisiera",
          "opciones": [
            "Nunca",
            "Rara vez",
            "A veces",
            "Muchas veces"
          ]
        },
        {
          "numero": 2,
          "texto": "Traté de no pensar en lo ocurrido",
          "opciones": [
            "Nunca",
            "Rara vez",
            "A veces",
            "Muchas veces"
          ]
        },
        {
          "numero": 3,
          "texto": "Me vinieron imágenes o recuerdos sin querer",
          "opciones": [
            "Nunca",
            "Rara vez",
            "A veces",
            "Muchas veces"
          ]
        },
        {
          "numero": 4,
          "texto": "Me alejé de cosas que me recuerdan lo ocurrido",
          "opciones": [
            "Nunca",
            "Rara vez",
            "A veces",
            "Muchas veces"
          ]
        },
        {
          "numero": 5,
          "texto": "Tuve sueños o pesadillas sobre lo ocurrido",
          "opciones": [
            "Nunca",
            "Rara vez",
            "A veces",
            "Muchas veces"
          ]
        },
        {
          "numero": 6,
          "texto": "Intenté borrar lo ocurrido de mi mente",
          "opciones": [
            "Nunca",
            "Rara vez",
            "A veces",
            "Muchas veces"
          ]
        },
        {
          "numero": 7,
          "texto": "Me sentí mal cuando algo me recordó lo ocurrido",
          "opciones": [
            "Nunca",
            "Rara vez",
            "A veces",
            "Muchas veces"
          ]
        },
        {
          "numero": 8,
          "texto": "Evité hablar de lo ocurrido",
          "opciones": [
            "Nunca",
            "Rara vez",
            "A veces",
            "Muchas veces"
          ]
        }
      ]
    },
    {
      "codigo": "ASQA",
      "nombre": "ASQ-A — Tamizaje de Riesgo Suicida",
      "poblacion": null,
      "periodo": null,
      "items": [
        {
          "numero": 1,
          "texto": "En las últimas semanas, ¿has deseado estar muerto(a) o no despertar?",
          "opciones": [
            "No",
            "Sí"
          ]
        },
        {
          "numero": 2,
          "texto": "En las últimas semanas, ¿has sentido que tú o tu familia estarían mejor si no estuvieras vivo(a)?",
          "opciones": [
            "No",
            "Sí"
          ]
        },
        {
          "numero": 3,
          "texto": "En las últimas semanas, ¿has tenido pensamientos sobre hacerte daño o quitarte la vida?",
          "opciones": [
            "No",
            "Sí"
          ]
        },
        {
          "numero": 4,
          "texto": "¿Alguna vez en tu vida has intentado quitarte la vida?",
          "opciones": [
            "No",
            "Sí"
          ]
        },
        {
          "numero": 5,
          "texto": "En este momento, ¿estás pensando en hacerte daño o en quitarte la vida?",
          "opciones": [
            "No",
            "Sí"
          ]
        }
      ]
    },
    {
      "codigo": "ASSISTA",
      "nombre": "ASSIST-A — Tamizaje de Consumo de Sustancias",
      "poblacion": "12–17 años",
      "periodo": "Vida entera y últimos 3 meses",
      "items": [
        {
          "numero": 1,
          "texto": "Uso alguna vez en la vida",
          "opciones": [
            "No",
            "Sí"
          ]
        },
        {
          "numero": 2,
          "texto": "Frecuencia de uso (últimos 3 meses)",
          "opciones": [
            "Nunca",
            "1–2 veces",
            "Mensual",
            "Semanal",
            "Diario/casi diario"
          ]
        },
        {
          "numero": 3,
          "texto": "Deseo intenso o urgencia de consumo (últimos 3 meses)",
          "opciones": [
            "Nunca",
            "1–2 veces",
            "Mensual",
            "Semanal",
            "Diario/casi diario"
          ]
        },
        {
          "numero": 4,
          "texto": "Problemas de salud, escolares, sociales o legales (últimos 3 meses)",
          "opciones": [
            "Nunca",
            "1–2 veces",
            "Mensual",
            "Semanal",
            "Diario/casi diario"
          ]
        },
        {
          "numero": 5,
          "texto": "Incumplimiento de responsabilidades (últimos 3 meses)",
          "opciones": [
            "Nunca",
            "1–2 veces",
            "Mensual",
            "Semanal",
            "Diario/casi diario"
          ]
        },
        {
          "numero": 6,
          "texto": "Preocupación de terceros",
          "opciones": [
            "No",
            "Sí, últimos 3 meses",
            "Sí, antes"
          ]
        },
        {
          "numero": 7,
          "texto": "Intento fallido de reducir o suspender",
          "opciones": [
            "No",
            "Sí, últimos 3 meses",
            "Sí, antes"
          ]
        }
      ]
    }
  ],
  "sustancias": [
    "Tabaco",
    "Alcohol",
    "Cannabis",
    "Cocaína",
    "Anfetaminas/Estimulantes",
    "Inhalantes",
    "Sedantes/Hipnóticos"
  ],
  "carreras": [
    "Ingeniería Electrónica",
    "Ingeniería en Energías Renovables",
    "Ingeniería en Gestión Empresarial",
    "Ingeniería Industrial",
    "Ingeniería Informática",
    "Ingeniería Mecánica"
  ]
};
// CATALOGO-FIN

// Títulos neutros de cada sección (sin nombres de instrumentos).
const SECCIONES = {
  GAD7: 'Parte 1 de 5 · Cómo te has sentido últimamente',
  PHQ9A: 'Parte 2 de 5 · Tu ánimo y tu energía',
  CRIES8: 'Parte 3 de 5 · Experiencias difíciles',
  ASQA: 'Parte 4 de 5 · Pensamientos y sentimientos',
  ASSISTA: 'Parte 5 de 5 · Consumo de sustancias',
};
const SEPARADOR_SUSTANCIA = ' · ';
const PREGUNTA_FUNCIONAL = '¿Qué tan difícil ha sido realizar tus actividades?';
const OPCIONES_FUNCIONAL = ['Nada', 'Algo', 'Muy', 'Extremadamente'];
const PREGUNTA_EVENTO = 'Describe el evento traumático';

// TEXTO PROVISIONAL: pendiente de validación del Departamento de Psicología (plan, sección 11).
// Cuando el departamento lo apruebe (con los cambios que pida), cambia INTRODUCCION_VALIDADA a true
// para quitar la nota visible de "texto provisional".
const INTRODUCCION_VALIDADA = false;
const INTRODUCCION =
  'Este cuestionario es del Departamento de Psicología del TecNM Campus Monclova. ' +
  'Nos ayuda a conocer cómo te encuentras, para ofrecerte apoyo a tiempo si lo necesitas.\n\n' +
  'Tus respuestas son confidenciales: solo las lee el personal de psicología del departamento.\n\n' +
  'Si tus respuestas indican que podrías necesitar apoyo, el Departamento de Psicología se pondrá en contacto contigo.\n\n' +
  'No es un examen: no hay respuestas buenas ni malas. Es un tamizaje; sus resultados no constituyen un diagnóstico.';
const NOTA_PROVISIONAL =
  '\n\n[Texto provisional, pendiente de validación del Departamento de Psicología.]';

function crearFormularioTamizaje() {
  const form = FormApp.create('Tamizaje socioemocional — Departamento de Psicología TecNM Monclova');
  form.setDescription(INTRODUCCION + (INTRODUCCION_VALIDADA ? '' : NOTA_PROVISIONAL));
  form.setCollectEmail(true);              // columna "Dirección de correo electrónico" (correo institucional)
  form.setAllowResponseEdits(false);       // nunca editar respuestas (cambiaría la marca temporal)
  form.setLimitOneResponsePerUser(false);  // un alumno puede contestar de nuevo en otro periodo
  form.setShowLinkToRespondAgain(false);
  form.setProgressBar(true);
  form.setConfirmationMessage('Gracias. Tus respuestas quedaron registradas.');

  // ---- Identificación ----
  form.addSectionHeaderItem().setTitle('Datos de identificación')
    .setHelpText('Usa tu correo institucional y escribe tu matrícula exactamente como aparece en tu credencial.');
  form.addTextItem().setTitle('Matrícula').setRequired(true)
    .setValidation(FormApp.createTextValidation()
      // Regla de matrícula (specs/student-number.spec.md): una letra + 8 o 9 dígitos. Acepta minúscula y espacios
      // alrededor porque el sistema los normaliza; quien decide es el sistema al importar, aquí solo se avisa.
      .requireTextMatchesPattern('^ *[A-Za-z][0-9]{8,9} *$')
      .setHelpText('Una letra y 8 dígitos, como I21500123 (algunas matrículas tienen 9 dígitos).').build());
  form.addTextItem().setTitle('Nombre(s)').setRequired(true);
  form.addTextItem().setTitle('Apellido paterno').setRequired(true);
  form.addTextItem().setTitle('Apellido materno');
  form.addListItem().setTitle('Carrera').setChoiceValues(CATALOGO.carreras).setRequired(true);
  form.addListItem().setTitle('Semestre')
    .setChoiceValues(Array.from({ length: 15 }, (_, index) => String(index + 1))).setRequired(true);
  form.addTextItem().setTitle('Año de ingreso').setRequired(true)
    .setValidation(FormApp.createTextValidation()
      .requireNumberBetween(1990, 2100)
      .setHelpText('Año de 4 dígitos, por ejemplo 2024.').build());

  // ---- Instrumentos (sin mostrar sus nombres) ----
  for (const instrumento of CATALOGO.instrumentos) {
    const titulo = SECCIONES[instrumento.codigo];
    // Instrucción del periodo, tal como está en el catálogo.
    const periodo = instrumento.periodo ? 'Periodo: ' + instrumento.periodo : '';

    if (instrumento.codigo === 'ASSISTA') {
      crearAssist(form, instrumento, titulo, periodo);
      continue;
    }

    const pagina = form.addPageBreakItem().setTitle(titulo);
    if (instrumento.codigo === 'CRIES8') {
      // Sección opcional: se responde completa o se deja vacía (el sistema rechaza respuestas parciales).
      pagina.setHelpText((periodo ? periodo + '. ' : '') +
        'Responde esta sección solo si viviste un evento traumático. Si la respondes, contesta todas las preguntas.');
      form.addParagraphTextItem().setTitle(PREGUNTA_EVENTO);
      for (const item of instrumento.items) {
        form.addMultipleChoiceItem().setTitle(item.texto).setChoiceValues(item.opciones);
      }
      continue;
    }

    if (periodo) pagina.setHelpText(periodo);
    for (const item of instrumento.items) {
      form.addMultipleChoiceItem()
        .setTitle(item.texto)
        .setChoiceValues(item.opciones)
        .setRequired(true);
    }
    if (instrumento.codigo === 'GAD7') {
      form.addMultipleChoiceItem()
        .setTitle(PREGUNTA_FUNCIONAL)
        .setHelpText('Opcional.')
        .setChoiceValues(OPCIONES_FUNCIONAL);
    }
  }

  Logger.log('Formulario creado.');
  Logger.log('Para editarlo: ' + form.getEditUrl());
  Logger.log('Para compartirlo con los alumnos: ' + form.getPublishedUrl());
}

// Consumo de sustancias: por cada sustancia, una sección con la primera pregunta y otra con las 6 restantes.
// "No" salta a la primera pregunta de la siguiente sustancia (o envía el formulario si es la última); "Sí" sigue.
// Primero se crean todas las secciones y después se asignan los saltos, porque un salto necesita que su destino exista.
function crearAssist(form, instrumento, titulo, periodo) {
  const p1 = instrumento.items.find((item) => item.numero === 1);
  const resto = instrumento.items.filter((item) => item.numero !== 1);
  const secciones = [];

  CATALOGO.sustancias.forEach((sustancia, indice) => {
    const paginaP1 = form.addPageBreakItem().setTitle(titulo + ': ' + sustancia);
    if (indice === 0) {
      paginaP1.setHelpText((periodo ? periodo + '. ' : '') +
        'Se pregunta por cada sustancia. Si nunca la has usado, pasarás a la siguiente.');
    }
    const preguntaP1 = form.addMultipleChoiceItem()
      .setTitle(sustancia + SEPARADOR_SUSTANCIA + p1.texto)
      .setRequired(true);

    const paginaResto = form.addPageBreakItem().setTitle(titulo + ': ' + sustancia + ' (continuación)');
    for (const item of resto) {
      form.addMultipleChoiceItem()
        .setTitle(sustancia + SEPARADOR_SUSTANCIA + item.texto)
        .setChoiceValues(item.opciones)
        .setRequired(true);
    }
    secciones.push({ paginaP1: paginaP1, preguntaP1: preguntaP1, paginaResto: paginaResto });
  });

  secciones.forEach((seccion, indice) => {
    const siguiente = secciones[indice + 1];
    seccion.preguntaP1.setChoices(p1.opciones.map((opcion) => {
      if (opcion === 'Sí') return seccion.preguntaP1.createChoice(opcion, seccion.paginaResto);
      return siguiente
        ? seccion.preguntaP1.createChoice(opcion, siguiente.paginaP1)
        : seccion.preguntaP1.createChoice(opcion, FormApp.PageNavigationType.SUBMIT);
    }));
  });
}
