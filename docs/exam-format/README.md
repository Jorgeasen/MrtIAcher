# Formato de las pruebas de certificación (PEC) de inglés, EOI Andalucía

Referencia común a B1 y B2 para la configuración de MrtIAcher (`content/exam-specs/*.json`). Los detalles por nivel están en [`andalucia-b1.md`](./andalucia-b1.md) y [`andalucia-b2.md`](./andalucia-b2.md).

- **Vigencia:** curso 2025/26 (convocatoria ordinaria de junio de 2026 y extraordinaria de septiembre de 2026). Investigación hecha el 2026-12-01.
- **Convención de fuentes:** cada dato lleva la referencia `[Sn]` de la tabla de fuentes del final. Lo que es una inferencia nuestra se marca como **Suposición**. Lo que no se pudo verificar está en las secciones "Sin confirmar".
- **Si la normativa cambia,** se edita el JSON, no el código (spec §6.1). Este documento es la fuente humana del JSON.

> **No se reproducen exámenes oficiales en este repositorio.** Ni textos, ni preguntas, ni audios, ni transcripciones, ni la Guía de Evaluación y Calificación (GEC, "destinada exclusivamente al profesorado"). Aquí solo hay hechos de formato (cifras, tipos de tarea, nombres de criterios) con su fuente. El contenido de práctica de la app se genera aparte y es original.

## 1. Marco normativo

| Norma                                                                               | Qué fija                                                                                                                                                   | Fuente |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Real Decreto 1041/2017 (currículo básico de los niveles de idiomas)                 | Marco estatal de las enseñanzas de idiomas. Citado por las fuentes andaluzas, no consultado directamente.                                                  | [S1]   |
| Decreto 499/2019 (ordenación y currículo de las enseñanzas de idiomas en Andalucía) | Currículo andaluz. Citado por las fuentes andaluzas, no consultado directamente.                                                                           | [S1]   |
| Orden de 11/11/2020 (BOJA 227, 24/11/2020), arts. 16, 20, 21 y 22                   | Cinco actividades independientes no eliminatorias (art. 16.1), puntuación 0-10 con un decimal (art. 21.2), regla de Apto (art. 21.4), septiembre (art. 22) | [S1]   |
| Resolución de 3/03/2026 (BOJA 46, 09/03/2026), convocatoria 2025/26                 | Calendario, horarios (Anexo III), calificación (apartado décimo); pruebas de inglés comunes a todas las EOI                                                | [S3]   |
| Convocatoria anual                                                                  | Se publica cada curso; los cambios entre años están en sus anexos.                                                                                         | [S3]   |

Se revisaron las resoluciones BOJA 2022/54, 2023/53, 2025/29, 2025/52 y 2025/221: ninguna modifica la regla de Apto, ni las duraciones, ni el número de tareas. BOJA 2025/29 es la vía de Bachillerato bilingüe (horario escolar con COMTE de B2 en 60 min) y **no aplica** a candidatos de la EOI [S8].

## 2. Estructura general

Cinco actividades de lengua, independientes y no eliminatorias [S1, art. 16.1], agrupadas en cuatro partes y dos sesiones [S2, apdo. 5]:

| Parte | Actividad                                                                | Sesión                                                          |
| ----- | ------------------------------------------------------------------------ | --------------------------------------------------------------- |
| 1     | COMTE (comprensión de textos escritos)                                   | Escrita (un solo día)                                           |
| 2     | COMTO (comprensión de textos orales)                                     | Escrita                                                         |
| 3     | PROCOTE (producción y coproducción escritas) + MEDTE (mediación escrita) | Escrita                                                         |
| 4     | PROCOTO (producción y coproducción orales) + MEDTO (mediación oral)      | Oral (fecha fijada por cada EOI, antes o después de la escrita) |

Mapeo con las actividades del dominio de la app: `reading` = COMTE, `listening` = COMTO, `writing` = PROCOTE, `speaking` = PROCOTO, `mediation` = MED (MEDTE + MEDTO).

