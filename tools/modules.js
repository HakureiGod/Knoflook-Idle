#!/usr/bin/env node
// Keeps the import and export lines of src/js/*.js right.
//
// Every file is a JavaScript module: it imports what it uses from other files and exports what other files use.
// build.py still joins the files into one script in file-name order (dropping the import lines and the "export"
// words), so the game runs exactly as before; the lines are there so each file says what it depends on, editors can
// jump to where a name comes from, and nothing gets used by accident.
//
//   node tools/modules.js --check   say what's wrong (a name used but not imported, an import or export nobody
//                                   needs, another file overwriting a name: give that file a setter); exit 1 if any
//   node tools/modules.js --fix     rewrite the import lines at the top of each file and the "export" words
//
// Run --fix after adding a file, after using something from another file, and after merging a branch.
// Needs: npm install (acorn and eslint-scope).
const fs = require('fs'), path = require('path');
const acorn = require('acorn'), escope = require('eslint-scope');

const DIR = path.join(__dirname, '..', 'src', 'js');
const IMPORT_LINE = /^import \{[^}]*\} from '\.\/[^']+\.js';\n/;
const files = fs.readdirSync(DIR).filter(f => f.endsWith('.js')).sort();

function parse(file, src){
  try{ return acorn.parse(src, {ecmaVersion: 'latest', sourceType: 'module', ranges: true}); }
  catch(e){ console.error(`${file}: ${e.message}`); process.exit(1); }
}

// Each file: the names it declares itself, the names it uses from outside (and whether it writes them), its imports
// and its exported declarations.
function study(file){
  const src = fs.readFileSync(path.join(DIR, file), 'utf8'), ast = parse(file, src);
  const scopes = escope.analyze(ast, {ecmaVersion: 2022, sourceType: 'module'});
  const mod = scopes.scopes.find(s => s.type === 'module');
  const own = [], imported = {}, used = new Map();
  for(const v of mod.variables){
    if(v.defs.some(d => d.type === 'ImportBinding')){
      const decl = v.defs[0].parent; imported[v.name] = decl.source.value.replace('./', '');
      for(const r of v.references) used.set(v.name, (used.get(v.name) || false) || r.isWrite());
    } else own.push(v.name);
  }
  for(const r of mod.through) used.set(r.identifier.name, (used.get(r.identifier.name) || false) || r.isWrite());
  const exported = new Set(), together = {};   // (together: the other names exported by the same line, as in "let a, b")
  for(const st of ast.body) if(st.type === 'ExportNamedDeclaration' && st.declaration){
    const names = declNames(st.declaration);
    for(const n of names){ exported.add(n); together[n] = names; }
  }
  return {file, src, ast, own, imported, used, exported, together};
}
function declNames(d){
  if(d.type === 'FunctionDeclaration' || d.type === 'ClassDeclaration') return [d.id.name];
  if(d.type === 'VariableDeclaration'){ const out = []; for(const x of d.declarations) pattern(x.id, out); return out; }
  return [];
}
function pattern(p, out){
  if(p.type === 'Identifier') out.push(p.name);
  else if(p.type === 'ObjectPattern') for(const q of p.properties) pattern(q.type === 'RestElement' ? q.argument : q.value, out);
  else if(p.type === 'ArrayPattern') for(const q of p.elements) q && pattern(q.type === 'RestElement' ? q.argument : q, out);
  else if(p.type === 'AssignmentPattern') pattern(p.left, out);
  else if(p.type === 'RestElement') pattern(p.argument, out);
}

const info = files.map(study);
const home = {};   // name -> the file that declares it
const problems = [];
for(const f of info) for(const n of f.own){
  if(home[n]) problems.push(`"${n}" is declared in both ${home[n]} and ${f.file}`);
  else home[n] = f.file;
}
// What each file should import (from each other file) and what each should export.
const needs = {}, wanted = {};
for(const f of info){
  needs[f.file] = {};
  for(const [n, writes] of f.used){
    const h = home[n]; if(!h || h === f.file) continue;
    (needs[f.file][h] ||= new Set()).add(n);
    (wanted[h] ||= new Set()).add(n);
    if(writes) problems.push(`${f.file} overwrites "${n}" from ${h}: give ${h} a function that sets it`);
  }
}

function importBlock(file){
  return Object.keys(needs[file]).sort().map(h => `import {${[...needs[file][h]].sort().join(', ')}} from './${h}';\n`).join('');
}

if(process.argv.includes('--fix')){
  let changed = 0;
  for(const f of info){
    // Drop the old import lines, then put "export" in front of exactly the declarations other files use.
    let src = f.src; while(IMPORT_LINE.test(src)) src = src.replace(IMPORT_LINE, '');
    const ast = parse(f.file, src), edits = [];
    for(const st of ast.body){
      const isExport = st.type === 'ExportNamedDeclaration' && st.declaration, d = isExport ? st.declaration : st;
      const names = declNames(d); if(!names.length) continue;
      const want = names.some(n => wanted[f.file]?.has(n));
      if(want && !isExport) edits.push([st.start, st.start, 'export ']);
      if(!want && isExport) edits.push([st.start, d.start, '']);
    }
    for(const [a, b, text] of edits.sort((x, y) => y[0] - x[0])) src = src.slice(0, a) + text + src.slice(b);
    src = importBlock(f.file) + src;
    if(src !== f.src){ fs.writeFileSync(path.join(DIR, f.file), src); changed++; }
  }
  console.log(`${changed} file(s) updated.`);
  for(const p of problems) console.log('  ' + p);
  process.exit(problems.length ? 1 : 0);
}

// --check (the default)
for(const f of info){
  const want = needs[f.file];
  for(const [h, names] of Object.entries(want)) for(const n of names)
    if(f.imported[n] !== h) problems.push(`${f.file} uses "${n}" from ${h} without importing it`);
  for(const [n, h] of Object.entries(f.imported)){
    if(!want[h]?.has(n)) problems.push(`${f.file} imports "${n}" from ${h} but doesn't use it (or ${h} doesn't declare it)`);
  }
  for(const n of f.exported) if(!f.together[n].some(m => wanted[f.file]?.has(m))) problems.push(`${f.file} exports "${n}" but no other file uses it`);
  for(const n of wanted[f.file] || []) if(!f.exported.has(n)) problems.push(`${f.file} doesn't export "${n}" (used by other files)`);
}
if(problems.length){
  console.log(`${problems.length} problem(s) (node tools/modules.js --fix sorts out the import and export lines):`);
  for(const p of problems) console.log('  ' + p);
  process.exit(1);
}
console.log(`Imports and exports are right (${files.length} files).`);
