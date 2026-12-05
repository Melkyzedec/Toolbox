"""Cohérence de mon-standard-skill avec le catalogue et les faits vérifiés (hors ligne, 0 USD)."""

from pathlib import Path
import re
import unittest


ROOT = Path(__file__).resolve().parents[1]
SKILL_DIR = ROOT / "skills" / "mon-standard-skill"
SKILL = (SKILL_DIR / "SKILL.md").read_text(encoding="utf-8")
ANNEXES = {p.name: p.read_text(encoding="utf-8") for p in (SKILL_DIR / "references").glob("*.md")}
ALL = "\n".join([SKILL, *ANNEXES.values()])
FRONTMATTER = SKILL.split("---", 2)[1]


class TestMonStandardSkill(unittest.TestCase):
    def test_readme_rule_matches_the_catalog(self):
        readmes = sorted(p.parent.name for p in (ROOT / "skills").glob("*/README.md"))
        if not readmes:
            self.skipTest("Aucun README.md de skill dans le catalogue")
        for text in (SKILL, ANNEXES["conception-securite-dlp.md"]):
            self.assertRegex(text, r"README\.md[^\n]*outil autonome",
                             f"La règle anti-README contredit {readmes} sans exception documentée")

    def test_codex_global_folder_is_the_verified_one(self):
        dist = ANNEXES["distribution-validation.md"]
        self.assertRegex(dist, r"Codex[^\n]*~/\.agents/skills/<nom>/")
        self.assertNotRegex(ALL, r"dossier global Codex \(`skills/<nom>/`")
        self.assertIn(".agents/skills/<nom>/", ANNEXES["processus.md"])

    def test_no_proven_refactoring_vocabulary(self):
        self.assertNotRegex(ALL, r"(?i)refonte\s+prouv[ée]e")

    def test_optional_standard_without_automatic_application(self):
        self.assertRegex(FRONTMATTER, r"(?i)standard personnel optionnel")
        self.assertNotRegex(ALL, r"(?i)applique-le automatiquement")

    def test_personal_sync_is_isolated_in_an_optional_profile(self):
        dist = ANNEXES["distribution-validation.md"]
        profile = re.search(r"^## [^\n]*Profil Max \(optionnel\)[^\n]*\n(.*?)(?=^## |\Z)", dist, re.M | re.S)
        self.assertIsNotNone(profile, "Section « Profil Max (optionnel) » absente")
        body = profile.group(1)
        for personal in ("3 zones", "%USERPROFILE%", "TASKS.md", "Squash"):
            self.assertIn(personal, body, personal)
            self.assertNotIn(personal, dist.replace(profile.group(0), ""), personal)


if __name__ == "__main__":
    unittest.main()
