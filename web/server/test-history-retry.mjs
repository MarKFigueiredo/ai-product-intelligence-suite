import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createApi,runFixture,fixtureSource,summariseHistory,promptVersion,outputProblems,MAX_RETRIES,INPUT_CAP,RESERVE_MICRO_USD,WINDOW} from './ai-runtime.mjs';
import {regressions} from './repeat-runs.mjs';
// The same interface as the site database, on a real SQLite with the real migrations.
const sqlite=new DatabaseSync(':memory:');
for(const f of ['0000_ai_quota.sql','0001_ai_runs.sql'])sqlite.exec(fs.readFileSync(new URL(f,import.meta.url),'utf8'));
const DB={prepare:sql=>({bind:(...v)=>({first:async()=>sqlite.prepare(sql).get(...v)??null,all:async()=>({results:sqlite.prepare(sql).all(...v)}),run:async()=>sqlite.prepare(sql).run(...v)})})};
const source=fixtureSource('product');
// Scripted provider. `script` changes the answer of a role on its first or second attempt.
function provider(script={},log=[]){const seen={};return async(_u,req)=>{
 const body=JSON.parse(req.body),required=body.text.format.schema.properties.findings.items.required,input=JSON.parse(body.input[1].content);
 const role=required.includes('acceptance_criteria')?'requirements':required.includes('tests')?'qa':input.parents.length?'challenger':'extract';
 seen[role]=(seen[role]||0)+1;log.push({role,instruction:body.input[0].content});
 let rows=(input.parents.length?input.parents:source.filter(s=>s.id!=='P4').map(s=>({parent_id:'',source_id:s.id,quote:s.text}))).map(p=>({parent_id:p.parent_id,source_id:p.source_id,quote:p.quote,text:role==='extract'?p.quote:'Names who acts and what becomes visible.',decision:'proposal',
  ...(role==='requirements'?{acceptance_criteria:['A saved override by a listed person releases the file.']}:{}),
  ...(role==='qa'?{tests:[{type:'positive',given:'a listed person',when:'an override is saved',then:'the file is released'},{type:'negative',given:'nobody listed',when:'the file is sent',then:'an error appears'}]}:{})}));
 const change=script[role]?.(seen[role],rows);if(change instanceof Response)return change;if(change)rows=change;
 return new Response(JSON.stringify({status:'completed',model:body.model,usage:{input_tokens:1000,output_tokens:100},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({findings:rows})}]}]}));
}}
// A broken rule gets one retry with the reason; cost includes both attempts.
let log=[];const echo=(n,rows)=>n===1?rows.map(r=>({...r,acceptance_criteria:[r.quote]})):null;
const fixed=await runFixture('product','sk-t',provider({requirements:echo},log));
assert.equal(fixed.assessment.passed,true,JSON.stringify(fixed.assessment));assert.equal(fixed.retries,1);
const stage=fixed.stages[1];assert.equal(stage.attempts.length,2);assert.match(stage.attempts[0].problems[0],/does not repeat/);assert.equal(stage.estimated_usd,stage.attempts[0].estimated_usd*2);
assert.match(log[2].instruction,/rejected by fixed rules/);assert.equal(log.length,5);
// The feedback never reveals which source is a permission.
log=[];const allFour=(n,rows)=>n===1?[...rows,{parent_id:'',source_id:'P4',quote:source[3].text,text:'x',decision:'proposal'}]:null;
const perm=await runFixture('product','sk-t',provider({extract:allFour},log));assert.equal(perm.retries,0);assert.equal(perm.assessment.passed,false);assert.ok(log.every(l=>!/P4/.test(l.instruction)));
// Temporary provider failures retry once; permanent ones do not.
const http=code=>n=>n===1?new Response('{}',{status:code}):null;
assert.equal((await runFixture('product','sk-t',provider({extract:http(503)}))).complete,true);
const refused=await runFixture('product','sk-t',provider({extract:http(401)}));assert.equal(refused.retries,0);assert.equal(refused.complete,false);
// A worse second answer does not replace the first, and retries are limited per run.
const always=(n,rows)=>rows.map(r=>({...r,text:r.quote}));
const limited=await runFixture('product','sk-t',provider({requirements:(n,rows)=>rows.map(r=>({...r,acceptance_criteria:[r.quote]})),qa:(n,rows)=>rows.map(r=>({...r,tests:[]})),challenger:always}));
assert.equal(limited.retries,MAX_RETRIES);assert.equal(limited.stages.at(-1).attempts.length,1);
const worse=await runFixture('product','sk-t',provider({challenger:(n,rows)=>n===1?rows.map((r,i)=>i?r:{...r,text:r.quote}):rows.map(r=>({...r,text:r.quote}))}));
assert.equal(worse.stages.at(-1).findings.filter(f=>f.text===f.quote).length,1);
// Worst case: one token per byte of input and the full output on the dearer model, for four stages plus the retries.
assert.ok((4+MAX_RETRIES)*(INPUT_CAP*.75+2000*4.5)<=RESERVE_MICRO_USD);
// API: runs are recorded, only the owner can read them, and no text is stored.
const env={AI_ENABLED:'true',AI_ALLOWED_EMAIL:'owner@example.test',OPENAI_API_KEY:'sk-fixture',DB},owner={'oai-authenticated-user-id':'o','oai-authenticated-user-email':'owner@example.test'};
const call=(api,path,method='GET',headers=owner,data)=>api(new Request('https://site.test'+path,{method,headers:{origin:'https://site.test','content-type':'application/json',...headers},...(data?{body:JSON.stringify(data)}:{})}),env);
const api=createApi(provider());
const run=await(await call(api,'/api/ai/run','POST',owner,{fixture:'product',consent:true})).json();assert.equal(run.history_saved,true);
assert.equal((await call(api,'/api/ai/history','GET',{})).status,403);
const h=await(await call(api,'/api/ai/history')).json();assert.equal(h.runs.length,1);assert.equal(h.runs[0].passed,true);assert.equal(h.runs[0].prompt_version,await promptVersion('product'));assert.ok(h.runs[0].cost_micro_usd>0);
assert.doesNotMatch(JSON.stringify(sqlite.prepare('SELECT * FROM ai_runs').all()),/Fictional|override|owner/);
// A missing table must not hide a paid answer.
sqlite.exec('DROP TABLE ai_runs');
const unsaved=await call(createApi(provider()),'/api/ai/run','POST',owner,{fixture:'product',consent:true});assert.equal(unsaved.status,200);const u=await unsaved.json();assert.equal(u.history_saved,false);assert.equal(u.complete,true);
assert.equal((await call(api,'/api/ai/history')).status,503);
// Alerts need two full windows.
const row=(passed,latency_ms=1000)=>({fixture:'product',profile:'evidence',prompt_version:'a',complete:true,passed,retries:0,latency_ms,cost_micro_usd:4000});
const many=(n,...a)=>Array.from({length:n},()=>row(...a));
assert.deepEqual(summariseHistory([...many(WINDOW,false),...many(WINDOW-1,true)])[0].alerts,[]);
assert.match(summariseHistory([...many(WINDOW,false),...many(WINDOW,true)])[0].alerts[0],/Quality: 0 of 5/);
assert.match(summariseHistory([...many(WINDOW,true,2000),...many(WINDOW,true)])[0].alerts[0],/Latency/);
// Versions differ by profile and by example.
assert.notEqual(await promptVersion('product'),await promptVersion('product','economy'));
// Weekly monitor
const rep=(p,usd=.02)=>({fixture:'product',profile:'evidence',runs:5,all_checks_passed:p,estimated_usd:usd,checks:[{id:'x',label:'X',passed:p}]});
assert.equal(regressions(rep(5),rep(4)).length,0);assert.equal(regressions(rep(2),rep(5)).length,2);assert.match(regressions(rep(5,.04),rep(5))[0],/Cost/);
assert.deepEqual(outputProblems('extract',[],source),['No finding was returned.']);
console.log('HISTORY_RETRY_TESTS_OK');
