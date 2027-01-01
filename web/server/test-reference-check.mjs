import assert from 'node:assert/strict';
import {runFixture,assess,fixtureSource,isPermission,restates} from './ai-runtime.mjs';
import {repeat} from './repeat-runs.mjs';
import {recordedRuns} from './live-runs-page.mjs';
const by=(a,id)=>a.checks.find(c=>c.id===id);
// Wording rule
for(const t of ['The reviewer may inspect it.','Inspection is optional.','Users can export.'])assert.equal(isPermission(t),true,t);
for(const t of ['The system must log it; users may read it.','Staff may not export.','Users cannot export.','The system shall stop.','Delivery was late.'])assert.equal(isPermission(t),false,t);
assert.equal(restates('System must validate invoice date.','Fictional export: the system must validate invoice date before submission.'),true);
assert.equal(restates('A blank date is refused with an error.','Fictional export: the system must validate invoice date before submission.'),false);
// A scripted provider that follows the new contract, with one option to make the extractor fail.
const source=fixtureSource('product');
const provider=({permission=false,echo=false,noNegative=false,badTests=false}={})=>async(_url,req)=>{
 const body=JSON.parse(req.body),item=body.text.format.schema.properties.findings.items,input=JSON.parse(body.input[1].content);
 const has=k=>item.required.includes(k),role=has('acceptance_criteria')?'requirements':has('tests')?'qa':input.parents.length?'challenger':'extract';
 assert.deepEqual([...item.required].sort(),Object.keys(item.properties).sort());
 const base=role==='extract'?source.filter(s=>s.id!=='P4'||permission).map(s=>({parent_id:'',source_id:s.id,quote:s.text,text:s.text,decision:'proposal'}))
  :input.parents.map(p=>({parent_id:p.parent_id,source_id:p.source_id,quote:p.quote,text:role==='challenger'&&!echo?'Checked who can authorise and found the log format undefined.':p.quote,decision:role==='challenger'?'uncertain':'proposal'}));
 const findings=base.map(f=>({...f,...(role==='requirements'?{acceptance_criteria:['Given a blocked file, an override by a listed person releases it.']}:{}),
  ...(role==='qa'?{tests:badTests?[{type:'positive',given:'a',when:'b',then:'c'}]:{positive:{given:'a listed person',when:'an override is saved',then:'the file is released'},negative:noNegative?{given:input.parents[0].quote,when:input.parents[0].quote,then:input.parents[0].quote}:{given:'no listed person',when:'the file is sent',then:'an error appears'},exception:null}}:{})}));
 return new Response(JSON.stringify({status:'completed',model:body.model,usage:{input_tokens:100,output_tokens:30},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({findings})}]}]}));
};
const good=await runFixture('product','sk-test',provider());
assert.equal(good.complete,true);assert.equal(good.assessment.passed,true,JSON.stringify(good.assessment));assert.deepEqual(good.stages[0].guard.blocked,[]);
// The permission fails the check, and the guard keeps it from the later agents.
const bad=await runFixture('product','sk-test',provider({permission:true}));
assert.equal(bad.complete,true);assert.equal(bad.assessment.passed,false);assert.deepEqual(bad.stages[0].guard.blocked,['P4']);
assert.equal(by(bad.assessment,'only_obligations').failures[0].contained,true);
assert.ok(bad.stages.slice(1).every(s=>s.findings.every(f=>f.source_id!=='P4')));
assert.equal(by((await runFixture('product','sk-test',provider({echo:true}))).assessment,'useful_challenge').passed,false);
assert.equal(by((await runFixture('product','sk-test',provider({noNegative:true}))).assessment,'real_tests').passed,false);
const invalid=await runFixture('product','sk-test',provider({badTests:true}));
assert.equal(invalid.complete,false);assert.equal(invalid.stages.at(-1).status,'failed');assert.equal(invalid.assessment.passed,false);assert.equal(by(invalid.assessment,'useful_challenge').passed,null);
// Numbers that no source contains
const gas=fixtureSource('gas'),row=text=>({source_id:'M2',quote:'x',text,decision:'proposal',exact:true});
const g=t=>by(assess('gas',gas,[{role:'explanation',status:'captured',findings:[row(t)]}]),'numbers_explanation').passed;
assert.equal(g('Ridge MAE was 30.817 Bcf in 2026.'),true);assert.equal(g('Ridge was 14% better.'),false);
// Recorded real runs
const recorded=Object.fromEntries(recordedRuns().map(r=>[r.id,r.assessment]));
assert.equal(by(recorded.failed,'only_obligations').failures[0].contained,false);
assert.deepEqual(by(recorded.failed,'useful_challenge').failures.map(f=>f.source_id),['P4']);
for(const id of ['repeat','evidence','economy'])assert.equal(by(recorded[id],'only_obligations').passed,true);
assert.equal(recorded.litigation.passed,true);
// Repeatability summary
let n=0;const mixed=await repeat('product',4,'sk-test',{fetcher:(u,r)=>provider({permission:n++<4})(u,r)});
assert.equal(mixed.all_checks_passed,3);const only=mixed.checks.find(c=>c.id==='only_obligations');assert.deepEqual([only.passed,only.failed,only.contained],[3,1,1]);
await assert.rejects(()=>repeat('product',50,'sk-test'));
console.log('REFERENCE_CHECK_TESTS_OK');
