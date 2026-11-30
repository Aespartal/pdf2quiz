# pdf2quiz

Frontend React 19 + TypeScript + Vite para importar exámenes PDF y JSON desde el navegador. Los PDF se procesan localmente con `pdfjs-dist`; los archivos no se suben a un servidor.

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

El contrato compartido mantiene `title`, `source_file`, `total_questions` y `questions`. Las preguntas pueden ser `single`, `multiple`, `hotspot` o `drag-drop`. Las visuales admiten opciones y respuestas vacías, pero requieren enunciado y explicación; las imágenes son opcionales.

El CLI guarda las imágenes incrustadas en `public/exam-assets/` y las referencia desde el JSON sin base64. El importador del navegador conserva recortes de las páginas como imágenes WebP en memoria. Para Hotspot y Drag & Drop, el reproductor permite revelar la explicación y autoevaluar la respuesta. Al iniciar una sesión se puede elegir modo práctica o examen, tamaño personalizado y, para los simulacros, un límite opcional de hasta 600 minutos. El temporizador usa una fecha límite persistida para conservar el tiempo real al reanudar y entrega automáticamente el simulacro cuando se agota; las preguntas restantes se añaden al repaso. El progreso por examen y las sesiones activas se guardan en `localStorage`; la caché del último examen usa IndexedDB para admitir la reanudación sin límites pequeños de almacenamiento.

## PDF y despliegue

El worker de PDF.js se empaqueta como recurso de Vite y se carga solo al importar un PDF. La configuración de `base: './'` genera rutas relativas para facilitar despliegues bajo una subruta, como GitHub Pages.

La importación desde carpeta usa `webkitdirectory`; si el navegador no ofrece ese selector, se pueden elegir varios archivos PDF o JSON. El parser admite PDFs con texto seleccionable en formatos VCE/PassLeader; los PDF escaneados requieren OCR y no se convierten.
