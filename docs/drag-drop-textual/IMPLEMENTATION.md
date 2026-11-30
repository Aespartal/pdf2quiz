# Arrastrar y soltar textual: plan de implementación

## Resumen

Añadir preguntas de ordenar y relacionar que puedan responderse con texto. El flujo será local y determinista en su primera versión: reglas Python reconocen casos con estructura y solución explícitas; preguntas ambiguas conservan el modo visual. La aplicación ofrecerá interacción de arrastre opcional, alternativas de clic/toque y teclado, corrección exacta, persistencia y transferencia de sesión.

## Prerrequisitos

- Mantener compatibilidad con preguntas visuales `drag-drop` existentes y el formato JSON actual.
- No añadir dependencias de IA, OCR ni servicios externos en la primera versión.
- Usar el contrato y riesgos registrados en [RESEARCH.md](./RESEARCH.md).

## Resumen de fases

1. Añadir y validar el contrato opcional de interacción.
2. Implementar extracción heurística local en Python con salida segura.
3. Implementar respuesta interactiva accesible y corrección.
4. Persistir y transferir colocaciones de la sesión.
5. Completar revisión, documentación y pruebas de integración.

---

## Fase 1: Contrato de interacción compatible

### Objetivo

Definir `interaction` para preguntas `drag-drop` de tipo `order` o `match` y aceptar el campo en los modelos Python y TypeScript.

### Tareas

- [x] Añadir tipos para elementos, destinos, solución y variante de interacción.
- [x] Validar identificadores únicos, referencias válidas y una colocación correcta por destino.
- [x] Permitir `interaction` ausente en preguntas existentes; conservar la validación visual actual.
- [x] Añadir fixtures JSON de ordenar/relacionar y regresiones para preguntas visuales y de opción existentes.

### Criterios de éxito

- Ambos validadores aceptan el mismo esquema interactivo y rechazan referencias o destinos inválidos.
- JSON antiguo de preguntas visuales y de opción sigue siendo válido sin migración.
- Las pruebas de parser Python y validador TypeScript pasan.

### Archivos probablemente afectados

- `parser/models.py`, `parser/test_parse.py`
- `frontend/src/domain/question.ts`, `frontend/src/domain/exam.ts`, pruebas de dominio

---

## Fase 2: Extracción heurística en Python

### Objetivo

Convertir a interacción estructurada únicamente preguntas textuales cuya instrucción, elementos, destinos y respuesta puedan identificarse con reglas explícitas.

### Tareas

- [x] Detectar instrucciones reconocidas de secuencia y correspondencia en el bloque de pregunta.
- [x] Extraer candidatos y clave de respuesta cuando estén representados como texto con estructura admitida.
- [x] Validar la interacción con el contrato antes de agregarla a la pregunta.
- [x] Generar advertencias descriptivas y conservar el tipo visual cuando haya datos incompletos, ambiguos o inválidos.
- [x] Añadir pruebas positivas y negativas para cada patrón soportado; confirmar que no se requiere una nueva dependencia.

### Criterios de éxito

- Los casos soportados producen `interaction` con solución completa y válida.
- Una pregunta sin evidencia suficiente no recibe una solución inferida; el parser devuelve la representación visual existente y una advertencia.
- Las preguntas `single`, `multiple` y visuales actuales no cambian de comportamiento.

### Archivos probablemente afectados

- `parser/parse.py`, `parser/models.py`, `parser/test_parse.py`
- `README.md` para documentar patrones soportados y límites

---

## Fase 3: Interacción y corrección accesibles

### Objetivo

Responder preguntas importadas con `interaction`, manteniendo el flujo visual antiguo cuando no exista ese campo.

### Tareas

- [x] Mostrar elementos movibles y destinos según `kind`.
- [x] Admitir arrastrar y soltar como método opcional, más controles alternativos de clic/toque y teclado.
- [x] Permitir deshacer/reemplazar colocaciones y dar estado accesible a lectores de pantalla.
- [x] Corregir mediante igualdad exacta de colocaciones y presentar acierto/error y explicación según el modo de estudio.
- [x] Evitar que una pregunta nueva sin respuesta se envíe como correcta o quede bloqueada sin salida.

### Criterios de éxito

- Se pueden completar preguntas de ordenar y relacionar sin imagen.
- La misma respuesta puede construirse sin arrastrar y con teclado.
- La corrección reconoce el mapa exacto y rechaza destinos vacíos, duplicados o respuestas incompletas.
- Preguntas visuales antiguas siguen usando revelado de solución y autoevaluación.

### Archivos probablemente afectados

- `frontend/src/components/QuizPlayer.tsx`, componentes nuevos de interacción si hacen falta
- `frontend/src/hooks/useQuizSession.ts`
- `frontend/src/App.css` y estilos relacionados
- Pruebas de componentes y sesión

---

## Fase 4: Persistencia, reanudación y QR

### Objetivo

Conservar colocaciones activas al navegar, recargar, reanudar y transferir una sesión.

### Tareas

- [x] Añadir colocaciones por pregunta al estado de sesión activo.
- [x] Validar y normalizar colocaciones al leer y escribir progreso.
- [x] Incluir el contrato de interacción en la identidad del examen usada por el fingerprint del QR.
- [x] Incluir y validar la respuesta activa en el handoff sin romper sesiones existentes sin colocaciones.
- [x] Mostrar la solución esperada al revisar una respuesta incorrecta.

### Criterios de éxito

- Las colocaciones sobreviven a cambio de pregunta, reanudación local y transferencia QR.
- El importador rechaza colocaciones inválidas o un QR asociado a una interacción diferente.
- Sesiones guardadas anteriores continúan cargándose.

### Archivos probablemente afectados

- `frontend/src/domain/studyProgress.ts`
- `frontend/src/hooks/useQuizSession.ts`
- `frontend/src/services/storageService.ts` y sus pruebas
- `frontend/src/services/sessionHandoffService.ts` y sus pruebas
- `frontend/src/components/ResultsSummary.tsx`

---

## Fase 5: Validación integral y documentación

### Objetivo

Verificar el flujo completo y explicar qué patrones puede reconocer el parser.

### Tareas

- [x] Añadir casos de prueba para JSON interactivo, fallback visual, resultados y reanudación.
- [x] Ejecutar pruebas Python y pruebas/build/lint del frontend.
- [x] Actualizar el contrato JSON y las instrucciones CLI del README.
- [x] Documentar limitaciones: formatos heurísticos admitidos, necesidad de revisión y falta de OCR/modelo en esta entrega.
- [x] Probar el PDF de ejemplo y ajustar reglas solo con evidencia textual verificable.

### Criterios de éxito

- Las pruebas del parser y del frontend pasan.
- El README describe con precisión las capacidades del CLI Python y del parser de navegador.
- Ninguna pregunta ambigua se presenta como respuesta fiable sin revisión.

### Archivos probablemente afectados

- `README.md`
- Pruebas de parser, validador, componente, persistencia y transferencia

---

## Después de la implementación

- [x] Mantener OCR local opcional para una fase futura; no se justifica en esta muestra.
- [x] Posponer un modelo local hasta demostrar límites de las reglas con casos etiquetados.
- [x] No introducir OCR ni un modelo en este MVP.

## Notas

- La puntuación de reglas, si se implementa, debe llamarse confianza heurística y no probabilidad de acierto.
- La ruta de PDF del navegador no ejecuta Python, por lo que implementa reglas equivalentes en TypeScript. Las reglas se prueban en ambas rutas; el OCR y la extracción desde píxeles siguen fuera de alcance.
- La interacción por arrastre tendrá siempre alternativas accesibles de clic/toque y teclado.
