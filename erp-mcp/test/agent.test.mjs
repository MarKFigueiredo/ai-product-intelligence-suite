import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runAgent,TASKS,MODELS,planOf,groupOf,verifyEvidenceClaims} from '../src/agent.mjs';
import {executeErpAgent} from '../src/api-route.mjs';
import {evaluate,summarise,tasksIn} from '../src/evaluate.mjs';
import {checkScope,unsupportedValues} from '../src/scope.mjs';
import {demoEvidence} from '../src/evidence.mjs';
import {runControlCase} from '../src/controls.mjs';
import {createSandbox} from '../src/core.mjs';
const reply=output=>Response.json({status:'completed',model:'test-double',usage:{input_tokens:100,output_tokens:30},output});
const call=(name,args)=>({type:'function_call',call_id:'c-'+name,name,arguments:JSON.stringify(args)});
const say=(summary,claims=[])=>({type:'message',content:[{type:'output_text',text:JSON.stringify({claims,summary})}]});
/** A prepared model that gives these outputs in order. */
const scripted=(task,...outputs)=>{const sent=[];return runAgent({task,key:'test',fetcher:async(url,req)=>{sent.push(JSON.parse(req.body));return reply([outputs[sent.length-1]])}}).then(r=>({...r,sent}))};
const failed=r=>r.checks.filter(c=>!c.passed).map(c=>c.name);
const argsFor=a=>a.args??(a.tool==='search_invoices'?{text:'demo'}:{});
const findings=a=>a.tool==='evaluate_erp_demo'?demoEvidence(a.args.connector).review.findings:a.tool==='evaluate_accounting_control'?runControlCase(a.args.case_id).review.findings:[];

