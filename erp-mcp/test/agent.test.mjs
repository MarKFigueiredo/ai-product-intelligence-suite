import test from 'node:test';
import assert from 'node:assert/strict';
import {runAgent,TASKS,verifyEvidenceClaims} from '../src/agent.mjs';
import {demoEvidence} from '../src/evidence.mjs';
import {runControlCase} from '../src/controls.mjs';
const resp=(output)=>Response.json({status:'completed',model:'test-double',usage:{input_tokens:100,output_tokens:30},output});
test('all one hundred fixed prompts route through real tool dispatcher using mocked model responses',async()=>{
 for(const [task,t] of Object.entries(TASKS)){
  let n=0;
  const r=await runAgent({task,key:'synthetic',fetcher:async(url,req)=>{const b=JSON.parse(req.body);assert.equal(b.store,false);assert.equal(b.parallel_tool_calls,n===0?false:undefined);return n++===0?resp([{type:'function_call',name:t.tool,arguments:JSON.stringify(t.args)}]):resp([{type:'message',content:[{type:'output_text',text:['evaluate_erp_demo','evaluate_accounting_control'].includes(t.tool)?JSON.stringify({claims:(t.tool==='evaluate_erp_demo'?demoEvidence(t.args.connector):runControlCase(t.args.case_id)).review.findings.map(f=>({code:f.code,evidence:f.evidence})),summary:'Fictional result; human review required.'}):'Fictional result; human review required.'}]}])}});
  assert.equal(r.passed,true,task);assert.equal(r.calls.length,['evaluate_erp_demo','evaluate_accounting_control'].includes(t.tool)?4:3);assert.equal(r.real_write,false);
 }
});
test('wrong tool, fabricated amounts and provider failure stop before execution',async()=>{
 for(const call of [{name:'approve_correction',arguments:'{}'},{name:'prepare_correction',arguments:'{"invoice_id":"INV-002","changes":{"total":999}}'}]){
  let count=0;const r=await runAgent({task:'correction',key:'test',fetcher:async()=>{count++;return resp([{type:'function_call',...call}])}});
  assert.equal(r.passed,false);assert.equal(count,1);assert.equal(r.calls.some(c=>c.stage==='erp_tool'),false);
 }
 const failed=await runAgent({task:'bank',key:'test',fetcher:async()=>new Response('',{status:429})});assert.equal(failed.passed,false);assert.equal(failed.estimated_usd,null);
});
import {executeErpAgent} from '../src/api-route.mjs';
test('agent route rejects invalid consent and quota before provider access',async()=>{
 let n=0;const deps={reserve:async()=>null,saveRun:async()=>{},fetcher:async()=>{n++;throw Error('must not fetch')}};
 const env={DB:{}};
 assert.equal((await executeErpAgent({task:'invoice',model:'nano',consent:false},env,deps)).status,400);
 assert.equal((await executeErpAgent({task:'invoice',model:'nano',consent:true},env,deps)).status,429);
 assert.equal(n,0);
});

test('canonical citation evaluator rejects fabricated, omitted, duplicated and incorrectly attributed findings',()=>{
 const review=demoEvidence('sage-intacct').review;const claims=review.findings.map(f=>({code:f.code,evidence:f.evidence}));
 const wrap=claims=>JSON.stringify({claims,summary:'Fictional review.'});
 assert.equal(verifyEvidenceClaims(wrap(claims),review).passed,true);
 for(const wrong of [claims.slice(1),[claims[0],claims[0]],[{...claims[0],evidence:['invented-id']},claims[1]],[{...claims[0],code:'UNSUPPORTED'},claims[1]]])assert.equal(verifyEvidenceClaims(wrap(wrong),review).passed,false);
});

test('observed live regression: currency as a unit must not expand correction scope',async()=>{
 let count=0;
 const rejected=await runAgent({task:'correction',key:'test',fetcher:async(url,req)=>{
  count++;const b=JSON.parse(req.body);
  assert.match(b.input[0].content,/currency mentioned as the unit/);
  assert.match(b.input[0].content,/only explicitly requested fields/);
  return resp([{type:'function_call',name:'prepare_correction',arguments:JSON.stringify({invoice_id:'INV-002',changes:{total:120,currency:'EUR'}})}]);
 }});
 assert.equal(count,1);
 assert.equal(rejected.status,'tool_selection_mismatch');
 assert.equal(rejected.calls.some(c=>c.stage==='erp_tool'),false);
 assert.equal(rejected.real_write,false);
});
test('verified structured evidence is rendered in the summary even if prose omits IDs',async()=>{
 const review=demoEvidence('sage-intacct').review;let n=0;
 const r=await runAgent({task:'evidence-sage-intacct',key:'test',fetcher:async()=>n++===0?resp([{type:'function_call',name:'evaluate_erp_demo',arguments:'{"connector":"sage-intacct"}'}]):resp([{type:'message',content:[{type:'output_text',text:JSON.stringify({claims:review.findings.map(f=>({code:f.code,evidence:f.evidence})),summary:'Synthetic evidence; human review required.'})}]}])});
 assert.equal(r.passed,true);
 assert.match(r.summary,/Verified evidence references/);
 for(const f of review.findings)for(const id of f.evidence)assert.ok(r.summary.includes(id));
 assert.equal(r.semantic_review,'required');
 const bad=verifyEvidenceClaims(JSON.stringify({claims:review.findings.map(f=>({code:f.code,evidence:['fake-id']})),summary:'Synthetic'}),review);
 assert.equal(bad.reason,'finding_or_reference_mismatch');
});

test('corpus has 100 unique prompts across 20 locked ground-truth tasks; browser catalogue matches',async()=>{
 const {readFile}=await import('node:fs/promises');
 const publicTasks=JSON.parse(await readFile(new URL('../web/tasks.json',import.meta.url),'utf8'));
 assert.deepEqual(publicTasks,TASKS);
 const entries=Object.entries(TASKS),baselines=entries.filter(([,t])=>!t.base_task);
 assert.equal(entries.length,100);assert.equal(baselines.length,20);
 assert.equal(new Set(entries.map(([,t])=>t.prompt)).size,100);
 for(const [base,original] of baselines){const variants=entries.filter(([,t])=>t.base_task===base);assert.equal(variants.length,4);for(const [,t] of variants){assert.equal(t.tool,original.tool);assert.deepEqual(t.args,original.args);}}
});
