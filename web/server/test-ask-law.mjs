import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createApi,runFixture,fixtureSource,pack,unpack,EMBED_BATCH,DAILY_RUNS} from './ai-runtime.mjs';
import {LAW} from './law-passages.mjs';
const database=()=>{const s=new DatabaseSync(':memory:');for(const f of ['0000_ai_quota.sql','0001_ai_runs.sql','0002_law_vectors.sql'])s.exec(fs.readFileSync(new URL(f,import.meta.url),'utf8'));return s};
const wrap=s=>({prepare:sql=>({bind:(...v)=>({first:async()=>s.prepare(sql).get(...v)??null,all:async()=>({results:s.prepare(sql).all(...v)}),run:async()=>s.prepare(sql).run(...v)})})});
assert.equal(LAW.length,519);assert.equal(new Set(LAW.map(p=>p.article)).size,113);assert.equal(new Set(LAW.map(p=>p.id)).size,519);
// One byte per number keeps the direction of a vector.
const v=Array.from({length:1536},(_,i)=>Math.sin(i*i)/40),u=unpack(pack(v)),dot=v.reduce((a,x,i)=>a+x*u[i],0),n=a=>Math.sqrt(a.reduce((t,x)=>t+x*x,0));assert.ok(dot/n(v)/n([...u])>.9999);
const law=[{id:'50-0',article:50,text:'Providers shall ensure that people are informed that they are interacting with an AI system.'},{id:'5-0',article:5,text:'The placing on the market of systems that infer emotions in the workplace shall be prohibited.'},{id:'99-0',article:99,text:'Infringements shall be subject to administrative fines.'}];
const words=['chatbot','interacting','emotions','workplace','fines'],vec=t=>words.map(w=>t.toLowerCase().includes(w)||(w==='interacting'&&/chatbot/i.test(t))?1:.01);
let calls;
const provider=(answers)=>{calls={embed:0,chat:[]};return async(url,req)=>{const body=JSON.parse(req.body);
 if(url.endsWith('/embeddings')){calls.embed+=body.input.length;return new Response(JSON.stringify({data:body.input.map((t,index)=>({index,embedding:vec(t)})).reverse(),usage:{total_tokens:10}}))}
 calls.chat.push(body);const a=answers[Math.min(calls.chat.length,answers.length)-1];if(a instanceof Response)return a;
 return new Response(JSON.stringify({status:'completed',model:body.model,usage:{input_tokens:1000,output_tokens:100},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(a)}]}]}))}};
