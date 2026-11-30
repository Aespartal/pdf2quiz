# Arrastrar y soltar textual: progreso

## Estado: Completado y verificado (actualización navegador)

## Referencias

- Investigación: [RESEARCH.md](./RESEARCH.md)
- Implementación: [IMPLEMENTATION.md](./IMPLEMENTATION.md)

## Progreso por fases

### Fase 1: Contrato de interacción compatible
**Estado:** Completada

#### Tareas
- [x] Definir los modelos Python y tipos TypeScript opcionales para `order` y `match`.
- [x] Validar referencias, identificadores únicos y soluciones completas en ambos validadores.
- [x] Añadir pruebas que cubran contratos válidos, inválidos y datos antiguos.

#### Decisiones
- La interacción se representa como un mapa `targetId -> itemId`.
- El campo es opcional; las preguntas antiguas mantienen su modo visual.

#### Bloqueos
- Ninguno.

### Fases 2-5
**Estado:** Completadas.

#### Fase 2: extracción local
- [x] Convertir secuencias `Step N:` consecutivas y correspondencias completas `Box N:` alineadas con viñetas.
- [x] Conservar como visuales los ejercicios incompletos y emitir una advertencia.
- [x] Verificar el PDF de ejemplo: 153 como orden, 156 y 158 como relación; 172 permanece visual.

#### Fase 3: interacción
- [x] Añadir interacción de ordenar y relacionar con asignación por clic/toque, teclado y arrastre opcional.
- [x] Validar colocaciones completas y calcular aciertos exactos.
- [x] Mantener el comportamiento de hotspot y drag-and-drop visual antiguo.

#### Fase 4: sesión
- [x] Guardar y validar colocaciones parciales en el progreso de sesión.
- [x] Incluir las interacciones en el fingerprint del QR, sin cambiar el fingerprint previo de exámenes sin interacciones.
- [x] Mostrar solución y respuesta enviada al revisar preguntas falladas del simulacro.

#### Fase 5: verificación y documentación
- [x] Actualizar contrato y límites de extracción en ambos README.
- [x] `python -m unittest discover -s parser -p test_parse.py` (11 pruebas correctas).
- [x] `npm test` (9 archivos, 49 pruebas correctas tras añadir cobertura del parser de navegador).
- [x] `npm run lint` (correcto).
- [x] `npm run build` (correcto; Vite conserva su aviso existente sobre chunks grandes).

## Registro de sesión

### 2026-11-30
- Inspeccionado el texto extraído del PDF GH-300: preguntas 153, 156 y 158 exponen secuencias o pares `Box` verificables en su explicación; la 172 no expone todas las respuestas en texto y debe permanecer visual.
- Integración prevista con los cambios locales preexistentes de búsqueda, barajado, navegación y niveles de repaso; esos cambios no se revertirán.
- Tras comprobar que la web desplegada procesa los PDF en el navegador y no con Python, se implementaron reglas equivalentes en `frontend/src/services/examTextParser.ts`. `pdfParser.ts` no adjunta imágenes a las preguntas convertidas y el reproductor tampoco las muestra.

## Archivos cambiados

- `parser/models.py`
- `parser/parse.py`
- `frontend/src/domain/question.ts`
- `frontend/src/domain/exam.ts`
- `docs/drag-drop-textual/`

## Decisiones arquitectónicas

- Las reglas Python solo convierten secuencias numeradas explícitas o correspondencias `Box N` que coincidan uno a uno con requisitos en viñetas.
- El fallback conserva la pregunta visual y comunica que no pudo estructurarse; no se infieren respuestas incompletas.
- La interacción accesible ofrecerá clic/toque y teclado; arrastrar será opcional.
- Las respuestas interactivas viven en `placementsByQuestion` dentro de la sesión activa. Los JSON y sesiones antiguos sin estos campos siguen siendo válidos.
