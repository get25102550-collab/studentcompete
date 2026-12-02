/* eslint-disable @typescript-eslint/no-require-imports */
// Collect Thai UI fragments from the source: JSX text, string literals, template literals (with {} holes).
// Usage: node scripts/i18n-extract.cjs, then compare scripts/i18n-strings.json with src/lib/i18n/en.ts to find untranslated strings.
const ts = require('typescript');
const fs = require('fs'), path = require('path');
const TH = /[฀-๿]/;
const root = path.join(__dirname, '..', 'src');
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.(tsx?|ts)$/.test(f) && !/database\.types|landing\//.test(p)) files.push(p); } })(root);
const out = new Map(); // text -> {kind, files}
const norm = (s) => s.replace(/\s+/g, ' ').trim();
const add = (s, kind, file) => { s = norm(s); if (!s || !TH.test(s)) return; const e = out.get(s) || { kind, files: new Set() }; e.files.add(path.relative(root, file)); out.set(s, e); };
for (const file of files) {
  const src = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  (function visit(n) {
    if (ts.isJsxText(n)) add(n.text, 'jsx', file);
    if (ts.isJsxElement(n) || ts.isJsxFragment(n)) {
      // Text and {expressions} side by side render as adjacent text nodes, which the
      // translator joins into one sentence: "เวลา {} นาที".
      let run = '', parts = 0, holes = 0;
      const flush = () => { if (parts && holes) add(run, 'run', file); run = ''; parts = 0; holes = 0; };
      const hasJsx = (e) => { let f = false; (function v(x) { if (ts.isJsxElement(x) || ts.isJsxSelfClosingElement(x) || ts.isJsxFragment(x)) f = true; else ts.forEachChild(x, v); })(e); return f; };
      for (const c of n.children) {
        if (ts.isJsxText(c)) { run += c.text; if (c.text.trim()) parts++; }
        else if (ts.isJsxExpression(c) && c.expression && !hasJsx(c.expression)) { run += '{}'; holes++; }
        else if (ts.isJsxExpression(c) && !c.expression) { /* comment */ }
        else flush();
      }
      flush();
    }
    else if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) { if (!ts.isImportDeclaration(n.parent)) add(n.text, 'str', file); }
    else if (ts.isTemplateExpression(n)) {
      let s = n.head.text; for (const sp of n.templateSpans) s += '{}' + sp.literal.text; add(s, 'tpl', file);
      // also inner literals
    }
    ts.forEachChild(n, visit);
  })(src);
}
const arr = [...out.entries()].map(([k, v]) => ({ th: k, kind: v.kind, files: [...v.files] }));
arr.sort((a, b) => a.files[0].localeCompare(b.files[0]) || a.th.localeCompare(b.th));
fs.writeFileSync(path.join(__dirname, 'i18n-strings.json'), JSON.stringify(arr, null, 1));
console.log('total', arr.length, 'tpl', arr.filter(a => a.kind === 'tpl').length, 'chars', arr.reduce((s, a) => s + a.th.length, 0));
