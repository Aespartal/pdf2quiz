from typing import Literal
from pydantic import BaseModel, Field, field_validator, model_validator


class Option(BaseModel):
    id: str = Field(..., description="Identificador de opción: A, B, C, D, E...")
    text: str = Field(..., min_length=1)


class InteractionItem(BaseModel):
    id: str = Field(..., min_length=1)
    text: str = Field(..., min_length=1)

    @field_validator("id", "text")
    @classmethod
    def reject_blank_values(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("El identificador y el texto no pueden estar vacíos.")
        return value


class InteractionTarget(BaseModel):
    id: str = Field(..., min_length=1)
    label: str = Field(..., min_length=1)

    @field_validator("id", "label")
    @classmethod
    def reject_blank_values(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("El identificador y la etiqueta no pueden estar vacíos.")
        return value


class DragDropInteraction(BaseModel):
    kind: Literal["order", "match"]
    items: list[InteractionItem] = Field(..., min_length=2)
    targets: list[InteractionTarget] = Field(..., min_length=2)
    correct_placements: dict[str, str]

    @model_validator(mode="after")
    def validate_placements(self) -> "DragDropInteraction":
        item_ids = [item.id for item in self.items]
        target_ids = [target.id for target in self.targets]
        if len(set(item_ids)) != len(item_ids):
            raise ValueError("Los identificadores de elementos deben ser únicos.")
        if len(set(target_ids)) != len(target_ids):
            raise ValueError("Los identificadores de destinos deben ser únicos.")
        if set(self.correct_placements) != set(target_ids):
            raise ValueError("Cada destino debe tener exactamente una colocación correcta.")
        if any(item_id not in set(item_ids) for item_id in self.correct_placements.values()):
            raise ValueError("Una colocación correcta referencia un elemento inexistente.")
        if self.kind == "order" and (
            len(item_ids) != len(target_ids)
            or set(self.correct_placements.values()) != set(item_ids)
        ):
            raise ValueError("Una secuencia debe usar cada elemento exactamente una vez.")
        return self


class Question(BaseModel):
    id: int
    number: str
    type: Literal["single", "multiple", "hotspot", "drag-drop"] = "single"
    prompt: str = Field(..., min_length=1)
    options: list[Option] = Field(default_factory=list)
    correct_answers: list[str] = Field(default_factory=list)
    explanation: str | None = None
    images: list[str] = Field(default_factory=list)
    interaction: DragDropInteraction | None = None

    @model_validator(mode="after")
    def validate_answers_exist(self) -> "Question":
        if self.interaction is not None and self.type != "drag-drop":
            raise ValueError("La interacción solo se admite en preguntas drag-drop.")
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