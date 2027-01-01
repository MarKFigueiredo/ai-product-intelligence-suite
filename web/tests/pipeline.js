'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');
function context(){const view={innerHTML:''},nav={innerHTML:''},listeners={};const nodes={view,nav};const c=vm.createContext({console,alert:m=>{throw Error(m)},confirm:()=>true,crypto:require('node:crypto').webcrypto,structuredClone,document:{getElementById:id=>nodes[id]||(nodes[id]={value:'',innerHTML:'',textContent:''}),querySelectorAll:()=>[],addEventListener:(name,fn)=>listeners[name]=fn},localStorage:{getItem:()=>null,setItem(){}},location:{hash:''},scrollTo(){}});c.window=c;return {c,nodes,listeners}}
function run(c,p){vm.runInContext(fs.readFileSync(p,'utf8'),c);}
(async()=>{
 for(const ed of ['public','private']){
  const dir=path.join(root,ed,'product'),{c,nodes,listeners}=context();
  for(const name of ['case.js','risk.js','pipeline.js','facts.js','app.js'])run(c,path.join(dir,name));
  const P=c.ProductPipeline, source=c.HERO.source.join('\n\n'), candidates=P.extract(source);
  assert(candidates.length>=5);assert(candidates.every(x=>source.slice(x.start,x.end)===x.quote&&x.score<=1&&x.method==='local-heuristic'));
  assert(P.extract('The system must not send data. The UI should display a label.').some(x=>x.text.includes('must not')));
  assert.equal(P.extract('A neutral introductory sentence.').length,0);
  assert(P.extract('O sistema deve validar a fatura.').length===1);
  for(const x of JSON.parse(fs.readFileSync(path.join(root,'../benchmark/sentence_rules.json'),'utf8'))){assert.equal(P.classify(x.sentence),x.kind,x.sentence);assert.deepEqual([...P.draftTests(x.sentence)],x.tests)}
  // What a visitor sees first: their own text, sorted by what it asks of them.
  const kind=t=>P.classify(t);
  for(const t of ['The system must log it.','Staff may not export.','Users cannot delete it.','O sistema deverá validar a fatura.','O utilizador não pode alterar o registo.'])assert.equal(kind(t),'obligation',t);
  for(const t of ['The reviewer may inspect it.','Inspection is optional.','O revisor pode consultar o registo.'])assert.equal(kind(t),'permission',t);
  assert.equal(kind('Teams should review it.'),'recommendation');assert.equal(kind('The mayor visited Cannes.'),'none');
  assert.deepEqual([...P.draftTests('Failures must block the export unless a reviewer approves it.')].map(x=>x.split(':')[0]),['Show that this happens','Create a case where it does not happen, and check that the problem is reported.','Test the exception on its own']);
  assert.match(P.draftTests('The system must check the number before the export.')[1],/Try to reach “the export” without it/);
  assert.match(P.draftTests('The system must not send data.')[0],/never happens: send data/);
  assert.match(P.draftTests('O sistema deve validar o número antes da exportação.')[1],/exportação/);
  assert(nodes.view.innerHTML.includes('From a regulation to tested requirements'));assert(nodes.view.innerHTML.includes('Permission'));assert(nodes.view.innerHTML.includes('37 of 40'));
  nodes['try-results']={innerHTML:''};listeners.input({target:{id:'try-text',value:'Cats like warm places.',dataset:{}}});assert(nodes['try-results'].innerHTML.includes('No rule found'));
  listeners.input({target:{id:'try-text',value:'<img src=x onerror=1> must be escaped.',dataset:{}}});assert(!nodes['try-results'].innerHTML.includes('<img'));
  const state={source,sourceVersion:1,obligations:[],requirements:[],qa:[],release:'Helps identify missing records.',history:[],localReviewed:false};
  for(let i=0;i<2;i++){
   const o={...candidates[i],id:'O'+i,review:'accepted',note:'Human checked scope'};
   P.saveReview(state,o);let r=P.proposeRequirement(state,o,'R'+i);assert(r.note.includes('Given'));assert.equal(r.status,'draft');assert.equal(P.proposeRequirement(state,o,'duplicate'),null);
   assert.throws(()=>P.saveTest(state,{id:'T'+i,link:r.id,review:'planned',note:'Test outcome'}),/Confirm/);
   P.saveRequirement(state,{...r,status:'confirmed'});assert.throws(()=>P.saveTest(state,{id:'T'+i,link:r.id,review:'passed',note:'Expected'}),/evidence/);
   P.saveTest(state,{id:'T'+i,text:'Test',link:r.id,review:'planned',note:'Expected outcome'});
  }
  assert.equal(P.coverage(state).mapped.length,2);assert(P.gates(state,[]).every(x=>x[1]));assert(!P.gates(state,['High risk']).every(x=>x[1]));state.localReviewed=true;
  const old=state.source;P.changeSource(state,old+' New unrelated sentence.');assert.equal(P.coverage(state).accepted.length,0);assert.equal(P.coverage(state).mapped.length,0);assert.equal(state.localReviewed,false);assert.equal(state.obligations.length,2);assert(!P.gates(state,[]).every(x=>x[1]));
  P.saveReview(state,{...state.obligations[0],review:'accepted'});assert.equal(P.coverage(state).accepted.length,1);assert.equal(P.coverage(state).req.length,0);
  P.saveRequirement(state,{...state.requirements[0],status:'confirmed'});assert.equal(P.coverage(state).req.length,1);assert.equal(P.coverage(state).mapped.length,0);
  P.saveTest(state,{...state.qa[0]});assert.equal(P.coverage(state).mapped.length,1);
  // The actual guided event handler, not a reconstruction.
  const click=async(action)=>listeners.click({target:{closest:()=>({dataset:{action}})}});
  await click('go:Guided demo');assert(nodes.view.innerHTML.includes('Simulated model proposal'));assert(nodes.view.innerHTML.includes('Reject unsupported'));assert(nodes.view.innerHTML.includes('Intentional model failure'));assert(nodes.view.innerHTML.includes('High illustrative score ≠ support'));
  await click('guide:review');assert.equal(vm.runInContext("Object.values(state.review).filter(x=>x==='rejected').length",c),2);
  assert.equal(vm.runInContext('qaCount()',c),0);assert(nodes.view.innerHTML.includes('Map all 5 reference QA tests'));
  await click('guide:qa');assert.equal(vm.runInContext('qaCount()',c),5);await click('guide:release');assert(vm.runInContext('gates().every(x=>x[1])',c));
  await click('go:Governance');assert(nodes.view.innerHTML.includes('Mark locally reviewed'));await click('approve');assert(vm.runInContext('state.approved',c));
  await click('go:Interpret');assert(nodes.view.innerHTML.includes('10 of 10 decided'));await click('review:O-SAF-T-003:revise');assert(nodes.view.innerHTML.includes('9 of 10 decided'));assert(!vm.runInContext('state.approved',c));await click('guide:reference');await click('map-reference');
  await click('go:Discover');assert(nodes.view.innerHTML.includes('Source → obligation → requirement → test'));
  listeners.change({target:{dataset:{review:'O-SAF-T-001'},value:'revise'}});assert.equal(vm.runInContext('qaCount()',c),0);assert(!vm.runInContext('state.approved',c));
  console.log(ed+': extraction spans, rule score, re-review cascade, requirements + QA + gates, guided 5/5, case trace verified');
 }
 for(const ed of ['public','private']){
  const {c,nodes}=context(),dir=path.join(root,ed,'product');const kept={'pi-try-text':'The system must log it. Users may leave.'};c.sessionStorage={getItem:k=>kept[k]??null,removeItem:k=>delete kept[k]};
  for(const n of ['case.js','risk.js','pipeline.js','work/work.js'])run(c,path.join(dir,n));
  assert.equal(vm.runInContext('state.obligations.length',c),1);assert(nodes.view.innerHTML.includes('The system must log it.'));assert.deepEqual(kept,{});
 }
 const {c,nodes,listeners}=context();const dir=path.join(root,'private/product');for(const n of ['case.js','risk.js','pipeline.js','work/work.js'])run(c,path.join(dir,n));
 const click=async(act)=>listeners.click({target:{closest:()=>({dataset:{act}})}});
 await click('demo');await click('extract');assert(vm.runInContext('state.obligations.length>=5',c));const id=vm.runInContext('state.obligations[0].id',c);
 // One-click decisions still need a reason.
 const quick=vm.runInContext('state.obligations[1].id',c);await click('quick:'+quick+':rejected');assert.match(c.document.getElementById('msg-'+quick).textContent,/reason/);c.document.getElementById('why-'+quick).value='Not in this release';await click('quick:'+quick+':rejected');assert.equal(vm.runInContext('state.obligations[1].review',c),'rejected');await click('edit:obligations:'+id);
 const o=vm.runInContext('state.obligations[0]',c);for(const [k,v] of Object.entries({text:o.text,quote:o.quote,review:'accepted',note:'Human reviewed exact passage'}))c.document.getElementById(k).value=v;
 listeners.submit({target:{id:'recordForm',dataset:{kind:'obligations'}},preventDefault(){}});assert.equal(vm.runInContext('state.requirements.length',c),1);assert.equal(vm.runInContext('state.requirements[0].status',c),'draft');
 assert(nodes.view.innerHTML.includes('Next: review the requirements'));await click('propose-all');assert.equal(vm.runInContext('state.requirements.length',c),1);assert(nodes.view.innerHTML.includes('QA coverage: Pending'));const rid=vm.runInContext('state.requirements[0].id',c);await click('edit:requirements:'+rid);
 const r=vm.runInContext('state.requirements[0]',c);for(const [k,v] of Object.entries({text:r.text,note:r.note,link:id,status:'confirmed'}))c.document.getElementById(k).value=v;
 listeners.submit({target:{id:'recordForm',dataset:{kind:'requirements'}},preventDefault(){}});assert(vm.runInContext('P.reqCurrent(state,state.requirements[0])',c));
 await click('qa-stubs:'+rid);assert.equal(vm.runInContext('state.qa.length',c),2);assert(vm.runInContext('state.qa.every(t=>t.review==="planned"&&!t.evidence)',c));await click('qa-stubs:'+rid);assert.equal(vm.runInContext('state.qa.length',c),2);assert.equal(vm.runInContext('P.coverage(state).mapped.length',c),1);
 await click('go:Source & obligations');listeners.input({target:{id:'source',value:o.quote+' (edited)'}});assert.equal(vm.runInContext('P.coverage(state).stale',c),1);assert.equal(vm.runInContext('P.coverage(state).mapped.length',c),0);
 await click('go:Overview');assert(nodes.view.innerHTML.includes('Stale — review again'));assert(nodes.view.innerHTML.includes('Re-review required'));assert(nodes.view.innerHTML.includes('Blocked'));
 console.log('Work: actual UI handlers verified extraction, acceptance, automatic requirement, pending QA, confirmation, test mapping and source invalidation');
})().catch(err=>{console.error(err);process.exit(1)});
