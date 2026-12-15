# pdf2quiz

Convert IT certification exam PDFs (VCE / PassLeader formats) into an interactive, self-hosted web quiz simulator. Import and study locally, including transferring an active session to a phone with a local QR code.

## Features

- **Direct Browser Ingestion (Zero-Backend):** Drag and drop a `.pdf`, `.json`, or an entire folder directly into the web app. Powered by `pdfjs-dist` with a bundled Web Worker.
- **Python CLI Parser:** Batch-convert exam PDFs into validated JSON schemas (`PyMuPDF` + `Pydantic v2`) and automatically extract embedded images for visual questions.
- **Full Question Type Support:**
  - **Single & Multiple Choice:** Automatic detection of single-answer and multi-answer (`Answer: AD`) questions.
  - **Hotspot & Visual Drag-and-Drop:** Preserves visual questions alongside their embedded diagrams and official explanations with self-assessment controls.
  - **Textual Ordering & Matching:** The Python CLI converts clearly numbered steps and complete `Box N` mappings into accessible, interactive questions; ambiguous questions remain visual.
- **Two Study Modes:**
  - **Practice Mode:** Instant feedback after every answer with detailed explanations.
  - **Exam Simulation Mode:** Configurable countdown timer, free navigation grid, question flagging, and scaled scoring (0–1000 scale, 700 passing threshold).
- **Daily Progressive Study:** Build 10/20/30/60-question batches from unseen questions or a review of failed and flagged items; mastered questions leave the pending queue.
- **Resumable Sessions:** Per-exam progress and in-flight answers persist in `localStorage`; the last imported exam is cached in IndexedDB so you can continue after reopening the app.
- **On-demand EN→ES Translation:** Translate question text in the browser when needed, while keeping the original exam and answer IDs unchanged.
- **Local Phone Handoff:** Generate a QR link containing a compressed copy of the active session and its progress. Nothing is uploaded; the receiving device must have the same exam imported.

## Import schema

Exported JSON includes `schemaVersion: 1` at the exam root. JSON without this field remains accepted as
the legacy format and is normalized to version 1. A newer or unsupported version is rejected instead of
being interpreted by an incompatible parser.

## Rights and responsible use

The application processes files locally, but it does not grant rights to copy or redistribute exam content.
Only import PDFs or JSON files that you own or are authorized to use, and do not publish question sets,
explanations, images or extracted assets unless their license permits it. The repository does not include
a bundled exam PDF or dumped PassLeader exam data.

---

## Project Structure

```text
pdf2quiz/
├── parser/                  # Python CLI parser & Pydantic schemas
│   ├── models.py            # Exam, Question, and Option data contracts
│   ├── parse.py             # PyMuPDF text/image extraction & state machine
│   └── requirements.txt
└── frontend/                # React 19 + TypeScript + Vite + Tailwind CSS v4
    ├── public/              # Optional preloaded exam.json & extracted assets
    └── src/
        ├── domain/          # Pure TypeScript models & runtime validators
        ├── services/        # Client-side PDF.js parser, JSON loader & storage
        ├── hooks/           # Stateful exam loader & quiz session hooks
        └── components/      # Clean dark-mode UI components
```

---

## Quick Start

### Option A: Web App Only (Drag & Drop PDFs in Browser)

Requires **Node.js 20.19+**.

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` and drop your exam `.pdf` (or a folder containing PDFs/JSONs) onto the welcome screen. You can also export the parsed result as a reusable `.json` file directly from the UI.

### Option B: Pre-parse with the Python CLI

Requires **Python 3.11+**.

```bash
cd parser
python -m venv .venv

# Windows
.venv\Scripts\activate
# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
cd ..

python parser/parse.py your-exam.pdf -o frontend/public/exam.json
```

The generated JSON can be loaded later from the browser's file picker. Generated exam data is ignored by Git.

---

## JSON Schema Contract

Both the Python CLI and the browser parser produce the exact same validated JSON structure:

```json
{
  "title": "Gh 300",
  "source_file": "examen-propio.pdf",
  "total_questions": 188,
  "questions": [
    {
      "id": 1,
      "number": "1",
      "type": "multiple",
      "prompt": "What method can a developer use to generate sample data with GitHub Copilot? (Choose two.)",
      "options": [
        { "id": "A", "text": "Utilizing GitHub Copilot's ability to create fictitious information..." },
        { "id": "B", "text": "Leveraging GitHub Copilot's ability to independently initiate..." }
      ],
      "correct_answers": ["A", "D"],
      "explanation": "GitHub Copilot can generate sample data by...",
      "images": []
    }
  ]
}
```

Visual questions use `type: "hotspot"` or `type: "drag-drop"`, empty `options` and `correct_answers`, a non-empty `explanation`, and optional `images`. The Python CLI may add `interaction` to a `drag-drop` question when it can verify a text structure:

```json
{
  "kind": "order",
  "items": [
    { "id": "item-1", "text": "Run the CLI" },
    { "id": "item-2", "text": "Confirm folder trust" }
  ],
  "targets": [
    { "id": "position-1", "label": "1" },
    { "id": "position-2", "label": "2" }
  ],
  "correct_placements": {
    "position-1": "item-1",
    "position-2": "item-2"
  }
}
```

Use `kind: "order"` for sequences and `kind: "match"` for matching requirements to items. For `order`, every item must appear exactly once; `match` may reuse an item. The CLI and browser parser recognize sequential `Step N:` lines in an ordering explanation and complete `Box N:` answers aligned with requirement bullets for matching. They do not infer missing answers, run OCR, or use an AI model; unsupported or incomplete questions remain visual and produce a warning. When text interaction is available, the diagram is hidden so the question is answered by placing text items. The CLI writes embedded images to `frontend/public/exam-assets/` and stores relative-to-public references such as `/exam-assets/q152_1.png`; the browser parser renders cropped page regions as in-memory WebP data URLs for questions that remain visual.

---

## Running Tests & Production Build

```bash
cd frontend
npm test          # Run Vitest unit tests
npm run build     # Build static bundle for self-hosting or GitHub Pages
```

## GitHub Pages

Pushes to `master` trigger the workflow in `.github/workflows/deploy.yml`; it can also be started manually from the Actions tab. On first setup, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**. The site is then available at `https://aespartal.github.io/pdf2quiz/`.

The Pages artifact excludes `exam.json`, `exam-assets/`, and PDF files. Users import their own study files in the browser; those files are not uploaded to the site.

### Local session QR

The QR contains the compressed active session and progress in the URL fragment, so it is not sent to the web server. The receiving device must open the same app and import the same exam. The QR can be reused and does not synchronize later progress; confirm the transfer in the original tab to pause its local session.

### On-demand English-to-Spanish translation

In the quiz, choose **Translate to Spanish** on a question to translate its prompt, choices and explanation in the browser using Transformers.js and the `Xenova/opus-mt-en-es` model. The original exam remains unchanged and is available at any time. Translations are cached in IndexedDB by exam/question and model version. The model files are downloaded from Hugging Face on first use; exam text is not sent to a translation server. Text embedded in question images is not translated.

The question card also has separate copy buttons for the current prompt/options and, once revealed, the correct answer/explanation. Paste either into another translation tool as needed.

With the parser virtual environment active, run its contract tests from the repository root:

```bash
python -m unittest discover -s parser -p "test_parse.py"
```

---

## Disclaimer

This tool is intended strictly for personal study and self-assessment using legitimately obtained study materials. Do not commit copyrighted exam dumps or proprietary PDFs to public repositories.

## License

MIT License

See the [LICENSE](LICENSE) file for details.