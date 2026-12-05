import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const readme = fs.readFileSync(new URL("../README.md", import.meta.url), "utf8");
const row = readme.split(/\r?\n/).find(line => line.startsWith("| **`skill-audit-refonte`**")) ?? "";

test("l'entrée README de skill-audit-refonte existe", () => {
  assert.ok(row, "Ligne skill-audit-refonte absente du tableau des skills");
});

test("l'entrée README annonce un audit léger par défaut et un test de fumée qualitatif", () => {
  assert.match(row, /Audit l[eé]ger par d[eé]faut/i);
  assert.match(row, /test de fum[eé]e qualitatif/i);
});

test("l'entrée README ne promet plus de qualifier le déclenchement", () => {
  assert.doesNotMatch(row, /qualifie son d[eé]clenchement|refonte prouv[eé]e|10\/10/i);
});