- **Sesión escrita:** identificación 15 min; COMTE; pausa de 5 min (la guía dice 5-10); COMTO 45 min; descanso 15 min; PROCOTE/MEDTE. No se puede salir de la sala durante la pausa [S2, apdo. 5.1; S3, Anexo III].
- **Sesión oral:** en parejas (tríos solo si el número es impar). 20 min de preparación simultánea de las tres tareas, con notas breves en papel sellado (sin leerlas de forma lineal), más 20 min de actuación: 40 min por pareja (45 por trío) [S2, apdo. 5.2].
- Orden de actuación: monólogos A y B (incluida la mediación oral) y después el diálogo. Tiempo por persona: producción 5-5,5 min, mediación 2-2,5 min; diálogo en torno a 5 min por pareja (7 por trío) [S2, apdo. 5.2].
- Las pruebas de inglés B1 y B2 las elabora una comisión central, comunes a todas las EOI [S3, segundo 1]. Oficiales y libres hacen el mismo examen con las mismas reglas [S1, arts. 15.4-15.5; S2, apdo. 3].

### La mediación

La mediación se puntúa como una actividad propia (la quinta) [S2, apdo. 7.1], pero no es una parte separada:

- **Mediación escrita (MEDTE):** va integrada en una de las dos tareas de PROCOTE, la de coproducción. Es **un solo texto que se corrige dos veces**, con criterios independientes: como coproducción (sobre 40) y como mediación escrita (sobre 20) [S2, apdo. 5.1; S6].
- **Mediación oral (MEDTO):** es una de las tres tareas de la parte oral (confirmado) [S2, apdos. 12.2 y 13.2].
- La nota de Mediación suma MEDTE (20) + MEDTO (20) = 40 y se convierte a 0-10 [S6].
- En los modelos 2024-2026 el texto fuente de la mediación está **en inglés** (escrita: email o WhatsApp más infografía; oral: infografía que se convierte en un "mensaje de voz") y la salida también es en inglés [S5]. No se ha visto mediación con fuente en español.

## 3. Puntuaciones y conversión a la escala de 10

Máximos brutos por actividad, idénticos en B1 y B2 [S6, tabla de puntuación de la GEC 2025/26]:

| Actividad          | Máximo bruto | Composición                                                       | Mínimo (50 %) |
| ------------------ | ------------ | ----------------------------------------------------------------- | ------------- |
| COMTE (reading)    | 26           | 3 tareas, 6 + 10 + 10 ítems, 1 punto por ítem                     | 13            |
| COMTO (listening)  | 26           | 3 tareas, 6 + 10 + 10 ítems, 1 punto por ítem                     | 13            |
| PROCOTE (writing)  | 80           | 40 (producción) + 40 (coproducción), un solo corrector            | 40            |
| PROCOTO (speaking) | 200          | 2 tareas × 50 puntos × 2 examinadores                             | 100           |
| Mediación          | 40           | 20 escrita (un corrector) + 20 oral (2 examinadores, 10 cada uno) | 20            |

- Cada actividad se califica de 0 a 10 con un decimal [S1, art. 21.2] y pesa lo mismo (20 %) [S6].
- Ítems de comprensión: 1 punto por acierto y 0 por error o en blanco [S2, apdo. 7.1].
- **Penalización:** en las tareas de emparejar se resta 1 punto por cada opción de más usada ("se restará un punto por cada respuesta de más dada") [S5, portada de los exámenes 2025/26].
- **Semántica de la penalización** (decisión de implementación; la portada solo dice "un punto por cada respuesta de más"):
  - Una "respuesta de más" es dar más de una respuesta en un ítem o, en matching y gapped-text con opciones no reutilizables, usar una misma opción en más ítems de los que admite la clave.
  - Si una opción no reutilizable aparece en k ítems, son k − 1 respuestas de más y cada una resta `penaltyPerExtraAnswer` (1). El ítem cuya clave es esa opción sigue puntuando.
  - La puntuación de una tarea nunca baja de 0. Con opciones reutilizables (p. ej. elegir el hablante A-E de B2 reading-2) no hay respuestas de más por repetir opción.
  - La nota de la sección usa la suma de los puntos ya penalizados de las 3 tareas (cada una con mínimo 0) sobre 26.
  - El modelo de B1 reading-2 usa 12 frases para 10 huecos (2 distractores, modelos de 2026; el de 2019/20 tenía 1) y B2 reading-2 usa 5 opciones reutilizables: ambos están marcados como `assumption` en la configuración.
