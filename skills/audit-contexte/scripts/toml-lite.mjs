// Lecteur TOML minimal, sans dépendance : tables, tableaux, tables en ligne et chaînes.
// Il comprend les commentaires et les chaînes multilignes pour qu'un faux hook écrit dans du texte
// ne soit jamais pris pour un vrai. Toute syntaxe non comprise lève une erreur (fail-closed).

const SCALAR = /^(?:true|false|[+-]?(?:inf|nan)|[+-]?0[xob][0-9A-Fa-f_]+|[+-]?\d[\d_.:eE+TZtz -]*)$/;
const ESCAPES = { b: '\b', t: '\t', n: '\n', f: '\f', r: '\r', e: '\u001b', '"': '"', '\\': '\\' };

const isTable = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export function parseToml(text) {
  const raw = String(text);
  const source = (raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw).replace(/\r\n/g, '\n');
  let pos = 0;

  // Le message ne cite jamais le contenu : un fichier de configuration peut porter des jetons.
  const error = () => { throw new Error(`TOML non reconnu (ligne ${source.slice(0, pos).split('\n').length})`); };
  const eat = (token) => {
    if (!source.startsWith(token, pos)) return false;
    pos += token.length;
    return true;
  };
  const match = (pattern) => {
    pattern.lastIndex = pos;
    const found = pattern.exec(source);
    if (found) pos = pattern.lastIndex;
    return found?.[0];
  };
  const spaces = () => match(/[ \t]*/y);
  const blank = () => match(/(?:[ \t\n]|#[^\n]*)*/y);

  function quoted() {
    const quote = source[pos];
    const multiline = source.startsWith(quote.repeat(3), pos);
    pos += multiline ? 3 : 1;
    if (multiline) eat('\n');
    let value = '';
    while (pos < source.length) {
      if (multiline && source.startsWith(quote.repeat(3), pos)) {
        // Jusqu'à deux guillemets peuvent précéder la fermeture.
        while (source[pos + 3] === quote) { value += quote; pos += 1; }
        pos += 3;
        return value;
      }
      const char = source[pos];
      pos += 1;
      if (!multiline && char === quote) return value;
      if (!multiline && char === '\n') error();
      if (quote !== '"' || char !== '\\') { value += char; continue; }
      if (multiline && match(/[ \t]*\n[ \t\n]*/y) !== undefined) continue;
      const code = match(/u[0-9A-Fa-f]{4}|U[0-9A-Fa-f]{8}|x[0-9A-Fa-f]{2}/y);
      if (code) {
        const point = Number.parseInt(code.slice(1), 16);
        if (point > 0x10ffff || (point >= 0xd800 && point <= 0xdfff)) error();
        value += String.fromCodePoint(point);
        continue;
      }
      if (!Object.hasOwn(ESCAPES, source[pos])) error();
      value += ESCAPES[source[pos]];
      pos += 1;
    }
    return error();
  }

  function keyPath() {
    const parts = [];
    do {
      spaces();
      parts.push(source[pos] === '"' || source[pos] === "'" ? quoted() : match(/[A-Za-z0-9_-]+/y) ?? error());
      spaces();
    } while (eat('.'));
    return parts;
  }

  // Descend dans les tables ; un tableau de tables désigne son dernier élément.
  function descend(table, parts) {
    return parts.reduce((current, part) => {
      current[part] ??= Object.create(null);
      const next = Array.isArray(current[part]) ? current[part].at(-1) : current[part];
      return isTable(next) ? next : error();
    }, table);
  }

  function assign(table) {
    const parts = keyPath();
    if (!eat('=')) error();
    const target = descend(table, parts.slice(0, -1));
    const key = parts.at(-1);
    if (key in target) error();
    spaces();
    target[key] = value();
  }

  function value() {
    if (source[pos] === '"' || source[pos] === "'") return quoted();
    if (eat('[')) {
      const items = [];
      for (blank(); !eat(']'); blank()) {
        items.push(value());
        blank();
        if (eat(']')) break;
        if (!eat(',')) error();
      }
      return items;
    }
    if (eat('{')) {
      const table = Object.create(null);
      for (blank(); !eat('}'); blank()) {
        assign(table);
        blank();
        if (eat('}')) break;
        if (!eat(',')) error();
      }
      return table;
    }
    const raw = (match(/[^,\]}#\n]+/y) ?? '').trim();
    if (!SCALAR.test(raw)) error();
    return raw === 'true' ? true : raw === 'false' ? false : raw;
  }

  const root = Object.create(null);
  let current = root;
  for (blank(); pos < source.length; blank()) {
    if (eat('[')) {
      const isArray = eat('[');
      const parts = keyPath();
      if (!eat(isArray ? ']]' : ']')) error();
      if (isArray) {
        const parent = descend(root, parts.slice(0, -1));
        const key = parts.at(-1);
        parent[key] ??= [];
        if (!Array.isArray(parent[key])) error();
        current = Object.create(null);
        parent[key].push(current);
      } else {
        current = descend(root, parts);
      }
    } else {
      assign(current);
    }
    // Une seule instruction par ligne.
    match(/[ \t]*(?:#[^\n]*)?/y);
    if (pos < source.length && !eat('\n')) error();
  }
  return root;
}
