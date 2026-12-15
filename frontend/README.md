# pdf2quiz

Frontend React 19 + TypeScript + Vite para importar exámenes PDF y JSON desde el navegador. Los PDF se procesan localmente con `pdfjs-dist`; por defecto los archivos no se suben a un servidor.

## Desarrollo

Desde `frontend/`:

```sh
npm install
npm run dev
npm test
npm run lint
npm run build
```

## Organización

- `src/domain/`: modelos y validación del contrato del examen y lógica pura de planificación/progreso, sin dependencias de UI.
- `src/services/`: extracción PDF, reconstrucción de texto, parseo VCE/PassLeader, descarga JSON, progreso local y caché del último examen.
- `src/hooks/`: coordinación de importación, selección de tandas y persistencia/reanudación de la sesión.
- `src/components/`: importación, reproductor de preguntas y resumen de resultados.

## Derechos de uso

El proyecto no incluye exámenes de terceros ni concede permisos sobre su contenido. Importa únicamente
PDF o JSON propios o autorizados, y no redistribuyas preguntas, explicaciones, imágenes o activos extraídos
sin una licencia que lo permita.

El contrato compartido mantiene `title`, `source_file`, `total_questions` y `questions`. Las preguntas pueden ser `single`, `multiple`, `hotspot` o `drag-drop`. Las visuales admiten opciones y respuestas vacías, pero requieren enunciado y explicación; las imágenes son opcionales.

El CLI guarda las imágenes incrustadas en `public/exam-assets/` y las referencia desde el JSON sin base64. El importador del navegador conserva recortes de las páginas como imágenes WebP en memoria. Para Hotspot y Drag & Drop, el reproductor permite revelar la explicación y autoevaluar la respuesta. Al iniciar una sesión se puede elegir modo práctica o examen, tamaño personalizado y, para los simulacros, un límite opcional de hasta 600 minutos. El temporizador usa una fecha límite persistida para conservar el tiempo real al reanudar y entrega automáticamente el simulacro cuando se agota; las preguntas restantes se añaden al repaso. El progreso por examen y las sesiones activas se guardan en `localStorage`; la caché del último examen usa IndexedDB para admitir la reanudación sin límites pequeños de almacenamiento.

El repaso distribuye las preguntas en tres niveles: una respuesta incorrecta vuelve a la caja 1, un acierto la sube un nivel y dos aciertos consecutivos la dominan en la caja 3. Las cajas 1 y 2 se priorizan en el repaso; la caja 3 se incluye en sesiones generales o si está marcada. En el plan de estudio se pueden buscar términos en enunciados, opciones y explicaciones, y mezclar las opciones de respuesta para cada tanda. Durante una sesión, ← y → permiten navegar entre preguntas sin perder selecciones pendientes; la mezcla y los borradores se conservan al reanudar o transferir la sesión.

El parser PDF del navegador y el CLI Python pueden producir `interaction` para preguntas `drag-drop` de tipo `order` o `match`. El reproductor permite asignar elementos a destinos mediante arrastrar o seleccionándolos con clic/toque y teclado; las colocaciones se guardan en la sesión y se incluyen en el QR. Ambos parsers convierten secuencias completas `Step N:` y correspondencias `Box N:` alineadas con requisitos en viñetas. Las preguntas ambiguas siguen siendo visuales y generan una advertencia. Para las preguntas convertidas se oculta la imagen.

Después de desplegar cambios en las reglas de análisis, vuelve a importar el PDF original para regenerar el examen; la aplicación puede restaurar una versión analizada anteriormente desde su caché local.

## PDF y despliegue

El worker de PDF.js se empaqueta como recurso de Vite y se carga solo al importar un PDF. La configuración de `base: './'` genera rutas relativas para facilitar despliegues bajo una subruta, como GitHub Pages.

La importación desde carpeta usa `webkitdirectory`; si el navegador no ofrece ese selector, se pueden elegir varios archivos PDF o JSON. El parser admite PDFs con texto seleccionable en formatos VCE/PassLeader; los PDF escaneados requieren OCR y no se convierten.
La pantalla de importación explica cuándo usar un archivo o una carpeta. Después de importar, el plan permite elegir origen, tamaño de tanda, modo práctica/examen y temporizador.
Antes del análisis, la aplicación exige confirmar que el usuario tiene permiso para usar el archivo. Los PDF se limitan a 50 MB y 1000 páginas; los JSON se limitan a 10 MB. También se verifican la firma PDF, la sintaxis JSON y la integridad estructural del examen, incluidos IDs duplicados y referencias a opciones inexistentes.

## Transferir una sesión al móvil

Durante una sesión, el botón **Pasar al móvil** genera localmente un QR con la sesión activa y el progreso comprimidos en el fragmento del enlace. No se suben el examen ni el PDF y no hace falta configurar un servidor. El dispositivo receptor debe abrir la misma app e importar el mismo examen para validar y reanudar la sesión.

El QR es reutilizable y representa una copia del estado en el momento de generarlo; no sincroniza cambios posteriores. Al confirmar que se abrió en el otro dispositivo, la sesión local se pausa en este dispositivo.

## Traducción EN → ES bajo demanda

En el reproductor, pulsa **Traducir al español** para traducir el enunciado, las opciones y la explicación de la pregunta actual. La inferencia se ejecuta en el navegador con Transformers.js y el modelo `Xenova/opus-mt-en-es`; el examen original y las respuestas correctas no se modifican. Las traducciones se guardan en IndexedDB por examen, pregunta y versión del modelo. La primera vez se descargan los archivos del modelo desde Hugging Face, pero el texto del examen no se envía a un servicio de traducción. Los textos dentro de imágenes no se traducen.

La tarjeta permite copiar por separado el enunciado con sus opciones y, una vez revelada, la respuesta correcta con su explicación para traducirlos con otra herramienta.
