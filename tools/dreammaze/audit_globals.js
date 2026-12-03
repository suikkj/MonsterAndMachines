// Auditoria estatica de horror.js: chamadas a identificadores que nao existem.
// Foi assim que 'mod(' e 'AIR' (globais do dreammaze.js) passaram batido.
const fs = require('fs');

const src = fs.readFileSync(process.argv[2] || 'horror.js', 'utf8');

// --- remove comentarios e strings com uma maquina de estados simples
let out = '';
let i = 0;
let st = 'code';
while (i < src.length) {
  const c = src[i];
  const n = src[i + 1];
  if (st === 'code') {
    if (c === '/' && n === '/') { st = 'line'; i += 2; continue; }
    if (c === '/' && n === '*') { st = 'block'; i += 2; continue; }
    if (c === "'" || c === '"' || c === '`') { st = c; out += ' STR '; i++; continue; }
    out += c;
    i++;
    continue;
  }
  if (st === 'line') { if (c === '\n') { st = 'code'; out += '\n'; } i++; continue; }
  if (st === 'block') { if (c === '*' && n === '/') { st = 'code'; i += 2; } else i++; continue; }
  if (c === '\\') { i += 2; continue; }
  if (c === st) { st = 'code'; i++; continue; }
  i++;
}

const declarados = new Set();
for (const m of out.matchAll(/\b(?:var|let|const)\s+([A-Za-z_$][\w$]*)/g)) declarados.add(m[1]);
for (const m of out.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)/g)) declarados.add(m[1]);
for (const m of out.matchAll(/([A-Za-z_$][\w$]*)\s*=\s*function/g)) declarados.add(m[1]);
// parametros de funcoes
for (const m of out.matchAll(/function\s*[A-Za-z_$]*\s*\(([^)]*)\)/g)) {
  for (const p of m[1].split(',')) {
    const nome = p.trim().split('=')[0].trim();
    if (nome) declarados.add(nome);
  }
}
// variaveis de laco (for (var x ...)) ja entram pelo regex de var
const NATIVOS = new Set([
  'Math', 'String', 'Number', 'Array', 'Object', 'JSON', 'console', 'parseInt',
  'parseFloat', 'isNaN', 'Boolean', 'Date', 'RegExp', 'Error', 'Text', 'BP',
  'Java', 'NativeEvents', 'ServerEvents', 'Block', 'Item', 'if', 'for', 'while',
  'switch', 'catch', 'return', 'typeof', 'function', 'new', 'throw', 'delete',
  'void', 'do', 'else', 'try', 'finally', 'setTimeout', 'Symbol', 'Map', 'Set',
  'require', 'process', 'module', 'exports',
]);

const chamadas = new Set();
for (const m of out.matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)\s*\(/g)) chamadas.add(m[1]);

const faltando = [...chamadas].filter((c) => !declarados.has(c) && !NATIVOS.has(c)).sort();
console.log('chamadas distintas: ' + chamadas.size);
if (faltando.length) {
  console.log('SEM DEFINICAO (' + faltando.length + '): ' + faltando.join(', '));
  process.exit(1);
}
console.log('nenhum identificador indefinido');
