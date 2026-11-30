import argparse
import re
import sys
from pathlib import Path
from typing import Literal

sys.path.insert(0, str(Path(__file__).resolve().parent))

import pymupdf
from pydantic import ValidationError
from models import (
    DragDropInteraction,
    Exam,
    InteractionItem,
    InteractionTarget,
    Option,
    Question,
)


# Limpieza de cabeceras y pies de página repetitivos (PassLeader, paginación, URLs)
NOISE_LINE_RE = re.compile(
    r"^\s*(?:"
    r"Page\s+\d+(?:\s+of\s+\d+)?|"
    r"-?\s*\d+\s*-?|"
    r"(?:PL\s*)?Pass\s*Leader.*|"
    r"Leader\s+of\s+IT\s+Certifications.*|"
    r"https?://\S+"
    r")\s*$",
    re.IGNORECASE,
)

# Patrones habituales en exports de VCE / PassLeader
QUESTION_SPLIT_RE = re.compile(
    r"(?:^|\n)(?:QUESTION|Question|PREGUNTA|Pregunta)\s*(?:NO\.?|#)?\s*(\d+)\b[:.\-]?\s*",
    re.MULTILINE,
)

OPTION_LINE_RE = re.compile(r"^([A-H])[.)]\s+(.*)")
ANSWER_LINE_RE = re.compile(
    r"^(?:Correct\s+Answer|Answer|Respuesta(?:\s+correcta)?)\s*:\s*([A-H](?:[\s,]*[A-H])*)?\s*$",
    re.IGNORECASE,
)
ANSWER_LABEL_RE = re.compile(
    r"^(?:Correct\s+Answer|Answer|Respuesta(?:\s+correcta)?)\s*:",
    re.IGNORECASE,
)
EXPLANATION_LINE_RE = re.compile(
    r"^(?:Explanation|Explicaci[oó]n|Reference|Referencia)\s*:\s*(.*)",
    re.IGNORECASE,
)
VISUAL_TYPE_LINE_RE = re.compile(
    r"^(Hotspot\s+Question|Drag\s*(?:and|&)\s*Drop\s+Question)$",
    re.IGNORECASE,
)
ANSWER_AREA_LINE_RE = re.compile(r"^Answer\s+Area\s*:?\s*$", re.IGNORECASE)
QUESTION_HEADER_LINE_RE = re.compile(
    r"^(?:QUESTION|PREGUNTA)\s*(?:NO\.?|#)?\s*(\d+)\b",
    re.IGNORECASE,
)
ORDERED_STEP_LINE_RE = re.compile(r"^Step\s+(\d+)\s*:\s*(.+?)\s*$", re.IGNORECASE)
MATCH_BOX_LINE_RE = re.compile(r"^Box\s+(\d+)\s*:\s*(.+?)\s*$", re.IGNORECASE)
PROMPT_TARGET_LINE_RE = re.compile(r"^[-•]\s+(.+?)\s*$")


def extract_drag_drop_interaction(
    prompt_lines: list[str],
    explanation_lines: list[str],
) -> DragDropInteraction | None:
    prompt = "\n".join(prompt_lines)
    steps = [
        (int(match.group(1)), match.group(2).strip())
        for line in explanation_lines
        if (match := ORDERED_STEP_LINE_RE.fullmatch(line))
    ]
    if re.search(r"\b(?:in sequence|correct order|arrange .*order)\b", prompt, re.IGNORECASE):
        if len(steps) >= 2 and [number for number, _ in steps] == list(range(1, len(steps) + 1)):
            items = [
                InteractionItem(id=f"item-{number}", text=text)
                for number, text in steps
            ]
            targets = [
                InteractionTarget(id=f"position-{number}", label=str(number))
                for number, _ in steps
            ]
            return DragDropInteraction(
                kind="order",
                items=items,
                targets=targets,
                correct_placements={
                    f"position-{number}": f"item-{number}"
                    for number, _ in steps
                },
            )

    target_labels = [
        match.group(1).strip()
        for line in prompt_lines
        if (match := PROMPT_TARGET_LINE_RE.fullmatch(line))
    ]
    boxes = [
        (int(match.group(1)), match.group(2).strip())
        for line in explanation_lines
        if (match := MATCH_BOX_LINE_RE.fullmatch(line))
    ]
    if (
        re.search(r"\bfor each requirement\b", prompt, re.IGNORECASE)
        and len(target_labels) >= 2
        and len(boxes) == len(target_labels)
        and [number for number, _ in boxes] == list(range(1, len(boxes) + 1))
    ):
        items = [
            InteractionItem(id=f"item-{number}", text=text)
            for number, text in boxes
        ]
        targets = [
            InteractionTarget(id=f"target-{index}", label=label)
            for index, label in enumerate(target_labels, start=1)
        ]
        return DragDropInteraction(
            kind="match",
            items=items,
            targets=targets,
            correct_placements={
                f"target-{index}": f"item-{number}"
                for index, (number, _) in enumerate(boxes, start=1)
            },
        )
    return None


