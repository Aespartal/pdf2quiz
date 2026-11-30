import unittest

from pydantic import ValidationError

from models import Question
from parse import parse_question_block


class VisualQuestionParsingTests(unittest.TestCase):
    def test_hotspot_block_without_text_options_is_preserved(self) -> None:
        question = parse_question_block(
            1,
            "152",
            """
            Hotspot Question
            Choose the suitable settings for the described task.
            Answer Area
            Visual selector values
            Answer:
            Explanation:
            The solution is determined by the selected visual settings.
            """,
        )

        self.assertIsNotNone(question)
        assert question is not None
        self.assertEqual(question.type, "hotspot")
        self.assertEqual(question.options, [])
        self.assertEqual(question.correct_answers, [])
        self.assertEqual(
            question.prompt,
            "Choose the suitable settings for the described task.",
        )
        self.assertEqual(
            question.explanation,
            "The solution is determined by the selected visual settings.",
        )

    def test_drag_and_drop_block_without_text_options_is_preserved(self) -> None:
        question = parse_question_block(
            1,
            "172",
            """
            Drag and Drop Question
            Arrange the anonymized items to satisfy the requirement.
            Answer Area:
            Visual drop targets
            Answer:
            Explanation: The required arrangement is described here.
            """,
        )

        self.assertIsNotNone(question)
        assert question is not None
        self.assertEqual(question.type, "drag-drop")
        self.assertEqual(question.options, [])
        self.assertEqual(question.correct_answers, [])
        self.assertEqual(
            question.prompt,
            "Arrange the anonymized items to satisfy the requirement.",
        )

    def test_visual_question_requires_a_non_empty_explanation(self) -> None:
        with self.assertRaises(ValidationError):
            Question(
                id=1,
                number="1",
                type="hotspot",
                prompt="Visual question",
                options=[],
                correct_answers=[],
                explanation=" ",
            )

    def test_visual_model_defaults_missing_answer_lists(self) -> None:
        question = Question(
            id=1,
            number="1",
            type="drag-drop",
            prompt="Arrange the visual items.",
            explanation="The expected arrangement is described here.",
        )

        self.assertEqual(question.options, [])
        self.assertEqual(question.correct_answers, [])
        self.assertEqual(question.images, [])

    def test_existing_option_question_contract_remains_valid(self) -> None:
        question = Question(
            id=1,
            number="1",
            prompt="Choose one.",
            options=[
                {"id": "A", "text": "First"},
                {"id": "B", "text": "Second"},
            ],
            correct_answers=["A"],
        )

        self.assertEqual(question.type, "single")
        self.assertEqual(question.images, [])


if __name__ == "__main__":
    unittest.main()