- Producción oral: la nota es la suma de las calificaciones de los dos examinadores [S2, apdo. 7.1; S3, décimo 5].
- **Suposición:** la conversión de la puntuación bruta a la escala de 0-10 es lineal (`bruta / máximo × 10`) con 1 decimal. La GEC dice que se consigna "la equivalencia en una escala de diez puntos con un decimal" y el 50 % equivale a 5,0 y el 65 % a 6,5, pero la fórmula no está publicada; la linealidad está implícita [S6].
- **Suposición:** no se ha encontrado una guía de las personas candidatas del curso 2025/26; se asume que sigue vigente la de 2024/25 (S2), corroborada por los modelos de 2026 [S5] y BOJA 2026/46 [S3].
- **Suposición:** la media **no se redondea** al decidir Apto: una media de 6,48 no supera el 6,5. Es la lectura más estricta, porque la regla no dice nada al respecto [S1, art. 21.4].

## 4. Regla de Apto

Es Apto el candidato que cumple las tres condiciones [S1, art. 21.4; S2, apdo. 7.1; S3, décimo 6]:

1. se ha presentado a todas las partes;
2. tiene **al menos 5** en cada una de las cinco actividades;
3. la **media aritmética** de las cinco actividades es **al menos 6,5**.

- Si alguna actividad está por debajo de 5, el resultado es No apto sin mirar la media. La app muestra la media solo a título informativo; la decisión es No apto en cualquier caso.
- Una parte no presentada es No apto; si no se presenta ninguna, el resultado es NP [S1, art. 21.3].
- El Apto lleva una nota numérica entre 6,5 y 10 [S1, art. 21.4].
- Los umbrales (5,0 y 6,5) están en la escala de 10, no expresados como porcentajes.

## 5. Convocatoria extraordinaria (septiembre)

Solo hay dos convocatorias por curso. En septiembre [S1, art. 22; S2, apdo. 4]:

| Nota de la actividad en junio | En septiembre                                               |
| ----------------------------- | ----------------------------------------------------------- |
| 6,5 o más                     | Exenta: se conserva la nota para el cálculo final           |
| Menos de 5 o no presentada    | Obligatoria                                                 |
| Entre 5 y 6,5                 | Opcional; la nueva nota no puede ser inferior a la anterior |

Las notas no se arrastran de un curso al siguiente (resumen de la investigación sobre el art. 32 de la Orden [S1], no verificado literalmente).

## 6. Rúbricas

Las rúbricas oficiales son las "Hojas de observación" de la Junta (2025/26, borrador) y las tablas de mediación escrita y oral de B1/B2 (31/01/2023) [S7]. La estructura es común a B1 y B2; los descriptores cambian con el nivel. Aquí solo se recogen los nombres de los criterios.

**Escala de bandas** (todas las hojas): cada criterio se marca en una fila con las columnas `10, 9, 8, 7, 6.5, 5, 4, 2.5, 1, 0`. El 6,5 es el nivel de Apto y el 5 el mínimo para aprobar. Todos los criterios de una actividad pesan lo mismo [S7]. Solo las columnas 10, 8, 6,5, 4 y 1 llevan descriptor; 9, 7, 5 y 2,5 son marcas intermedias entre dos descriptores, y el 0 es un único juicio sobre el texto entero (no alcanza ni la banda más baja o no responde a la tarea). Comprobado en las hojas de observación 2025/26 (producción y coproducción escrita B1, mediación escrita B1/B2) y en la tabla de mediación escrita de 2023 [S7]. La app usa esas bandas ancla (`ANCHOR_BANDS`).