def extract_full_text(pdf_path: Path) -> str:
    doc = pymupdf.open(pdf_path)
    pages_text: list[str] = []
    for page in doc:
        text = page.get_text("text")
        cleaned_lines = [
            line for line in text.splitlines() if not NOISE_LINE_RE.match(line)
        ]
        pages_text.append("\n".join(cleaned_lines))
    return "\n".join(pages_text)


def parse_question_block(index: int, q_number: str, block: str) -> Question | None:
    lines = [line.strip() for line in block.strip().splitlines() if line.strip()]
    if not lines:
        return None

    question_type: Literal["single", "multiple", "hotspot", "drag-drop"] = "single"
    for line in lines:
        visual_match = VISUAL_TYPE_LINE_RE.fullmatch(line)
        if visual_match:
            question_type = (
                "hotspot" if visual_match.group(1).lower().startswith("hotspot") else "drag-drop"
            )
            break

    prompt_lines: list[str] = []
    options: list[Option] = []
    correct_answers: list[str] = []
    explanation_lines: list[str] = []
    state: str = "prompt"  # prompt | options | visual-area | explanation

    for line in lines:
        ans_match = ANSWER_LINE_RE.match(line)
        if ans_match:
            raw_ans = (ans_match.group(1) or "").upper()
            correct_answers = re.findall(r"[A-H]", raw_ans)
            state = "explanation"
            continue

        if question_type in ("hotspot", "drag-drop") and ANSWER_LABEL_RE.match(line):
            state = "explanation"
            continue

        exp_match = EXPLANATION_LINE_RE.match(line)
        if exp_match:
            state = "explanation"
            rest = exp_match.group(1).strip()
            if rest:
                explanation_lines.append(rest)
            continue

        if question_type in ("hotspot", "drag-drop") and ANSWER_AREA_LINE_RE.match(line):
            state = "visual-area"
            continue

        if VISUAL_TYPE_LINE_RE.fullmatch(line):
            continue

        opt_match = OPTION_LINE_RE.match(line)
        if opt_match and state in ("prompt", "options"):
            state = "options"
            options.append(
                Option(id=opt_match.group(1).upper(), text=opt_match.group(2).strip())
            )
            continue

        if state == "visual-area":
            continue

        if state == "prompt":
            prompt_lines.append(line)
        elif state == "options" and options:
            options[-1].text += f" {line}"
        elif state == "explanation":
            explanation_lines.append(line)

    if not prompt_lines:
        return None

    interaction = None
    if question_type == "drag-drop":
        try:
            interaction = extract_drag_drop_interaction(prompt_lines, explanation_lines)
        except ValidationError as exc:
            print(
                f"[WARN] Pregunta {q_number}: no se pudo validar la interacción textual: "
                f"{exc.errors()[0]['msg']}"
            )
        if interaction is None:
            print(
                f"[WARN] Pregunta {q_number}: estructura textual insuficiente; "
                "se conserva como pregunta visual."
            )

    try:
        return Question(
            id=index,
            number=q_number,
            type=question_type,
            prompt="\n".join(prompt_lines).strip(),
            options=options,
            correct_answers=correct_answers,
            explanation="\n".join(explanation_lines).strip() or None,
            interaction=interaction,
        )
    except ValidationError as exc:
        print(
            f"[WARN] Pregunta {q_number} descartada por validación: {exc.errors()[0]['msg']}"
        )
        return None


def _find_question_markers(doc: pymupdf.Document) -> list[tuple[str, int, float]]:
    markers: list[tuple[str, int, float]] = []
    for page_index, page in enumerate(doc):
        page_data = page.get_text("dict")
        for block in page_data["blocks"]:
            if block.get("type") != 0:
                continue
            for line in block.get("lines", []):
                text = "".join(span["text"] for span in line["spans"]).strip()
                match = QUESTION_HEADER_LINE_RE.match(text)
                if match:
                    markers.append((match.group(1), page_index, line["bbox"][1]))
    markers.sort(key=lambda marker: (marker[1], marker[2]))
    return markers


