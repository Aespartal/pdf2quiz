from typing import Literal
from pydantic import BaseModel, Field, model_validator


class Option(BaseModel):
    id: str = Field(..., description="Identificador de opción: A, B, C, D, E...")
    text: str = Field(..., min_length=1)


class Question(BaseModel):
    id: int
    number: str
    type: Literal["single", "multiple", "hotspot", "drag-drop"] = "single"
    prompt: str = Field(..., min_length=1)
    options: list[Option] = Field(default_factory=list)
    correct_answers: list[str] = Field(default_factory=list)
    explanation: str | None = None
    images: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_answers_exist(self) -> "Question":
        if self.type in ("hotspot", "drag-drop"):
            if not self.prompt.strip():
                raise ValueError(f"Pregunta {self.number} necesita un enunciado.")
            if not self.explanation or not self.explanation.strip():
                raise ValueError(
                    f"Pregunta visual {self.number} necesita una explicación no vacía."
                )
            return self

        if len(self.options) < 2:
            raise ValueError(
                f"Pregunta {self.number} necesita al menos dos opciones."
            )
        if not self.correct_answers:
            raise ValueError(
                f"Pregunta {self.number} necesita al menos una respuesta correcta."
            )

        valid_ids = {opt.id for opt in self.options}
        for ans in self.correct_answers:
            if ans not in valid_ids:
                raise ValueError(
                    f"Respuesta '{ans}' en pregunta {self.number} no coincide con opciones {valid_ids}"
                )
        if len(self.correct_answers) > 1:
            self.type = "multiple"
        return self


class Exam(BaseModel):
    title: str
    source_file: str
    total_questions: int
    questions: list[Question]