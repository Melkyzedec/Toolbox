"""Deterministic fuzz checks for package-skills parsing and path filters."""

from __future__ import annotations

import importlib.util
import random
import sys
import unittest
from pathlib import Path

try:
    from hypothesis import given, settings, strategies as st

    HAS_HYPOTHESIS = True
except ImportError:
    HAS_HYPOTHESIS = False


SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "package-skills.py"
SPEC = importlib.util.spec_from_file_location("package_skills_fuzz_target", SCRIPT)
if SPEC is None or SPEC.loader is None:
    raise RuntimeError("Impossible de charger scripts/package-skills.py")
PACKAGE_SKILLS = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = PACKAGE_SKILLS
SPEC.loader.exec_module(PACKAGE_SKILLS)


class FuzzPackageSkillsTests(unittest.TestCase):
    def test_hostile_frontmatter_never_raises(self) -> None:
        randomizer = random.Random(20261129)  # noqa: S311
        fragments = [
            "---", "name: CANARY_TEST", "description: 'asymétrique", 'title: "CANARY_TEST',
            "name: duplicate", "emoji: 😀", "nul:\x00value", "clé: valeur", "---\r\n",
            "very_long: " + "x" * 4096, "  continuation text", "no closing delimiter",
        ]
        for _ in range(300):
            body = "\n".join(randomizer.choices(fragments, k=randomizer.randrange(1, 9)))
            text = randomizer.choice(["", "\ufeff", "---\n"]) + body
            if randomizer.random() < 0.5:
                text = text.replace("\n", "\r\n")
            result = PACKAGE_SKILLS.parse_frontmatter(text)
            self.assertTrue(result is None or isinstance(result, dict))
            if isinstance(result, dict):
                self.assertTrue(all(isinstance(key, str) and isinstance(value, str) for key, value in result.items()))

    def test_hostile_relative_paths_return_booleans(self) -> None:
        randomizer = random.Random(20261129)  # noqa: S311
        secret_suffix = "".join((".", "env"))
        segments = [
            "..", "__pycache__", ".git", secret_suffix, secret_suffix + ".local", "foo." + "pem", "bar." + "key",
            "pii-vault." + "sqlite", "CANARY_TEST", "Été", "with spaces", "SecretS." + "KEY", "folder",
        ]
        for _ in range(250):
            path = Path(*randomizer.choices(segments, k=randomizer.randrange(1, 7)))
            self.assertIs(type(PACKAGE_SKILLS.is_excluded(path)), bool)
            self.assertIs(type(PACKAGE_SKILLS.is_private(path)), bool)
        for path in (secret_suffix, secret_suffix + ".local", "foo." + "pem", "bar." + "key", "pii-vault." + "sqlite"):
            with self.subTest(path=path):
                self.assertTrue(PACKAGE_SKILLS.is_private(Path(path)))


if HAS_HYPOTHESIS:
    class HypothesisPackageSkillsTests(unittest.TestCase):
        @settings(max_examples=120, deadline=None, derandomize=True)
        @given(st.text())
        def test_unicode_text_frontmatter_and_unquote(self, value: str) -> None:
            parsed = PACKAGE_SKILLS.parse_frontmatter(value)
            self.assertTrue(parsed is None or isinstance(parsed, dict))
            self.assertIsInstance(PACKAGE_SKILLS._unquote(value), str)
