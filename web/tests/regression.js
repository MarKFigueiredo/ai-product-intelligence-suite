const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');
for(const edition of ['public','private']){
 const dir=path.join(root,edition,'product'),ctx=vm.createContext({});
 vm.runInContext(fs.readFileSync(path.join(dir,'risk.js'),'utf8'),ctx);
 const r=ctx.ProductRisk;
 for(const s of ['Ensures 100% compliance','Garante a conformidade legal','This does not guarantee legal compliance. Ensures 100% compliance'])assert(r.absoluteClaim(s),s);
 assert(!r.absoluteClaim('This does not guarantee legal compliance'));
 const record={id:'O2',text:'Send invoice',quote:'Exact clause',note:'Reviewed',review:'accepted'};
 assert.throws(()=>r.validateObligation(record,[{id:'O1',text:' SEND   invoice '}],'Exact clause'),/Duplicate/);
 assert.throws(()=>r.validateObligation({...record,note:' '},[],'Exact clause'),/rationale/);
 assert.throws(()=>r.validateObligation(record,[],'Changed clause'),/exact passage/);
 r.validateObligation(record,[record],'Exact clause');
 const c=fs.readFileSync(path.join(dir,'case.js'),'utf8');
 assert(!c.includes('TC-SAF-T-006'));assert(c.includes('TC-003'));
}
// Both sites must offer the same product, including the visitor's own project.
const list=d=>fs.readdirSync(d,{recursive:true}).filter(f=>fs.statSync(path.join(d,f)).isFile()).map(String).sort(),both=e=>path.join(root,e,'product');
const ownerOnly=f=>f.startsWith('live-ai');
assert.deepEqual(list(both('public')),list(both('private')).filter(f=>!ownerOnly(f)));
for(const f of ['index.html','app.js','pipeline.js','risk.js','case.js','facts.js','work/work.js','work/index.html'])assert(fs.readFileSync(path.join(both('public'),f)).equals(fs.readFileSync(path.join(both('private'),f))),f);
const work=fs.readFileSync(path.join(root,'private/product/work/work.js'),'utf8');
assert(work.includes('refreshPassageStatus()'));assert(work.includes('state.source.includes(o.quote)'));
console.log('Risk wording, exact grounding, duplicate, rationale and QA reference passed.');
