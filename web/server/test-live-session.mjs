import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const script=fs.readFileSync(new URL('../private/product/live-ai/live.js',import.meta.url),'utf8');
async function state(status,body){
 const nodes=new Map();
 const get=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,disabled:true,checked:true});return nodes.get(id)};
 vm.runInNewContext(script,{document:{getElementById:get},fetch:async()=>({ok:status===200,status,json:async()=>body})});
 await new Promise(resolve=>setTimeout(resolve,0));
 return {signin:get('signin'),signout:get('signout'),label:get('session-label'),run:get('run-live'),access:get('access')};
}
let s=await state(200,{enabled:true,signed_in:true,used_runs:1,monthly_runs:60,reserved_usd:.12});
assert.equal(s.signin.hidden,true);assert.equal(s.signout.hidden,false);assert.equal(s.run.disabled,false);assert.match(s.label.textContent,/authorized/);
s=await state(403,{signed_in:false});assert.equal(s.signin.hidden,false);assert.equal(s.signout.hidden,true);assert.equal(s.run.disabled,true);
s=await state(403,{signed_in:true});assert.equal(s.signin.hidden,true);assert.equal(s.signout.hidden,false);assert.equal(s.run.disabled,true);assert.match(s.access.textContent,/not authorized/);
s=await state(503,{signed_in:true,enabled:false});assert.equal(s.signin.hidden,true);assert.equal(s.signout.hidden,false);assert.equal(s.run.disabled,true);
console.log('LIVE_SESSION_UI_TESTS_OK');
