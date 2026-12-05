"""Exécute les étapes PowerShell du workflow sur des copies temporaires, hors ligne."""

import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import textwrap
import unittest
from unittest import mock


ROOT = Path(__file__).resolve().parents[1]
CHECKER = Path("skills/skill-audit-refonte/scripts/check-skill-copy.mjs")
RELEASE_TEST = Path("tests/test-check-release.ps1")


def powershell_exe():
    """PowerShell 7 (pwsh) si présent, sinon Windows PowerShell 5.1 (powershell)."""
    return shutil.which("pwsh") or shutil.which("powershell")


class TestWorkflowGates(unittest.TestCase):
    def step(self, command):
        workflow = (ROOT / ".github/workflows/tests.yml").read_text(encoding="utf-8")
        # Le workflow utilise des blocs Actions « run: | ». Exécuter le bloc lui-même
        # permet de vérifier son code de sortie, même après un premier succès.
        blocks = re.findall(r"^        run: \|\n((?:(?:          [^\n]*)?\n)+)", workflow + "\n", re.M)
        matches = [textwrap.dedent(block) for block in blocks if command in block]
        self.assertEqual(len(matches), 1, f"Étape CI absente ou ambiguë pour {command}")
        return matches[0]

    def run_step(self, directory, body, **env):
        script = directory / "CANARY_TEST_step.ps1"
        script.write_text(body, encoding="utf-8")
        shell = powershell_exe()
        if not shell:
            self.fail("PowerShell introuvable : ni pwsh ni powershell dans le PATH")
        return subprocess.run([shell, "-NoProfile", "-File", str(script)], cwd=directory,
                              env={**os.environ, **env}, capture_output=True, timeout=60)

    def test_all_seven_skills_and_one_broken_copy(self):
        step = self.step(CHECKER.name)
        with tempfile.TemporaryDirectory(prefix="CANARY_TEST_catalog_") as tmp:
            root = Path(tmp)
            (root / CHECKER.parent).mkdir(parents=True)
            shutil.copyfile(ROOT / CHECKER, root / CHECKER)
            names = ["skill-audit-refonte", *(f"demo-{n}" for n in range(6))]
            for name in names:
                skill = root / "skills" / name
                (skill / "references").mkdir(parents=True)
                (skill / "references/processus.md").write_text("```mermaid\nflowchart LR\n```\n", encoding="utf-8")
                (skill / "SKILL.md").write_text(
                    f'---\nname: {name}\ndescription: "CANARY_TEST_description"\n---\n'
                    "[Carte](references/processus.md)\n", encoding="utf-8")
            good = self.run_step(root, step)
            self.assertEqual(good.returncode, 0, good.stderr)
            for name in names:
                self.assertIn(name.encode(), good.stdout)
            # La première copie échoue, les suivantes pourraient masquer son code de sortie.
            with (root / "skills/demo-0/SKILL.md").open("a", encoding="utf-8") as file:
                file.write("[CANARY_TEST_lien](CANARY_TEST_absent.md)\n")
            bad = self.run_step(root, step)
            self.assertNotEqual(bad.returncode, 0)
            self.assertIn(b"CANARY_TEST_absent.md", bad.stdout + bad.stderr)

    def test_release_suite_requires_scanner_and_propagates_its_result(self):
        step = self.step(RELEASE_TEST.name)
        with tempfile.TemporaryDirectory(prefix="CANARY_TEST_release_") as tmp:
            root = Path(tmp)
            (root / RELEASE_TEST.parent).mkdir()
            (root / RELEASE_TEST).write_text(
                'param([string]$Gitleaks)\n'
                'if ($Gitleaks -ne $env:GITLEAKS_PATH) { exit 3 }\n'
                'Write-Output "CANARY_TEST_suite"\nexit 17\n', encoding="utf-8")
            missing = self.run_step(root, step, GITLEAKS_PATH=str(root / "absent.exe"))
            self.assertNotEqual(missing.returncode, 0)
            self.assertIn(b"gitleaks", missing.stderr.lower())
            self.assertNotIn(b"CANARY_TEST_suite", missing.stdout)
            scanner = root / "CANARY_TEST_scanner.exe"
            scanner.touch()
            failed = self.run_step(root, step, GITLEAKS_PATH=str(scanner))
            self.assertIn(b"CANARY_TEST_suite", failed.stdout)
            self.assertEqual(failed.returncode, 17)

    def test_powershell_falls_back_to_windows_powershell(self):
        only_51 = {"powershell": "CANARY_TEST_bin/powershell.exe"}
        with mock.patch("shutil.which", side_effect=only_51.get):
            self.assertEqual(powershell_exe(), "CANARY_TEST_bin/powershell.exe")
        both = {"pwsh": "CANARY_TEST_bin/pwsh", "powershell": "CANARY_TEST_bin/powershell.exe"}
        with mock.patch("shutil.which", side_effect=both.get):
            self.assertEqual(powershell_exe(), "CANARY_TEST_bin/pwsh")

    def test_run_step_uses_the_resolved_powershell(self):
        with tempfile.TemporaryDirectory(prefix="CANARY_TEST_shell_") as tmp, \
                mock.patch(f"{__name__}.powershell_exe", return_value="CANARY_TEST_powershell"), \
                mock.patch("subprocess.run") as run:
            self.run_step(Path(tmp), "Write-Output CANARY_TEST_step")
        self.assertEqual(run.call_args.args[0][0], "CANARY_TEST_powershell")


if __name__ == "__main__":
    unittest.main()
