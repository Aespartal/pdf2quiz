import unittest
from contextlib import redirect_stdout
from io import StringIO

from pydantic import ValidationError

from models import DragDropInteraction, Question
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


class TextualDragDropParsingTests(unittest.TestCase):
    def test_extracts_only_explicitly_numbered_steps(self) -> None:
        question = parse_question_block(
            1,
            "153",
            """
            Drag and Drop Question
            Which actions should you perform in sequence?
            Answer:
            Explanation:
            Step 1: Run the CLI
            Starts the interactive session.
            Step 2: Confirm folder trust
            Allows project files to be used.
            Step 3: Sign in
            Completes authentication.
            """,
        )

        self.assertIsNotNone(question)
        assert question is not None
        self.assertIsNotNone(question.interaction)
        assert question.interaction is not None
        self.assertEqual(question.interaction.kind, "order")
        self.assertEqual(
            [item.text for item in question.interaction.items],
            ["Run the CLI", "Confirm folder trust", "Sign in"],
        )
        self.assertEqual(
            question.interaction.correct_placements,
            {
                "position-1": "item-1",
                "position-2": "item-2",
                "position-3": "item-3",
            },
        )

    def test_matches_box_answers_to_each_requirement(self) -> None:
        question = parse_question_block(
            1,
            "156",
            """
            Drag and Drop Question
            Which command should you run for each requirement?
            - Lists previous sessions
            - Resumes the latest session
            Answer:
            Explanation:
            Box 1: copilot --resume
            Lists recent interactive sessions.
            Box 2: copilot --continue
            Resumes the most recent session.
            """,
        )

        self.assertIsNotNone(question)
        assert question is not None
        self.assertIsNotNone(question.interaction)
        assert question.interaction is not None
        self.assertEqual(question.interaction.kind, "match")
        self.assertEqual(
            question.interaction.correct_placements,
            {"target-1": "item-1", "target-2": "item-2"},
        )
        self.assertEqual(
            [target.label for target in question.interaction.targets],
            ["Lists previous sessions", "Resumes the latest session"],
        )

    def test_keeps_visual_question_when_box_answers_are_incomplete(self) -> None:
        output = StringIO()
        with redirect_stdout(output):
            question = parse_question_block(
                1,
                "172",
                """
                Drag and Drop Question
                What should you configure for each requirement?
                - Exclude a folder
                - Disable indexing
                - Enable assistance
                Answer:
                Explanation:
                Box 1: Content Exclusion
                Box 2: Disable indexing
                """,
            )

        self.assertIsNotNone(question)
        assert question is not None
        self.assertEqual(question.type, "drag-drop")
        self.assertIsNone(question.interaction)
        self.assertIn("estructura textual insuficiente", output.getvalue())

    def test_rejects_ordering_solution_with_missing_step_numbers(self) -> None:
        output = StringIO()
        with redirect_stdout(output):
            question = parse_question_block(
                1,
                "1",
                """
                Drag and Drop Question
                Arrange the actions in the correct order.
                Answer:
                Explanation:
                Step 1: First action
                Step 3: Last action
                """,
            )

        self.assertIsNotNone(question)
        assert question is not None
        self.assertIsNone(question.interaction)


class DragDropInteractionValidationTests(unittest.TestCase):
    def test_rejects_incomplete_and_duplicate_order_placements(self) -> None:
        with self.assertRaises(ValidationError):
            DragDropInteraction(
                kind="order",
                items=[
                    {"id": "a", "text": "First"},
                    {"id": "b", "text": "Second"},
                ],
                targets=[
                    {"id": "one", "label": "1"},
                    {"id": "two", "label": "2"},
                ],
                correct_placements={"one": "a", "two": "a"},
            )

    def test_match_can_reuse_an_item_for_multiple_targets(self) -> None:
        interaction = DragDropInteraction(
            kind="match",
            items=[
                {"id": "a", "text": "Shared command"},
                {"id": "b", "text": "Other command"},
            ],
            targets=[
                {"id": "one", "label": "First requirement"},
                {"id": "two", "label": "Second requirement"},
            ],
            correct_placements={"one": "a", "two": "a"},
        )

        self.assertEqual(len(interaction.correct_placements), 2)


if __name__ == "__main__":
    unittest.main()
