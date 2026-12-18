"""Vérifie les consignes du README réellement lues par l'utilisateur (hors ligne, 0 USD)."""

import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import unittest
from unittest import mock


ROOT = Path(__file__).resolve().parents[1]
README = (ROOT / "README.md").read_text(encoding="utf-8")
REPO_URL = "https://github.com/Melkyzedec/Toolbox.git"
JARGON = ("Brownfield Gate", "Mission 0", "Safety-Net", "Skill-Scanner", "Trojan Source",
          "4 étages", "3 zones", "oracles", "`R1`", "`K1b`", "`K3d`", "`K4`", "`M1`", "`F5`")


def powershell_exe():
    """PowerShell 7 (pwsh) si présent, sinon Windows PowerShell 5.1 (powershell)."""
    return shutil.which("pwsh") or shutil.which("powershell")


def section(title):
    match = re.search(rf"^#{{2,3}} {re.escape(title)}[^\n]*\n(.*?)(?=^#{{2,3}} |\Z)", README, re.M | re.S)
    return match.group(1) if match else ""


def fenced(text, lang):
    return re.findall(rf"```{lang}\n(.*?)```", text, re.S)


class TestReadme(unittest.TestCase):
    def test_project_install_for_claude_and_codex_plugin_scope(self):
        table = section("Installer une seule skill")
        self.assertRegex(table, r"\| Claude Code \| [^|]*`\.claude/skills/`")
        self.assertIn("codex plugin add", README)
        self.assertIn("dépôt personnel", README.split("## Skills disponibles")[0].lower())

    def test_kanban_first_run_from_targeted_install(self):
        command = fenced(section("Premier essai rapide"), "powershell")[0].splitlines()[0]
        import shlex
        import sys
        args = shlex.split(command)
        self.assertEqual(args[0], "python")
        with tempfile.TemporaryDirectory(prefix="CANARY_TEST_kanban_") as folder:
            dest = Path(folder, ".agents", "skills", "kanban-tasks")
            shutil.copytree(ROOT / "skills/kanban-tasks", dest)
            proc = subprocess.run([sys.executable, *args[1:]], cwd=folder, capture_output=True, timeout=30)
            self.assertEqual(proc.returncode, 0, proc.stderr)
            self.assertTrue((Path(folder) / "mon-kanban" / "KANBAN.md").is_file())

    def test_failed_clone_leaves_project_untouched(self):
        snippet = fenced(section("Installer une seule skill"), "powershell")[0]
        with tempfile.TemporaryDirectory(prefix="CANARY_TEST_clone_") as folder:
            invalid = (Path(folder) / "CANARY_TEST_absent").as_uri()
            proc = subprocess.run([powershell_exe(), "-NoProfile", "-Command", snippet.replace(REPO_URL, invalid)],
                                  cwd=folder, capture_output=True, timeout=30)
            self.assertNotEqual(proc.returncode, 0)
            self.assertFalse((Path(folder) / ".agents").exists())

    def test_licence_and_pr_sentence_near_the_top(self):
        intro = README.split("## Skills disponibles", 1)[0]
        self.assertIn("AGPL-3.0-only", intro)
        self.assertRegex(intro, r"Pull Requests externes")
        self.assertIn("CONTRIBUTING.md", intro)
        self.assertIn("AGPL-3.0-only", section("Licence / License"))

    def test_no_duplicated_zip_typo(self):
        self.assertNotRegex(README, r"\.zip`?,\s*`?\.zip")

    def test_targeted_install_comes_first_and_full_pack_is_optional(self):
        install = README.split("## Installation", 1)[1].split("\n## ", 1)[0]
        headings = re.findall(r"^### (.+)$", install, re.M)
        self.assertTrue(headings, "Aucune sous-section d'installation")
        self.assertRegex(headings[0], r"(?i)une seule skill")
        self.assertTrue(any(re.search(r"(?i)pack complet.*option", h) for h in headings), headings)

    def test_codex_install_path_is_documented(self):
        self.assertNotIn("<dossier-config-codex>", README)
        self.assertRegex(README, r"Codex[^\n]*~/\.agents/skills|~/\.agents/skills[^\n]*Codex")

    def test_prerequisites_by_use(self):
        prereq = section("Prérequis par usage")
        for needle in ("audit-contexte", "Node.js 18", "kanban-tasks", "Python 3",
                       "check-release.ps1", "Gitleaks", "PowerShell", "dot-delegation"):
            self.assertIn(needle, prereq)

    def test_skill_table_without_internal_jargon(self):
        rows = [line for line in README.splitlines() if line.startswith("| **`")]
        self.assertEqual(len(rows), 8)
        self.assertIn("`dot-delegation`", "\n".join(rows))
        for row in rows:
            for term in JARGON:
                self.assertNotIn(term, row, row[:40])

    def test_remaining_terms_are_in_the_glossary(self):
        glossary = section("Lexique")
        for term in ("DLP", "SAST", "Gitleaks", "CANARY_TEST_", "Red -> Green"):
            if term in README.replace(glossary, ""):
                self.assertIn(term, glossary, term)

    def test_repository_test_commands_match_the_workflow(self):
        workflow = (ROOT / ".github/workflows/tests.yml").read_text(encoding="utf-8")
        files = set(re.findall(r"\./(?:tests|scripts|skills)/[\w./-]+\.(?:mjs|py|ps1)", workflow))
        files.discard("./skills/github-open-source-release/scripts/check-release.ps1")
        files.discard("./skills/skill-audit-refonte/scripts/check-skill-copy.mjs")
        commands = section("Lancer les tests du dépôt")
        missing = sorted(f for f in files if f not in commands)
        self.assertEqual(missing, [])

    def run_single_skill_snippet(self, lang, shell):
        blocks = [b for b in fenced(section("Installer une seule skill"), lang) if "$skill" in b or "${skill}" in b]
        self.assertEqual(len(blocks), 1, f"Commande {lang} d'installation ciblée absente ou ambiguë")
        if not shutil.which(shell[0]) or not shutil.which("git"):
            self.skipTest(f"{Path(shell[0]).name} ou git absent : commande {lang} non exécutée")
        snippet = blocks[0].replace(REPO_URL, (ROOT).as_uri())
        snippet = re.sub(r"(\$?skill\s*=\s*)\"?audit-contexte\"?", r'\1"kanban-tasks"', snippet, count=1)
        with tempfile.TemporaryDirectory(prefix="CANARY_TEST_install_") as tmp:
            result = subprocess.run([*shell, snippet], cwd=tmp, capture_output=True, text=True, timeout=120,
                                    env={**os.environ, "GIT_TERMINAL_PROMPT": "0"})
            self.assertEqual(result.returncode, 0, result.stderr[-400:])
            installed = sorted(p.name for p in (Path(tmp) / ".agents/skills").iterdir())
            self.assertEqual(installed, ["kanban-tasks"])
            self.assertTrue((Path(tmp) / ".agents/skills/kanban-tasks/SKILL.md").is_file())

    def test_single_skill_bash_command_runs_offline(self):
        if os.name == "nt":
            self.skipTest("Commande Bash non exécutée sous Windows (bash peut désigner WSL)")
        self.run_single_skill_snippet("bash", ["bash", "-c"])

    def test_single_skill_powershell_command_runs_offline(self):
        self.run_single_skill_snippet("powershell", [powershell_exe() or "pwsh", "-NoProfile", "-Command"])

    def test_powershell_variant_falls_back_to_windows_powershell(self):
        only_51 = {"powershell": "CANARY_TEST_bin/powershell.exe"}
        with mock.patch("shutil.which", side_effect=only_51.get):
            self.assertEqual(powershell_exe(), "CANARY_TEST_bin/powershell.exe")
        with mock.patch(f"{__name__}.powershell_exe", return_value="CANARY_TEST_powershell"), \
                mock.patch.object(TestReadme, "run_single_skill_snippet") as run:
            self.test_single_skill_powershell_command_runs_offline()
        self.assertEqual(run.call_args.args[1][0], "CANARY_TEST_powershell")


if __name__ == "__main__":
    unittest.main()
