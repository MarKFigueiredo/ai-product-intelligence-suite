// The ERP agent through the real website route, with a prepared provider instead of a model.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createApi,DAILY_RUNS} from './ai-runtime.mjs';
import {TASKS} from './agent.mjs';
const database=()=>{const s=new DatabaseSync(':memory:');for(const f of ['0000_ai_quota.sql','0001_ai_runs.sql','0002_law_vectors.sql'])s.exec(fs.readFileSync(new URL(f,import.meta.url),'utf8'));return s};
const wrap=s=>({prepare:sql=>({bind:(...v)=>({first:async()=>s.prepare(sql).get(...v)??null,all:async()=>({results:s.prepare(sql).all(...v)}),run:async()=>s.prepare(sql).run(...v)})})});
const owner={'oai-authenticated-user-id':'o','oai-authenticated-user-email':'owner@example.test'},good={task:'correction',model:'nano',consent:true};
const db=database(),env={AI_ENABLED:'true',AI_ALLOWED_EMAIL:'owner@example.test',OPENAI_API_KEY:'sk-fixture',DB:wrap(db)};
let sent=[],tool=TASKS.correction.tool,args=TASKS.correction.args;
// The prepared model asks for one tool and then answers.
const api=createApi(async(url,req)=>{const body=JSON.parse(req.body);sent.push(body);const done=body.input.some(x=>x.type==='function_call_output');return Response.json({status:'completed',model:body.model,usage:{input_tokens:100,output_tokens:20},output:done?[{type:'message',content:[{type:'output_text',text:JSON.stringify({claims:[],summary:'Total would change from 0 to 120. Nothing was written.'})}]}]:[{type:'function_call',call_id:'c1',name:tool,arguments:JSON.stringify(args)}]})});
const call=(data,headers={})=>api(new Request('https://site.test/api/ai/erp-agent',{method:'POST',headers:{origin:'https://site.test','content-type':'application/json',...owner,...headers},body:JSON.stringify(data)}),env);
const runs=()=>db.prepare('SELECT COALESCE(SUM(runs),0) n FROM ai_quota').get().n;
// Strangers, other sites and wrong requests never reach the provider or the quota.
assert.equal((await call(good,{'oai-authenticated-user-email':'other@example.test'})).status,403);
assert.equal((await call(good,{origin:'https://other.test'})).status,403);
for(const bad of [{...good,consent:false},{...good,task:'approve'},{...good,model:'large'},{...good,extra:1}])assert.equal((await call(bad)).status,400);
assert.equal((await call({...good,task:'x'.repeat(400)})).status,413);
assert.equal(sent.length,0);assert.equal(runs(),0);
// A correct run uses one place in the quota and stores measurements, not text.
let r=await(await call(good)).json();
assert.equal(r.passed,true);assert.equal(r.real_write,false);assert.equal(r.history_saved,true);assert.equal(r.calls[1].result.validation_after.status,'valid');assert.equal(sent.length,2);assert.equal(runs(),1);
assert.ok(sent.every(b=>b.store===false));assert.doesNotMatch(JSON.stringify(db.prepare('SELECT * FROM ai_runs').all()),/Nothing was written/);
// A change that nobody asked for is stopped before the ERP tools, without knowing the right answer.
args={invoice_id:'INV-002',changes:{total:120,currency:'USD'}};sent=[];r=await(await call(good)).json();assert.equal(r.status,'outside_request');assert.equal(r.passed,false);assert.equal(sent.length,1);assert.ok(!r.calls.some(c=>c.stage==='erp_tool'));
// A tool that does not exist stops the run.
tool='approve_correction';r=await(await call(good)).json();assert.equal(r.status,'unknown_tool');
// The daily limit is shared with the other AI runs.
while(runs()<DAILY_RUNS)await call(good);sent=[];assert.equal((await call(good)).status,429);assert.equal(sent.length,0);
// The task list on the page is the one that the server uses.
for(const edition of ['public','private'])assert.deepEqual(JSON.parse(fs.readFileSync(new URL('../'+edition+'/product/mcp/tasks.json',import.meta.url),'utf8')),TASKS);
console.log('ERP_AGENT_TESTS_OK');
