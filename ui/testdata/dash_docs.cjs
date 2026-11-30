// Every docs page the dashboard shows a customer can be opened (libraos/engine#72):
// the page names a doc only through DOCS (or docLink(NAME), a link to DOCS+NAME), the full URL of this repository's
// published docs/ folder, never as a bare docs/NAME.md path, and each doc it names
// is a file in that folder. Comments in the page are not shown, so they are skipped.
// node testdata/dash_docs.cjs dash.html
const fs=require('fs'),path=require('path'),assert=require('assert');
const page=fs.readFileSync(process.argv[2]||__dirname+'/../dash.html','utf8');
const published=path.join(__dirname,'..','..','docs');
const BASE='https://github.com/libraos/engine/blob/main/docs/';
const shown=page.replace(/<!--[\s\S]*?-->/g,'').split('\n').filter(l=>!/^\s*\/\//.test(l)).join('\n');
const m=shown.match(/\bconst DOCS='([^']*)'/);
assert(m,'the page has no DOCS constant naming where its docs are published');
assert.equal(m[1],BASE,'DOCS is not the published docs folder');
const named=new Set();
for(const [,name] of shown.matchAll(/\b(?:DOCS\+|docLink\()'([A-Za-z0-9_.-]+\.md)/g))named.add(name);
const bare=[];
for(const r of shown.matchAll(/(\S*?)\bdocs\/([A-Za-z0-9_.-]+\.md)/g)){
  if(r[1].endsWith(BASE.slice(0,-'docs/'.length)))named.add(r[2]);
  else bare.push('docs/'+r[2]);
}
assert.deepEqual(bare,[],'the page shows docs paths a customer cannot open; use DOCS: '+bare.join(', '));
assert(named.size>0,'the page names no docs through DOCS');
const missing=[...named].filter(n=>!fs.existsSync(path.join(published,n)));
assert.deepEqual(missing,[],'the page names docs that are not published in docs/: '+missing.join(', '));
console.log('dash_docs: '+named.size+' docs named, all published ('+[...named].sort().join(', ')+')');