def _extract_image_bytes(doc: pymupdf.Document, xref: int) -> tuple[str, bytes]:
    extracted = doc.extract_image(xref)
    extension = extracted["ext"].lower()
    if extension in {"png", "jpg", "jpeg", "webp"}:
        return extension, extracted["image"]

    pixmap = pymupdf.Pixmap(doc, xref)
    if pixmap.n > 4:
        pixmap = pymupdf.Pixmap(pymupdf.csRGB, pixmap)
    return "png", pixmap.tobytes("png")


def attach_question_images(
    pdf_path: Path,
    questions: list[Question],
    asset_directory: Path,
) -> None:
    visual_questions = {
        question.number: question
        for question in questions
        if question.type in ("hotspot", "drag-drop")
    }
    if not visual_questions:
        return

    doc = pymupdf.open(pdf_path)
    markers = _find_question_markers(doc)
    if not markers:
        doc.close()
        return

    asset_directory.mkdir(parents=True, exist_ok=True)
    for marker_index, (number, start_page, start_y) in enumerate(markers):
        question = visual_questions.get(number)
        if question is None:
            continue

        next_marker = markers[marker_index + 1] if marker_index + 1 < len(markers) else None
        images: list[str] = []
        seen_placements: set[tuple[int, int, int, int, int]] = set()

        last_page = next_marker[1] if next_marker else len(doc) - 1
        for page_index in range(start_page, last_page + 1):
            page = doc[page_index]
            region_top = start_y if page_index == start_page else 0
            region_bottom = (
                next_marker[2]
                if next_marker and page_index == next_marker[1]
                else page.rect.height
            )

            for image_info in page.get_images(full=True):
                xref = image_info[0]
                for rect in page.get_image_rects(xref):
                    center_y = (rect.y0 + rect.y1) / 2
                    if not region_top <= center_y < region_bottom:
                        continue
                    if rect.width < 40 or rect.height < 30:
                        continue

                    placement = (
                        page_index,
                        xref,
                        round(rect.x0),
                        round(rect.y0),
                        round(rect.y1),
                    )
                    if placement in seen_placements:
                        continue
                    seen_placements.add(placement)

                    extension, image_bytes = _extract_image_bytes(doc, xref)
                    filename = f"q{number}_{len(images) + 1}.{extension}"
                    (asset_directory / filename).write_bytes(image_bytes)
                    images.append(f"/exam-assets/{filename}")

        question.images = images

    doc.close()


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Convierte un PDF de examen VCE/PassLeader a JSON."
    )
    parser.add_argument("pdf", type=Path, help="Ruta al archivo PDF de entrada")
    parser.add_argument(
        "-o",
        "--output",
        type=Path,
        default=Path("web/public/exam.json"),
        help="Ruta del archivo JSON de salida (por defecto: web/public/exam.json)",
    )
    parser.add_argument(
        "--inspect",
        action="store_true",
        help="Muestra los primeros 2500 caracteres extraídos del PDF para depurar el formato",
    )
    args = parser.parse_args()

    if not args.pdf.exists():
        raise FileNotFoundError(f"No se encuentra el archivo: {args.pdf}")

    full_text = extract_full_text(args.pdf)

    if args.inspect:
        print("--- INICIO MUESTRA DE TEXTO EXTRAÍDO ---")
        print(full_text[:2500])
        print("--- FIN MUESTRA ---")
        return

    parts = QUESTION_SPLIT_RE.split(full_text)
    questions: list[Question] = []
    skipped = 0

    for idx, i in enumerate(range(1, len(parts) - 1, 2), start=1):
        q_num = parts[i]
        q_block = parts[i + 1]
        parsed = parse_question_block(idx, q_num, q_block)
        if parsed:
            questions.append(parsed)
        else:
            skipped += 1

    exam = Exam(
        title=args.pdf.stem.replace("_", " ").replace("-", " ").title(),
        source_file=args.pdf.name,
        total_questions=len(questions),
        questions=questions,
    )

    args.output.parent.mkdir(parents=True, exist_ok=True)
    attach_question_images(args.pdf, questions, args.output.parent / "exam-assets")
    args.output.write_text(
        exam.model_dump_json(indent=2, exclude_none=True),
        encoding="utf-8",
    )

    print(f"[OK] Extraídas {len(questions)} preguntas -> {args.output}")
    print(f"[INFO] Bloques omitidos: {skipped}")


if __name__ == "__main__":
    main()