| Actividad                                | Criterios                                                                                            | Puntos                                                        |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Producción escrita (por tarea)           | Cumplimiento de la tarea; Organización del texto; Riqueza y variedad; Corrección                     | 4 × 10 = 40                                                   |
| Coproducción escrita                     | Los mismos cuatro                                                                                    | 4 × 10 = 40                                                   |
| Producción oral (por tarea y examinador) | Cumplimiento de la tarea; Organización del texto; Control fonológico; Riqueza y variedad; Corrección | 5 × 10 = 50                                                   |
| Coproducción oral (por examinador)       | Cumplimiento de la tarea; Interacción; Control fonológico; Riqueza y variedad; Corrección            | 5 × 10 = 50                                                   |
| Mediación escrita                        | Cumplimiento de la tarea; Estrategias de mediación                                                   | 2 × 10 = 20                                                   |
| Mediación oral (por examinador)          | Cumplimiento de la tarea; Estrategias de mediación                                                   | 2 × 10 = 20, entre 2 = 10 por examinador; total del equipo 20 |

Fuentes: [S2, apdo. 7.2] para los nombres de criterios y [S7] para escala y puntos.

## 7. Sin confirmar

- Fórmula exacta de conversión bruta a 0-10 y regla de redondeo de la media (ver Suposiciones, apdo. 3).
- Versión final (no borrador) de las hojas de observación 2025/26.
- Calendario y convocatoria del curso 2026/27: no encontrados.
- Fechas y tasas de matrícula libre de 2025/26 y 2026/27.
- Documento anual de especificaciones (art. 16.4 de la Orden): no encontrado.
- Contenido de los modelos de 2021-2023 (formato 7z con audio, no abiertos) y de las tarjetas orales PROCOTO/MEDTO de 2024-2026 (no están en los zips).
- Si la integración de la mediación escrita es una novedad respecto a cursos anteriores (en 2021/22 había un ejercicio de mediación separado).

## 8. Fuentes

Solo fuentes oficiales andaluzas. Los exámenes (S5) se consultaron únicamente para extraer hechos de formato.

| Ref. | Título                                                                                                 | Año       | URL                                                                                                                                                                                         |
| ---- | ------------------------------------------------------------------------------------------------------ | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1   | Orden de 11 de noviembre de 2020 (BOJA 227)                                                            | 2020      | https://juntadeandalucia.es/boja/2020/227/13                                                                                                                                                |
| S2   | Guía de las personas candidatas, PEC, curso 2024/2025                                                  | 2024/25   | https://www.juntadeandalucia.es/educacion/portales/documents/20123/836079/Gu%C3%ADa%20de%20las%20personas%20candidatas%20PEC-2024-2025.pdf/425602b7-866d-5452-e084-f206f2186ef5?version=1.0 |
| S3   | Resolución de 3/03/2026, convocatoria de las pruebas de certificación 2025/26 (BOJA 46)                | 2026      | https://www.juntadeandalucia.es/boja/2026/46/BOJA26-046-00026-3164-01_00334384.pdf                                                                                                          |
| S4   | Página de pruebas de certificación de la Junta de Andalucía                                            | 2026      | https://www.juntadeandalucia.es/organismos/educacion/areas/ensenanzas-escolarizacion/idiomas/paginas/pruebas-certificacion-idiomas.html                                                     |
| S5   | Modelos de exámenes de convocatorias anteriores (inglés B1 y B2, ordinaria y extraordinaria 2024-2026) | 2024-2026 | https://www.juntadeandalucia.es/educacion/portales/web/educacion/alumnado/idiomas/pruebas-de-certificacion/modelos-convocatoria-anterior                                                    |
| S6   | GEC 2025/26, solo cifras de la tabla de puntuación (fichero `ING_B2_GEC_ORD_2026.pdf`; B1 idéntica)    | 2026      | https://www.juntadeandalucia.es/educacion/portales/documents/20123/6085986/ING-B2-Ordinaria-2026/36821552-36a0-30e5-a669-573d214bbe19?version=1.0                                           |
| S7   | Hojas de observación 2025-2026 (borrador) y tablas de mediación escrita y oral B1/B2 (31/01/2023)      | 2023-2026 | Listadas en https://www.juntadeandalucia.es/educacion/portales/web/educacion/alumnado/idiomas/pruebas-de-certificacion (hojas: carpeta 836079; tablas de mediación: carpeta 837433)         |
| S8   | BOJA 29, 12/02/2025 (certificación B2 en Bachillerato bilingüe, solo para contrastar)                  | 2025      | https://cdn.juntadeandalucia.es/boja/2025/29/BOJA25-029-00015-1806-01_00315415.pdf                                                                                                          |
