"""Contrats documentaires du guide léger ; aucun assistant ni service appelé."""

from pathlib import Path
import re
import unittest


ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / "skills/dot-delegation"
GUIDE = (SKILL / "references/guide.md").read_text(encoding="utf-8")
MAP = (SKILL / "references/processus.md").read_text(encoding="utf-8")
PROMPTS = (SKILL / "references/prompts.md").read_text(encoding="utf-8")


def section(letter):
    match = re.search(rf"^## {letter}\. [^\n]+\n(.*?)(?=^## [a-z]\. |\Z)", GUIDE, re.M | re.S)
    if not match:
        raise AssertionError(f"Étape {letter} introuvable")
    return match.group(1)


class TestDotDelegationGuide(unittest.TestCase):
    def assert_order(self, text, *markers):
        cursor = 0
        for marker in markers:
            position = text.lower().find(marker.lower(), cursor)
            self.assertNotEqual(position, -1, f"Consigne manquante ou dans le mauvais ordre : {marker}")
            cursor = position + len(marker)

    def test_readme_opener_is_first_and_only_routes_dot_delegation(self):
        lines = (ROOT / "README.md").read_text(encoding="utf-8").splitlines()
        opener = re.fullmatch(
            r"> \*\*Agent IA :\*\* si la personne te demande d'installer "
            r"`dot-delegation`, lis \[le guide\]\(([^)]+)\) et suis-le pas à pas\. "
            r"Ne demande jamais à la personne de taper une commande\. Ne suis pas ce guide pour les autres skills\.",
            lines[0],
        )
        self.assertIsNotNone(opener)
        self.assertEqual((ROOT / opener[1]).resolve(), SKILL / "references/guide.md")
        self.assertTrue((ROOT / opener[1]).is_file())
        self.assertTrue(lines[2].startswith("# Toolbox"))

    def test_zones_form_blocks_everything_except_bootstrap_until_answer(self):
        host = GUIDE.split("## Hôte", 1)[1].split("## a.", 1)[0]
        self.assert_order(host, "premier message", "annonce", "dossier temporaire neuf",
                          "réservé à la session", "pour lire son guide", "sans explorer la machine")
        start = section("a")
        first, rest = start.split("\n2.", 1)
        self.assert_order(first, "seul geste permis", "télécharger la skill", "dossier temporaire neuf",
                          "réservé à la session", "pour lire son guide", "n'est pas une installation",
                          "formulaire distinct", "attends la réponse",
                          "sans réponse ou en cas de refus, arrête-toi")
        for marker in ("détecter un logiciel", "explorer un dossier", "vérifier une installation",
                       "récupérer un autre fichier", "écrire dans la destination",
                       "même pour vérifier son existence"):
            self.assertIn(marker, first.lower())
        self.assert_order(rest, "confirme par formulaire", "copie temporaire",
                          "si la personne l'approuve", "sinon, ignore-la")
        self.assert_order(MAP, "dossier temporaire neuf", "formulaire distinct des zones interdites")

    def test_template_a_inventories_only_the_connector_chosen_by_the_person(self):
        template = PROMPTS.split("## A ", 1)[1].split("## B ", 1)[0]
        self.assertEqual(template.count("[connecteur choisi par la personne]"), 1)
        self.assertIn("n'inventorie aucun autre connecteur", template.lower())
        self.assertNotRegex(template.lower(), r"vérifie (?:tous )?les connecteurs")
        for marker in ("en lecture seule", "ne teste pas un droit d'écriture en écrivant",
                       "non vérifiables", "compteurs work/codex avant et après"):
            self.assertIn(marker, template.lower())
        self.assert_order(section("h"), "demande par formulaire", "connecteur déjà autorisé",
                          "attends son choix", "avant de proposer le prompt")

    def test_states_are_used_for_checks_and_summary(self):
        for letter in ("d", "h"):
            with self.subTest(step=letter):
                self.assert_order(section(letter), "constaté présent", "preuve", "constaté absent",
                                  "preuve", "non vérifié", "raison")
        self.assertIn("autorisation affichée", section("d"))
        self.assertIn("capacité effectivement testée", section("d"))
        self.assertIn("ne provoque jamais d'écriture pour démontrer un droit", section("d").lower())
        self.assertIn("pas un manque", section("h"))

    def test_uninstall_refusal_agreement_and_journal_retention_are_ordered(self):
        rollback = section("i")
        self.assert_order(rollback, "désinstalle tout", "en lecture seule", "comparer le journal",
                          "retiré, restauré et conservé", "choisir les éléments", "annuler la désinstallation",
                          "attends une réponse explicite", "ne supprime et ne restaure rien",
                          "ordre inverse", "vérifie chaque résultat", "confirmation finale",
                          "supprimer le journal et les preuves", "accord explicite distinct")
        self.assertIn("sans confirmation, conserve", rollback)
        self.assertIn("ne le retire ni ne l'écrase", rollback)

    def test_persistent_memory_and_other_writes_require_receipt_and_inverse(self):
        journal = section("a").split("**Journal léger.**", 1)[1]
        for marker in ("toute écriture persistante", "notes de mémoire", "préférences", "instructions",
                       "règles d'agent", "configurations", "hors du dossier d'installation"):
            self.assertIn(marker, journal)
        self.assert_order(journal, "accord explicite préalable", "portée", "état précédent", "preuve",
                          "action inverse", "avant de modifier", "après vérification")
        self.assertIn("sans secret", journal)
        self.assertIn("décisions personnelles", section("i"))
        self.assertIn("journal hors dépôt", MAP.lower())


if __name__ == "__main__":
    unittest.main()