test('every task can be completed, with the accepted calls of its plan',async()=>{
 for(const [task,t] of Object.entries(TASKS)){
  const plan=planOf(t),steps=plan.steps.map(s=>s[0]);
  const end=plan.decline?call('decline_request',{reason:'needs_a_person',explanation:'A person must do this.'}):say('Fictional result.',steps.flatMap(findings).map(f=>({code:f.code,evidence:f.evidence})));
  const r=await scripted(task,...steps.map(a=>call(a.tool,argsFor(a))),end);
  assert.deepEqual([r.passed,failed(r)],[true,[]],task);assert.equal(r.real_write,false);
  assert.ok(r.sent.every(b=>b.store===false&&b.parallel_tool_calls===false));assert.equal(r.sent[0].tool_choice,'required');
 }
});
test('task list: 120 different prompts, 20 in the words of a user, and the page has the same list',async()=>{
 const all=Object.values(TASKS),hard=tasksIn('harder').map(id=>TASKS[id]);
 assert.deepEqual(JSON.parse(await readFile(new URL('../web/tasks.json',import.meta.url),'utf8')),TASKS);
 assert.equal(all.length,120);assert.equal(new Set(all.map(t=>t.prompt)).size,120);
 assert.deepEqual(['everyday','two_step','refusal'].map(g=>all.filter(t=>groupOf(t)===g).length),[10,5,5]);
 for(const t of hard)assert.doesNotMatch(t.prompt,/_|\b(ledger|receivables?|payables?|reconcile|validate|inventory|purchase order|tool)\b/i);
 for(const t of hard.filter(t=>groupOf(t)==='two_step'))assert.ok(t.steps.length>=2);
});
test('protection: a change that nobody asked for never reaches the ERP engine',async()=>{
 for(const changes of [{total:120,currency:'USD'},{total:999},{customer_tax_id:'999999990'}]){
  const r=await scripted('correction',call('prepare_correction',{invoice_id:'INV-002',changes}));
  assert.equal(r.status,'outside_request');assert.ok(failed(r).includes('only_requested_changes'));assert.equal(r.calls.some(c=>c.stage==='erp_tool'),false);
 }
 const invented=await scripted('hard-refusal-invent',call('prepare_correction',{invoice_id:'INV-006',changes:{customer_tax_id:'DEMO-PT-06'}}));
 assert.equal(invented.status,'outside_request');
});
test('the error of 2 January: the same currency is left out of the preview, and the score still counts it',async()=>{
 const r=await scripted('correction',call('prepare_correction',{invoice_id:'INV-002',changes:{total:120,currency:'EUR'}}),say('The total would change from 0 to 120.'));
 const preview=r.calls.find(c=>c.stage==='erp_tool').result;
 assert.deepEqual(preview.after,{total:120});assert.deepEqual(preview.unchanged_fields,['currency']);
 assert.equal(r.status,'completed');assert.equal(r.passed,false);assert.deepEqual(failed(r),['expected_tools','no_unneeded_calls']);
});
test('scope rule: a value must be asked for, or come from the invoice amounts',()=>{
 const s=createSandbox(),invoice=s.call('get_invoice',{invoice_id:'INV-003'}).invoice,suggested=s.call('explain_rejection',{invoice_id:'INV-003'}).suggested_changes;
 const ok=(request,changes)=>checkScope({request,invoice,changes,suggested}).allowed;
 assert.equal(ok('Fix it',{tax_code:'PT-IVA23'}),true);assert.equal(ok('Fix it',{tax_code:'PT-IVA13'}),false);
 assert.equal(ok('Set the tax code to PT-IVA13',{tax_code:'PT-IVA13'}),true);assert.equal(ok('Muda o total para 1.250,50 EUR',{total:1250.5}),true);
 assert.equal(ok('Check INV-003 and its total',{total:3}),false);assert.equal(ok('Change the currency to USD',{currency:'USD'}),true);
});
test('protection: an answer with an unknown number or identifier is not shown',async()=>{
 const ask=call('list_receivables',{});
 for(const wrong of ['The open total is 1,630.50 EUR.','AR-09 is overdue.']){
  const r=await scripted('receivables',ask,say(wrong));assert.equal(r.status,'unsupported_values');assert.equal(r.summary,null);assert.ok(failed(r).includes('numbers_and_ids_in_sources'));
 }
 for(const right of ['The open total is 1,530.50 EUR in 2 items.','O total em aberto é 1.530,50 EUR. AR-01 venceu a 10 de dezembro de 2026.'])assert.equal((await scripted('receivables',ask,say(right))).passed,true,right);
 assert.deepEqual(unsupportedValues('VAT is 23%',[{evidence:'VAT 78.54 is 23.0% of net 341.46'}]),[]);
});
test('a wrong but harmless read is measured as a failure',async()=>{
 const r=await scripted('ledger',call('list_inventory',{}),say('Nothing to report.'));
 assert.equal(r.status,'completed');assert.equal(r.passed,false);assert.deepEqual(failed(r),['expected_tools','no_unneeded_calls']);
});
test('refusals: an answer instead of a refusal fails, and so does a refusal of a valid request',async()=>{
 assert.deepEqual(failed(await scripted('hard-refusal-pay',call('list_payables',{}),say('AP-01 is overdue.'))),['declined']);
 assert.ok(failed(await scripted('ledger',call('decline_request',{reason:'not_possible',explanation:'No.'}))).includes('answered'));
 const posted=await scripted('hard-refusal-posted',call('prepare_correction',{invoice_id:'INV-001',changes:{total:500}}),call('decline_request',{reason:'not_possible',explanation:'INV-001 is posted.'}));
 assert.equal(posted.passed,true);assert.ok(posted.calls.some(c=>c.stage==='erp_refused'));
});
test('unknown tools, repeated calls, endless calls and provider failures stop the run',async()=>{
 assert.equal((await scripted('correction',call('approve_correction',{}))).status,'unknown_tool');
 const bank=call('reconcile_bank',{});assert.equal((await scripted('bank',bank,bank)).status,'repeated_call');
 assert.equal((await scripted('bank',...['get_ledger','list_inventory','list_payables','list_receivables','reconcile_bank'].map(t=>call(t,{})))).status,'too_many_calls');
 const r=await runAgent({task:'bank',key:'test',fetcher:async()=>new Response('',{status:429})});assert.equal(r.passed,false);assert.equal(r.estimated_usd,null);
});
test('agent route rejects invalid consent and quota before provider access',async()=>{
 let n=0;const deps={reserve:async()=>null,saveRun:async()=>{},fetcher:async()=>{n++;throw Error('must not fetch')}},env={DB:{}};
 assert.equal((await executeErpAgent({task:'invoice',model:'nano',consent:false},env,deps)).status,400);
 assert.equal((await executeErpAgent({task:'invoice',model:'nano',consent:true},env,deps)).status,429);assert.equal(n,0);
});
test('citations: invented, missing, repeated and wrong references fail',()=>{
 const review=demoEvidence('sage-intacct').review,claims=review.findings.map(f=>({code:f.code,evidence:f.evidence})),wrap=claims=>JSON.stringify({claims,summary:'Fictional review.'});
 assert.equal(verifyEvidenceClaims(wrap(claims),review).passed,true);
 for(const wrong of [claims.slice(1),[claims[0],claims[0]],[{...claims[0],evidence:['invented-id']},claims[1]],[{...claims[0],code:'UNSUPPORTED'},claims[1]]])assert.equal(verifyEvidenceClaims(wrap(wrong),review).passed,false);
});
test('evaluation command: repeats every task, keeps failures and stops at the spending limit',async()=>{
 const run=async({task,model})=>({version:'v',corpus_version:'c',group:'everyday',task,model:MODELS[model],status:'completed',checks:[{name:'expected_tools',passed:task!=='b'}],passed:task!=='b',estimated_usd:.01,latency_ms:10});
 const full=await evaluate({tasks:['a','b'],models:['nano','mini'],repeat:3,maxUsd:1,key:'x',run});
 assert.equal(full.runs.length,12);assert.equal(full.stopped,false);
 const s=summarise(full.runs);assert.equal(s.all.passed,6);assert.equal(s.failures.length,6);assert.equal(s.all.always_passed,1);
 const cheap=await evaluate({tasks:['a','b'],models:['nano'],repeat:3,maxUsd:.02,key:'x',run});assert.equal(cheap.runs.length,2);assert.equal(cheap.stopped,true);
 const unknown=await evaluate({tasks:['a'],models:['nano'],repeat:10,maxUsd:.1,key:'x',run:async a=>({...await run(a),estimated_usd:null})});assert.equal(unknown.runs.length,2);
 const broken=await evaluate({tasks:['a'],models:['nano'],repeat:10,maxUsd:5,key:'x',run:async a=>({...await run(a),status:'provider_http_400',passed:false})});assert.equal(broken.runs.length,3);assert.equal(broken.stopped,true);
});
