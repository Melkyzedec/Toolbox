import assert from "node:assert/strict";
import test from "node:test";
import { parseToml } from "../skills/audit-contexte/scripts/toml-lite.mjs";

test("TOML valide : tables imbriquées, commentaires, valeurs et tableaux de tables", () => {
  const parsed = parseToml([
    '\uFEFF[plugins."CANARY_TEST.a"]',
    'enabled = true # CANARY_TEST_commentaire',
    'params = { disabled = false, names = ["CANARY_TEST_#valeur", "CANARY_TEST_deux"] }',
    '[[hooks.Start]]', 'name = "CANARY_TEST_premier"',
    '[[hooks.Start]]', "name = 'CANARY_TEST_second'",
  ].join("\r\n"));
  const plugin = parsed.plugins["CANARY_TEST.a"];
  assert.equal(plugin.enabled, true);
  assert.equal(plugin.params.disabled, false);
  assert.deepEqual(plugin.params.names, ["CANARY_TEST_#valeur", "CANARY_TEST_deux"]);
  assert.deepEqual(parsed.hooks.Start.map(h => h.name), ["CANARY_TEST_premier", "CANARY_TEST_second"]);
  assert.equal(Object.getPrototypeOf(parsed.plugins), null);
});

test("TOML valide : les lignes d’une chaîne multiligne restent du texte", () => {
  const parsed = parseToml('note = """\nCANARY_TEST_texte\n[[hooks.Start]]\n"""');
  assert.equal(parsed.note, "CANARY_TEST_texte\n[[hooks.Start]]\n");
  assert.ok(!Object.hasOwn(parsed, "hooks"));
});

test("TOML valide : caractères Unicode de part et d’autre des demi-paires et en fin de plage", () => {
  const parsed = parseToml(String.raw`label = "CANARY_TEST_\uD7FF\uE000\U0010FFFF"`);
  assert.equal(parsed.label, "CANARY_TEST_" + String.fromCodePoint(0xd7ff, 0xe000, 0x10ffff));
});

for (const [label, invalid] of [
  ["clé en double", 'name = "CANARY_TEST_autre"'],
  ["table mal fermée", "[CANARY_TEST_incomplet"],
  ["valeur inconnue", "other = CANARY_TEST_invalide"],
  ["point Unicode hors plage", String.raw`other = "CANARY_TEST_\U00110000"`],
  ["demi-paire Unicode isolée", String.raw`other = "CANARY_TEST_\uD800"`],
]) {
  test("TOML invalide : " + label + ", erreur à la ligne 2 sans extrait", () => {
    assert.throws(() => parseToml('name = "CANARY_TEST_initial"\n' + invalid),
      { message: "TOML non reconnu (ligne 2)" });
  });
}
