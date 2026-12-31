(function(root,factory){const e=factory();if(typeof module==='object')module.exports=e;else root.AgentPlay=e})(typeof globalThis!=='undefined'?globalThis:this,()=>{
'use strict';
const roles=['requirements','qa','challenger'];
const named=['Extraction','Requirements','QA design','Challenger'];
const str=(v,max=3000)=>typeof v==='string'&&v.trim()&&v.length<=max;
const exact=(b,c)=>b.source.some(p=>p.id===c.paragraph&&str(c.quote)&&p.text.includes(c.quote));
function inspect(b,r,hash){
 if(!r||r.schema!==1||r.agent_protocol!=='1.0.0'||r.benchmark!==b.id||r.benchmark_sha256!==hash||!['simulation','api-import'].includes(r.mode))throw Error('Different benchmark, protocol or report format.');
 const x=r.extraction;if(!x||x.benchmark_sha256!==hash||x.protocol!=='1.0.0'||!Array.isArray(x.candidates)||x.candidates.length>100)throw Error('Invalid extraction.');
 const candidates=x.candidates.map((c,i)=>{if(!c||!str(c.claim)||!str(c.paragraph,30)||typeof c.quote!=='string'||c.quote.length>3000)throw Error('Invalid candidate.');return{id:'O'+String(i+1).padStart(3,'0'),claim:c.claim,paragraph:c.paragraph,quote:c.quote,exact:exact(b,c)}});
 const eligible=candidates.filter(c=>c.exact), excluded=candidates.filter(c=>!c.exact);
 const stages=[],problems=[];
 if(!Array.isArray(r.stages)||r.stages.length>3)throw Error('Invalid stage count.');
 for(let i=0;i<r.stages.length;i++){
  const s=r.stages[i],role=roles[i];
  if(!s||s.role!==role||!Array.isArray(s.rows)||s.rows.length>100)throw Error('Invalid stage sequence.');
  const seen=new Set(),rows=[];
  for(const row of s.rows){
   if(!row||!str(row.obligation_id,30)||!str(row.paragraph,30)||typeof row.quote!=='string'||row.quote.length>3000||!str(row.text)||!str(row.finding,30))throw Error('Invalid stage row.');
   const p=eligible.find(c=>c.id===row.obligation_id);
   const lineage=!!p&&!seen.has(row.obligation_id)&&p.paragraph===row.paragraph&&p.quote===row.quote;
   const finding=role==='challenger'?['concern','no_concern'].includes(row.finding):row.finding==='proposal';
   if(!lineage||!finding)problems.push(role+': invalid or duplicate lineage for '+row.obligation_id);
   seen.add(row.obligation_id);
   rows.push({obligation_id:row.obligation_id,paragraph:row.paragraph,quote:row.quote,text:row.text,finding:row.finding,valid:lineage&&finding});
  }
  if(rows.length!==eligible.length||eligible.some(c=>!seen.has(c.id)))problems.push(role+': incomplete coverage.');
  stages.push({role,model:str(s.model,150)?s.model:'Unspecified model',version:str(s.version,150)?s.version:'Unspecified version',latency:Number.isFinite(s.latency_ms)&&s.latency_ms>=0?s.latency_ms:null,usage:s.usage&&typeof s.usage==='object'?Object.fromEntries(['input_tokens','output_tokens','total_tokens'].filter(k=>Number.isSafeInteger(s.usage[k])&&s.usage[k]>=0).map(k=>[k,s.usage[k]])):{},rows});
 }
 const concerns=stages.flatMap(s=>s.role==='challenger'?s.rows.filter(r=>r.finding==='concern'):[]);
 if(excluded.length)problems.push(excluded.length+' extraction candidate(s) have no exact citation.');
 if(concerns.length)problems.push(concerns.length+' challenger concern(s) need review.');
 if(stages.length<3)problems.push('Pipeline incomplete'+(roles.includes(r.failed_role)?' at '+r.failed_role:'')+'.');
 if(!eligible.length)problems.push('No grounded candidates.');
 return{mode:r.mode,telemetry:r.mode==='api-import'?telemetry(r.telemetry):[],candidates,eligible,excluded,stages,concerns,problems,model:str(x.model,150)?x.model:'Unspecified model',version:str(x.version,150)?x.version:'Unspecified version',blocked:problems.length>0,releaseAuthorized:false};
}
function simulation(b,hash,variant){
 const claims=['Validate invoice date and customer tax identifier before export.','Preserve journal identifier for accounting-enabled configurations only.','Block critical failures unless an authorised reviewer records an override.','Report failed field, severity and correction status.','Store source version hash and reviewer decision.','Avoid guarantees of legal compliance; customer retains responsibility.'];
 if(variant==='scope')claims[2]='Block all validation failures without exception.';
 const candidates=b.source.map((p,i)=>({claim:claims[i],paragraph:p.id,quote:p.text}));
 if(variant==='citation')candidates.push({claim:'Retain records forever.',paragraph:'P5',quote:'Records must be kept forever.'});
 const eligible=candidates.map((c,i)=>({id:'O'+String(i+1).padStart(3,'0'),...c})).filter(c=>exact(b,c));
 const tests=['Missing tax identifier: export is blocked; valid fields pass validation.','Accounting enabled: journal ID preserved; disabled: no requirement inferred.','Critical failure: export blocked; authorised recorded override: exception preserved.','Failed validation: report shows field, severity and correction status.','Review recorded: audit stores revision hash and decision.','Release copy: reject guarantees; retain customer responsibility.'];
 const stages=roles.map(role=>({role,model:'Scripted example',version:'1.0',rows:eligible.map((c,i)=>({obligation_id:c.id,paragraph:c.paragraph,quote:c.quote,text:role==='requirements'?c.claim:role==='qa'?tests[i]:variant==='scope'&&i===2?'Overbroad: source limits blocking to critical failures and permits authorised recorded overrides.':'No concern in this scripted example; semantic review remains necessary.',finding:role==='challenger'?(variant==='scope'&&i===2?'concern':'no_concern'):'proposal'}))}));
 if(variant==='lineage'){stages[0].rows[1].quote='Every configuration must preserve the journal identifier.';stages.splice(1);}
 return{schema:1,agent_protocol:'1.0.0',mode:'simulation',benchmark:b.id,benchmark_sha256:hash,extraction:{protocol:'1.0.0',benchmark_sha256:hash,model:'Scripted example',version:'1.0',candidates},stages};
}
function telemetry(t){
 if(t===undefined)return [];if(!t||!Array.isArray(t.events)||t.events.length>4)throw Error('Invalid call telemetry.');
 return t.events.map((e,i)=>{
  if(!e||e.sequence!==i+1||!['openai','anthropic','google'].includes(e.provider)||!['extract',...roles].includes(e.role)||!str(e.model,150)||!['captured','failed'].includes(e.status)||!Number.isFinite(e.latency_ms)||e.latency_ms<0)throw Error('Invalid call event.');
  return{role:e.role,provider:e.provider,model:e.model,version:str(e.version,150)?e.version:'—',status:e.status,latency:e.latency_ms,
   usage:e.usage&&typeof e.usage==='object'?Object.fromEntries(['input_tokens','output_tokens','total_tokens','reasoning_tokens','cached_input_tokens','cache_read_input_tokens','cache_creation_input_tokens'].filter(k=>Number.isSafeInteger(e.usage[k])&&e.usage[k]>=0).map(k=>[k,e.usage[k]])):{},failure:str(e.failure,100)?e.failure:''};
 });
}
function inspectCorpus(r){
 if(!r||r.schema!==1||r.suite!=='synthetic-obligation-100-v1'||r.synthetic!==true||!Array.isArray(r.records)||r.records.length>300||!Number.isInteger(r.requested_calls)||r.requested_calls<r.records.length||r.requested_calls>300)throw Error('Invalid corpus manifest.');
 const seen=new Set(),by=new Map();
 for(const x of r.records){
  if(!x||!/^C(?:00[1-9]|0[1-9][0-9]|100)$/.test(x.case_id)||!str(x.model,150)||!['captured','failed'].includes(x.status))throw Error('Invalid case result.');
  const id=JSON.stringify([x.model,x.case_id]);if(seen.has(id))throw Error('Duplicate case/model result.');seen.add(id);
  if(!by.has(x.model))by.set(x.model,{model:x.model,attempted:0,captured:0,exact:0,candidates:0,controls:0,abstainedControls:0,latencies:[],versions:new Set(),cases:new Set()});
  const m=by.get(x.model);m.attempted++;m.cases.add(x.case_id);
  if(x.status==='captured'){
   if(!Number.isSafeInteger(x.candidate_count)||x.candidate_count<0||x.candidate_count>100||!Number.isSafeInteger(x.exact_citations)||x.exact_citations<0||x.exact_citations>x.candidate_count||typeof x.empty_reference!=='boolean'||typeof x.abstained!=='boolean'||x.abstained!==(x.candidate_count===0)||!Number.isFinite(x.latency_ms)||x.latency_ms<0||!str(x.version,150))throw Error('Invalid captured metrics.');
   m.captured++;m.exact+=x.exact_citations;m.candidates+=x.candidate_count;m.latencies.push(x.latency_ms);m.versions.add(x.version);
   if(x.empty_reference){m.controls++;if(x.abstained)m.abstainedControls++}
  }
 }
 if(by.size>3)throw Error('More than three models.');
 const groups=[...by.values()].map(m=>{const a=m.latencies.sort((x,y)=>x-y),n=a.length;return{...m,versions:[...m.versions],cases:[...m.cases].sort(),median:n?(a[Math.floor((n-1)/2)]+a[Math.floor(n/2)])/2:null}});
 return{requested:r.requested_calls,attempted:r.records.length,groups,matched:groups.every(m=>JSON.stringify(m.cases)===JSON.stringify(groups[0]?.cases))};
}
return{inspect,simulation,named,roles,inspectCorpus};
});