const env=db=>({AI_ENABLED:'true',AI_ALLOWED_EMAIL:'owner@example.test',OPENAI_API_KEY:'sk-fixture',DB:wrap(db)}),owner={'oai-authenticated-user-id':'o','oai-authenticated-user-email':'owner@example.test'};
const call=(api,e,path,data,headers=owner)=>api(new Request('https://site.test'+path,{method:data?'POST':'GET',headers:{origin:'https://site.test','content-type':'application/json',...headers},...(data?{body:JSON.stringify(data)}:{})}),e);
const point=(passage_id,quote)=>({text:'People must be told.',passage_id,quote}),good={answerable:true,ranking:['50-0','5-0','99-0'],points:[point('50-0','people are informed that they are interacting with an AI system')]},ask={question:'Can our chatbot pretend to be human?',consent:true};
let db=database(),e=env(db),api=createApi(provider([good]),law);
for(const [path,data] of [['/api/ai/law'],['/api/ai/law/index',{consent:true}],['/api/ai/ask',ask]])assert.equal((await call(api,e,path,data,{})).status,403);
// Nothing is charged while the index is missing.
assert.equal((await call(api,e,'/api/ai/ask',ask)).status,409);assert.equal(db.prepare('SELECT count(*) n FROM ai_quota').get().n,0);
assert.deepEqual(await(await call(api,e,'/api/ai/law/index',{consent:true})).json(),{total:3,ready:3});const paid=calls.embed;
await call(api,e,'/api/ai/law/index',{consent:true});assert.equal(calls.embed,paid);
const a=await(await call(api,e,'/api/ai/ask',ask)).json();
assert.equal(a.answerable,true);assert.equal(a.points[0].article,50);assert.equal(a.passages[0].id,'50-0');assert.equal(a.passages[0].search_rank,1);assert.ok(a.estimated_usd>0);assert.equal(a.attempts.length,1);
assert.equal(calls.chat[0].store,false);assert.doesNotMatch(JSON.stringify(db.prepare('SELECT * FROM ai_runs').all()),/chatbot/);
// An invented quotation is retried once and never shown.
const fake={...good,points:[point('50-0','providers are always free to hide this')]};
api=createApi(provider([fake,good]),law);let r=await(await call(api,e,'/api/ai/ask',ask)).json();assert.equal(r.attempts.length,2);assert.equal(r.attempts[0].invalid_quotes,1);assert.equal(r.points.length,1);
api=createApi(provider([fake,fake]),law);r=await(await call(api,e,'/api/ai/ask',ask)).json();assert.equal(r.answerable,false);assert.equal(r.points.length,0);assert.equal(r.removed_points,1);
// A quotation from another passage does not count.
api=createApi(provider([{...good,points:[point('5-0','people are informed that they are interacting with an AI system')]}]),law);assert.equal((await(await call(api,e,'/api/ai/ask',ask)).json()).points.length,0);
api=createApi(provider([{answerable:false,ranking:[],points:[]}]),law);r=await(await call(api,e,'/api/ai/ask',ask)).json();assert.equal(r.complete,true);assert.equal(r.answerable,false);
for(const bad of [{question:'Hi',consent:true},{question:'x'.repeat(301),consent:true},{question:ask.question},{...ask,extra:1}])assert.equal((await call(api,e,'/api/ai/ask',bad)).status,400);
assert.equal((await call(api,e,'/api/ai/ask',{question:'x'.repeat(2000),consent:true})).status,413);
// A changed law or model needs a new index.
assert.equal((await call(createApi(provider([good]),[...law.slice(1),{...law[0],text:'Changed text.'}]),e,'/api/ai/ask',ask)).status,409);
// Large index: built in batches, each passage paid once, also after a failure in the middle.
db=database();e=env(db);const big=Array.from({length:EMBED_BATCH*2+5},(_,i)=>({id:'p'+i,article:i,text:'Passage '+i}));let broken=true,sent=0;
api=createApi(async(u,q)=>{const b=JSON.parse(q.body);if(sent>=EMBED_BATCH&&broken){broken=false;return new Response('{}',{status:500})}sent+=b.input.length;return new Response(JSON.stringify({data:b.input.map((t,index)=>({index,embedding:[1,index+1]}))}))},big);
const step=async()=>{const x=await call(api,e,'/api/ai/law/index',{consent:true});return [x.status,(await x.json()).ready]};
assert.deepEqual([await step(),await step(),await step(),await step()],[[200,100],[502,undefined],[200,200],[200,205]]);assert.equal(sent,205);
// Load: twenty requests at once cannot pass the daily limit.
db=database();e=env(db);let model=0;api=createApi(async()=>{model++;return new Response('{}',{status:400})},law);
const burst=await Promise.all(Array.from({length:20},()=>call(api,e,'/api/ai/run',{fixture:'gas',consent:true})));
assert.equal(burst.filter(x=>x.status===200).length,DAILY_RUNS);assert.equal(burst.filter(x=>x.status===429).length,20-DAILY_RUNS);assert.equal(model,DAILY_RUNS);
// A failed answer from the small model goes to the larger one; the economy profile never does.
const src=fixtureSource('litigation'),models=[];const flaky=async(_u,q)=>{const b=JSON.parse(q.body);models.push(b.model);return new Response(JSON.stringify({status:'completed',model:b.model,usage:{input_tokens:1,output_tokens:1},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({findings:src.map(s=>({parent_id:'',source_id:s.id,quote:models.length===1?'invented':s.text,text:'Needs review by a person',decision:'uncertain'}))})}]}]}))};
let run=await runFixture('litigation','sk',flaky);assert.match(models[0],/nano/);assert.match(models[1],/mini/);assert.match(run.stages[0].model,/mini/);assert.match(run.stages[0].requested_model,/nano/);assert.equal(run.complete,true);
models.length=0;run=await runFixture('litigation','sk',flaky,'economy');assert.ok(models.every(m=>/nano/.test(m)));
console.log('ASK_LAW_TESTS_OK');
