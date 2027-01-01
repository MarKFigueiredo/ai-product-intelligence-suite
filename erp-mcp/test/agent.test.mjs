import test from 'node:test';
import assert from 'node:assert/strict';
import {runAgent,TASKS} from '../src/agent.mjs';
const resp=(output)=>Response.json({status:'completed',model:'test-double',usage:{input_tokens:100,output_tokens:30},output});
test('all ten fixed cases route through real tool dispatcher using mocked model responses',async()=>{
 for(const [task,t] of Object.entries(TASKS)){
  let n=0;
  const r=await runAgent({task,key:'synthetic',fetcher:async(url,req)=>{const b=JSON.parse(req.body);assert.equal(b.store,false);assert.equal(b.parallel_tool_calls,n===0?false:undefined);return n++===0?resp([{type:'function_call',name:t.tool,arguments:JSON.stringify(t.args)}]):resp([{type:'message',content:[{type:'output_text',text:'Fictional result; human review required.'}]}])}});
  assert.equal(r.passed,true,task);assert.equal(r.calls.length,3);assert.equal(r.real_write,false);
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
