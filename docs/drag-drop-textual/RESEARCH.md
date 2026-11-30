# Arrastrar y soltar textual: investigación

## Resumen

Permitir que algunas preguntas de ordenar o relacionar se respondan con elementos de texto, sin depender de una imagen. El parser Python utilizará reglas locales y explícitas para reconocer estructuras que pueda extraer con seguridad. No se propone entrenar ni descargar un modelo en la primera versión.

## Problema

El esquema ya reconoce `single`, `multiple`, `hotspot` y `drag-drop`. Sin embargo, las preguntas `drag-drop` actuales se procesan como visuales: el parser Python descarta el contenido del área de respuesta y la interfaz muestra la imagen, la explicación y una autoevaluación, sin permitir colocar elementos.

En el PDF de ejemplo analizado hay 4 preguntas de arrastrar y soltar. Algunas describen secuencias y otras relaciones entre requisitos y elementos. La extracción de texto no garantiza que las listas y las soluciones estén presentes o sean inequívocas.

## Casos de uso

- Ordenar pasos o comandos en una secuencia.
- Relacionar requisitos con comandos, funciones u opciones.
- Seguir importando preguntas visuales antiguas sin alterar su comportamiento.
- Avisar y conservar el modo visual cuando la extracción no pueda construir una solución verificable.

## Investigación técnica

### Opciones

1. **Reglas locales con evidencia y revisión por umbral**
   - Reconocer indicaciones explícitas de ordenar o relacionar.
   - Extraer elementos, destinos y respuesta solo de estructuras textuales identificables.
   - Generar una interacción únicamente cuando todos los componentes y la clave sean válidos; si no, emitir una advertencia y conservar la pregunta visual.
   - Ventajas: determinista, local, auditable, sin dependencias ni servicios externos.
   - Límites: sensible a variaciones de formato e idiomas; un puntaje heurístico no es una probabilidad calibrada.

2. **Modelo de lenguaje local**
   - Podría clasificar instrucciones y proponer una estructura a partir de texto.
   - Añade descarga, tamaño, latencia y variabilidad; no puede recuperar contenido ausente ni garantizar la respuesta correcta.
   - No recomendado hasta medir fallos reales de las reglas.

3. **OCR y análisis visual**
   - Puede ayudar cuando el texto está dentro de una imagen.
   - Requiere dependencias y configuración adicionales; el orden espacial y las correspondencias todavía necesitan validación.
   - Fuera del alcance inicial. Mantener como extensión opcional si los PDFs reales lo justifican.

### Enfoque recomendado

Empezar con una extracción basada en reglas en Python. Tratar su puntuación como señal de confianza heurística, no como certeza estadística. Crear una pregunta interactiva solo si hay evidencia textual suficiente para construir y validar tanto el contenido como la solución. En cualquier otro caso, conservar la pregunta `drag-drop` visual e informar que requiere revisión.

No añadir OCR, modelos, descargas ni llamadas de red en la primera versión. Las preguntas con estructura extraída se pueden exportar como JSON e importar en la aplicación.

### Contrato de datos propuesto

Mantener `type: "drag-drop"` y añadir un campo opcional `interaction`:

```json
{
  "kind": "order",
  "items": [{ "id": "step-a", "text": "Primer paso" }],
  "targets": [{ "id": "position-1", "label": "1" }],
  "correct_placements": { "position-1": "step-a" }
}
```

`kind` será `order` o `match`. Para ordenar, los destinos representan posiciones; para relacionar, representan requisitos o categorías. La validación debe garantizar identificadores únicos, destinos completos y que cada colocación correcta apunte a un elemento y destino existentes. `interaction` será opcional para mantener compatibles los JSON existentes.

### Integración existente

- `parser/models.py` y `parser/parse.py` definen el contrato y parser CLI Python.
- `frontend/src/domain/question.ts` y `frontend/src/domain/exam.ts` definen y validan preguntas en el navegador.
- `frontend/src/services/examTextParser.ts` y `frontend/src/services/pdfParser.ts` realizan una ruta de parseo independiente en el navegador. No ejecutan el parser Python.
- `frontend/src/components/QuizPlayer.tsx` muestra preguntas y recoge respuestas.
- `frontend/src/hooks/useQuizSession.ts`, `frontend/src/domain/studyProgress.ts` y `frontend/src/services/storageService.ts` guardan y recuperan respuestas.
- `frontend/src/services/sessionHandoffService.ts` valida la identidad del examen y transfiere progreso mediante QR.
- `frontend/src/components/ResultsSummary.tsx` presenta la revisión final.

El campo opcional debe ser aceptado por ambos validadores. En la primera versión, la extracción enriquecida se hará en el CLI Python; el importador JSON de la app la mostrará. El parser de PDF del navegador seguirá con su comportamiento actual hasta que haya una decisión explícita de duplicar la heurística en TypeScript.

## UX y accesibilidad

No hacer que arrastrar sea la única forma de completar una pregunta. Proporcionar una alternativa operable con un clic o toque —por ejemplo, seleccionar un elemento y un destino mediante controles— además de soporte de teclado. El criterio WCAG 2.2 2.5.7 exige una alternativa de puntero simple a los movimientos de arrastre.

## Riesgos y mitigaciones

- **Formato ambiguo o contenido dentro de una imagen:** no inventar campos o respuestas; dejarla en modo visual y emitir una advertencia.
- **Interpretación incorrecta de la solución:** aceptar solo claves completas que pasen validación; probar con fixtures y PDFs reales autorizados.
- **Compatibilidad con progreso y QR:** incluir la nueva interacción en la identidad/fingerprint del examen y validar las colocaciones al guardar o importar una sesión.
- **Cambios de esquema:** campo opcional y pruebas de regresión para JSON visual y de opción existentes.
- **Accesibilidad y dispositivos táctiles:** ofrecer alternativa de clic/toque y teclado; el gesto de arrastrar será complementario.

## Referencias

- [WCAG 2.2: Understanding SC 2.5.7 Dragging Movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)
- [PyMuPDF: TextPage y extracción estructurada](https://pymupdf.readthedocs.io/en/latest/textpage.html)
- Código actual: `parser/models.py`, `parser/parse.py`, `frontend/src/domain/exam.ts`, `frontend/src/services/examTextParser.ts`, `frontend/src/components/QuizPlayer.tsx`, `frontend/src/hooks/useQuizSession.ts` y `frontend/src/services/sessionHandoffService.ts`.

## Decisiones pendientes

- No son bloqueantes para la primera fase: el mecanismo para introducir manualmente una pregunta cuando el parser la deja en modo visual, y si añadir OCR opcional tras evaluar PDFs que no tengan texto seleccionable.
- Si las reglas no alcanzan una precisión aceptable en muestras representativas, evaluar un modelo local en una fase separada; no habilitar generación automática de respuestas sin revisión.
